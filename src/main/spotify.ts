import { app, safeStorage, shell } from 'electron'
import { openSystemBrowser } from './browser'
import { execFile } from 'child_process'
import { createHash, randomBytes } from 'crypto'
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'fs'
import { createServer, Server } from 'http'
import { join } from 'path'
import type { Track } from '../shared/types'

// Spotify: se da acceso con la cuenta en el navegador (OAuth con PKCE, sin contraseña en la app).
// Requiere un "Client ID" de una app registrada en https://developer.spotify.com/dashboard
// con la Redirect URI http://127.0.0.1:43821/callback. Quien publique Home Island puede poner
// el suyo aquí para que nadie más tenga que hacerlo; si queda vacío, el modo config lo pide.
export const DEFAULT_SPOTIFY_CLIENT_ID = ''

const PORT = 43821
const REDIRECT = `http://127.0.0.1:${PORT}/callback`
const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing'

interface Tokens {
  access: string
  refresh: string
  expires: number
}

const file = () => join(app.getPath('userData'), 'spotify-auth.bin')
let tokens: Tokens | null = null
let server: Server | null = null

function save(t: Tokens | null): void {
  tokens = t
  if (!t) {
    if (existsSync(file())) unlinkSync(file())
    return
  }
  const raw = JSON.stringify(t)
  // Los tokens se guardan cifrados con el llavero del sistema cuando está disponible.
  writeFileSync(file(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(raw) : Buffer.from(raw))
}

function load(): Tokens | null {
  if (tokens) return tokens
  try {
    const buf = readFileSync(file())
    tokens = JSON.parse(safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString())
  } catch {
    tokens = null
  }
  return tokens
}

export function isConnected(): boolean {
  return !!load()
}

export function disconnect(): void {
  save(null)
}

const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/** Abre el navegador para que la persona autorice a Home Island en su cuenta de Spotify. */
export function connect(clientId: string): Promise<boolean> {
  if (!clientId) return Promise.reject(new Error('NO_CLIENT_ID'))
  server?.close()
  const verifier = b64url(randomBytes(48))
  const challenge = b64url(createHash('sha256').update(verifier).digest())
  const state = b64url(randomBytes(12))
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      server?.close()
      reject(new Error('TIMEOUT'))
    }, 5 * 60 * 1000)
    server = createServer(async (req, res) => {
      const url = new URL(req.url ?? '/', REDIRECT)
      if (url.pathname !== '/callback') return res.writeHead(404).end()
      const code = url.searchParams.get('code')
      const ok = code && url.searchParams.get('state') === state
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(
        `<!doctype html><meta charset="utf-8"><title>Home Island</title><body style="font:16px -apple-system,system-ui;background:#000;color:#fff;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h2>${
          ok ? '¡Listo! Spotify quedó conectado a Home Island.' : 'No se pudo conectar con Spotify.'
        }</h2><p style="opacity:.6">Ya puedes cerrar esta pestaña y volver a la isla.</p></div>`
      )
      clearTimeout(timeout)
      server?.close()
      server = null
      if (!ok) return reject(new Error(url.searchParams.get('error') ?? 'DENIED'))
      try {
        const r = await fetch('https://accounts.spotify.com/api/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'authorization_code', code: code!, redirect_uri: REDIRECT, client_id: clientId, code_verifier: verifier })
        })
        const j = (await r.json()) as any
        if (!r.ok) throw new Error(j.error ?? 'TOKEN')
        save({ access: j.access_token, refresh: j.refresh_token, expires: Date.now() + j.expires_in * 1000 - 60_000 })
        resolve(true)
      } catch (e) {
        reject(e)
      }
    })
    server.on('error', (e) => {
      clearTimeout(timeout)
      reject(e)
    })
    server.listen(PORT, '127.0.0.1', () => {
      const q = new URLSearchParams({
        client_id: clientId, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES,
        code_challenge_method: 'S256', code_challenge: challenge, state
      })
      openSystemBrowser(`https://accounts.spotify.com/authorize?${q}`)
    })
  })
}

async function token(clientId: string): Promise<string> {
  const t = load()
  if (!t) throw new Error('NOT_CONNECTED')
  if (Date.now() < t.expires) return t.access
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: clientId })
  })
  const j = (await r.json()) as any
  if (!r.ok) {
    save(null)
    throw new Error('NOT_CONNECTED')
  }
  save({ access: j.access_token, refresh: j.refresh_token ?? t.refresh, expires: Date.now() + j.expires_in * 1000 - 60_000 })
  return tokens!.access
}

async function api(clientId: string, path: string, init: RequestInit = {}): Promise<Response> {
  const t = await token(clientId)
  return fetch(`https://api.spotify.com/v1${path}`, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } })
}

export async function search(clientId: string, query: string): Promise<Track[]> {
  if (!query.trim()) return []
  const r = await api(clientId, `/search?type=track&limit=20&q=${encodeURIComponent(query)}`)
  if (!r.ok) throw new Error(`SPOTIFY_${r.status}`)
  const j = (await r.json()) as any
  return (j.tracks?.items ?? []).map((t: any) => ({
    id: 'spotify:' + t.id,
    kind: 'spotify' as const,
    title: t.name,
    artist: (t.artists ?? []).map((a: any) => a.name).join(', '),
    album: t.album?.name ?? '',
    artwork: t.album?.images?.[1]?.url ?? t.album?.images?.[0]?.url,
    externalUrl: t.uri,
    duration: t.duration_ms / 1000
  }))
}

/**
 * Reproduce en la app de Spotify. En macOS usa AppleScript (funciona con cuentas gratis);
 * en Windows usa la Web API (requiere Premium) y, si no hay dispositivo activo, abre la app.
 */
export async function play(clientId: string, uri: string): Promise<void> {
  if (process.platform === 'darwin') {
    await new Promise<void>((resolve) =>
      execFile('osascript', ['-e', `tell application "Spotify" to play track "${uri.replace(/"/g, '')}"`], () => resolve())
    )
    return
  }
  const r = await api(clientId, '/me/player/play', { method: 'PUT', body: JSON.stringify({ uris: [uri] }) })
  if (r.status === 404 || r.status === 403) {
    shell.openExternal(uri) // abre Spotify en esa canción
    setTimeout(() => api(clientId, '/me/player/play', { method: 'PUT', body: JSON.stringify({ uris: [uri] }) }).catch(() => {}), 4000)
  }
}
