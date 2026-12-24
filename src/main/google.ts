import { app, safeStorage } from 'electron'
import { openSystemBrowser } from './browser'
import { createHash, randomBytes } from 'crypto'
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'fs'
import { createServer, Server } from 'http'
import { join } from 'path'
import type { Track } from '../shared/types'

// YouTube Music / Google: el acceso se da en el navegador predeterminado del equipo (OAuth 2.0
// con PKCE y redirección a 127.0.0.1), que es lo que Google exige a las apps de escritorio:
// no permite iniciar sesión dentro de ventanas incrustadas.
// Requiere un cliente OAuth de tipo "App de escritorio" de Google Cloud con la API
// "YouTube Data API v3" activada. Quien publique Home Island puede poner los suyos aquí.
export const DEFAULT_GOOGLE_CLIENT_ID = ''
export const DEFAULT_GOOGLE_CLIENT_SECRET = '' // en apps de escritorio no es secreto; Google lo pide igual

const PORT = 43822
const REDIRECT = `http://127.0.0.1:${PORT}/callback`
const SCOPES = 'https://www.googleapis.com/auth/youtube.readonly openid profile'

export interface GoogleCreds {
  id: string
  secret: string
}

interface Tokens {
  access: string
  refresh: string
  expires: number
  name?: string
  picture?: string
}

const file = () => join(app.getPath('userData'), 'google-auth.bin')
let tokens: Tokens | null = null
let server: Server | null = null

function save(t: Tokens | null): void {
  tokens = t
  if (!t) {
    if (existsSync(file())) unlinkSync(file())
    return
  }
  const raw = JSON.stringify(t)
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

export function account(): { connected: boolean; name?: string; picture?: string } {
  const t = load()
  return { connected: !!t, name: t?.name, picture: t?.picture }
}

export function disconnect(): void {
  const t = load()
  if (t) fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t.refresh)}`, { method: 'POST' }).catch(() => {})
  save(null)
}

const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

const page = (ok: boolean) =>
  `<!doctype html><meta charset="utf-8"><title>Home Island</title><body style="font:16px -apple-system,system-ui,Segoe UI;background:#000;color:#fff;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h2>${
    ok ? '¡Listo! Tu cuenta de YouTube Music quedó conectada a Home Island.' : 'No se pudo conectar tu cuenta de Google.'
  }</h2><p style="opacity:.6">Ya puedes cerrar esta pestaña y volver a la isla.</p></div>`

/** Abre el navegador predeterminado para que la persona dé acceso con su cuenta de Google. */
export function connect(creds: GoogleCreds): Promise<boolean> {
  if (!creds.id) return Promise.reject(new Error('NO_CLIENT_ID'))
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
      const ok = !!code && url.searchParams.get('state') === state
      clearTimeout(timeout)
      let result: Error | null = ok ? null : new Error(url.searchParams.get('error') ?? 'DENIED')
      if (ok) {
        try {
          const r = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              grant_type: 'authorization_code', code: code!, redirect_uri: REDIRECT,
              client_id: creds.id, client_secret: creds.secret, code_verifier: verifier
            })
          })
          const j = (await r.json()) as any
          if (!r.ok) throw new Error(j.error ?? 'TOKEN')
          const t: Tokens = { access: j.access_token, refresh: j.refresh_token, expires: Date.now() + j.expires_in * 1000 - 60_000 }
          try {
            const me = (await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${t.access}` } })).json()) as any
            t.name = me.name
            t.picture = me.picture
          } catch {}
          save(t)
        } catch (e) {
          result = e as Error
        }
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(page(!result))
      server?.close()
      server = null
      result ? reject(result) : resolve(true)
    })
    server.on('error', (e) => {
      clearTimeout(timeout)
      reject(e)
    })
    server.listen(PORT, '127.0.0.1', () => {
      const q = new URLSearchParams({
        client_id: creds.id, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES,
        code_challenge_method: 'S256', code_challenge: challenge, state,
        access_type: 'offline', prompt: 'consent select_account'
      })
      openSystemBrowser(`https://accounts.google.com/o/oauth2/v2/auth?${q}`)
    })
  })
}

async function token(creds: GoogleCreds): Promise<string> {
  const t = load()
  if (!t) throw new Error('NOT_CONNECTED')
  if (Date.now() < t.expires) return t.access
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: creds.id, client_secret: creds.secret })
  })
  const j = (await r.json()) as any
  if (!r.ok) {
    save(null)
    throw new Error('NOT_CONNECTED')
  }
  save({ ...t, access: j.access_token, expires: Date.now() + j.expires_in * 1000 - 60_000 })
  return tokens!.access
}

async function api(creds: GoogleCreds, path: string): Promise<any> {
  const r = await fetch(`https://www.googleapis.com/youtube/v3${path}`, { headers: { Authorization: `Bearer ${await token(creds)}` } })
  const j = (await r.json()) as any
  if (!r.ok) throw new Error(j.error?.errors?.[0]?.reason ?? `YOUTUBE_${r.status}`)
  return j
}

export interface Playlist {
  id: string
  title: string
  count: number
  artwork?: string
}

const thumb = (s: any) => s?.thumbnails?.medium?.url ?? s?.thumbnails?.default?.url

/** Tus listas de YouTube; la primera es "Me gusta". */
export async function playlists(creds: GoogleCreds): Promise<Playlist[]> {
  const j = await api(creds, '/playlists?part=snippet,contentDetails&mine=true&maxResults=50')
  const mine: Playlist[] = (j.items ?? []).map((p: any) => ({ id: p.id, title: p.snippet.title, count: p.contentDetails?.itemCount ?? 0, artwork: thumb(p.snippet) }))
  return [{ id: 'LL', title: 'Me gusta', count: 0 }, ...mine]
}

const clean = (s: string) => s.replace(/\s*-\s*Topic$/i, '')

/** Canciones de una lista, listas para reproducir dentro de la isla. */
export async function playlistItems(creds: GoogleCreds, id: string): Promise<Track[]> {
  const j = await api(creds, `/playlistItems?part=snippet&maxResults=50&playlistId=${encodeURIComponent(id)}`)
  return (j.items ?? [])
    .filter((i: any) => i.snippet?.resourceId?.videoId && i.snippet.title !== 'Private video' && i.snippet.title !== 'Deleted video')
    .map((i: any) => {
      const v = i.snippet.resourceId.videoId
      return {
        id: 'youtube:' + v,
        kind: 'youtube' as const,
        title: i.snippet.title,
        artist: clean(i.snippet.videoOwnerChannelTitle ?? ''),
        album: '',
        artwork: thumb(i.snippet),
        externalUrl: `https://music.youtube.com/watch?v=${v}&list=${id}`
      }
    })
}
