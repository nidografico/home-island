import { execFile } from 'child_process'
import { existsSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import type { MediaCommand, NowPlaying } from '../../shared/types'
import type { MediaProvider } from './index'
import { MacNowPlayingBridge } from './nowplaying-mac'

const SEP = '§§'

// Consulta Spotify y Música sin abrirlos: "is running" se evalúa fuera del tell.
const QUERY = `
set out to ""
if application "Spotify" is running then
  tell application "Spotify"
    try
      set st to player state as string
      if st is not "stopped" then
        set t to current track
        set out to out & "spotify${SEP}" & st & "${SEP}" & (name of t) & "${SEP}" & (artist of t) & "${SEP}" & (album of t) & "${SEP}" & ((duration of t) / 1000) & "${SEP}" & player position & "${SEP}" & (artwork url of t) & linefeed
      end if
    end try
  end tell
end if
if application "Music" is running then
  tell application "Music"
    try
      set st to player state as string
      if st is not "stopped" then
        set t to current track
        set out to out & "music${SEP}" & st & "${SEP}" & (name of t) & "${SEP}" & (artist of t) & "${SEP}" & (album of t) & "${SEP}" & (duration of t) & "${SEP}" & player position & "${SEP}" & "" & linefeed
      end if
    end try
  end tell
end if
return out
`

const num = (s: string): number | undefined => {
  const n = parseFloat(s.replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}

function run(script: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile('osascript', ['-e', script], { timeout: 4000 }, (err, stdout, stderr) => {
      if (err) reject(new Error(stderr || err.message))
      else resolve(stdout)
    })
  })
}

export class MacMediaProvider implements MediaProvider {
  automationDenied = false
  automationGranted = false
  private lastApp: 'Spotify' | 'Music' | null = null
  private lastSource: 'apps' | 'system' = 'apps'
  private bridge = new MacNowPlayingBridge()

  /**
   * Primero el "Reproduciendo ahora" del sistema (YouTube, navegadores, cualquier app).
   * Si lo que suena es Spotify o Música, se usa AppleScript, que además da la carátula.
   */
  async get(): Promise<NowPlaying | null> {
    const sys = await this.bridge.get()
    const sysIsApp = !!sys?.bundle && /spotify|com\.apple\.music/i.test(sys.bundle)
    if (sys && !sysIsApp) {
      this.lastSource = 'system'
      const { bundle: _b, ...np } = sys
      return np
    }
    const fromApps = await this.getFromApps()
    if (fromApps) {
      this.lastSource = 'apps'
      return fromApps
    }
    if (sys) {
      this.lastSource = 'system'
      const { bundle: _b, ...np } = sys
      return np
    }
    return null
  }

  private async getFromApps(): Promise<NowPlaying | null> {
    let out: string
    try {
      out = await run(QUERY)
      this.automationDenied = false
    } catch (e) {
      // -1743: el usuario no autorizó a Home Island a controlar la app.
      if (String(e).includes('-1743')) this.automationDenied = true
      return null
    }
    const rows = out
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => line.split(SEP))
      .map(([src, st, title, artist, album, dur, pos, art]) => ({
        source: src as 'spotify' | 'music',
        playing: st === 'playing',
        title,
        artist,
        album,
        duration: num(dur ?? ''),
        position: num(pos ?? ''),
        artwork: art || undefined
      }))
    if (!rows.length) return null
    this.automationGranted = true
    const row = rows.find((r) => r.playing) ?? rows[0]
    this.lastApp = row.source === 'spotify' ? 'Spotify' : 'Music'
    return { ...row, app: this.lastApp }
  }

  async command(cmd: MediaCommand, arg?: number): Promise<void> {
    if (this.lastSource === 'system') return this.bridge.command(cmd, arg)
    const target = this.lastApp ?? 'Music'
    const verb =
      cmd === 'toggle' ? 'playpause' :
      cmd === 'next' ? 'next track' :
      cmd === 'prev' ? 'previous track' :
      `set player position to ${Math.max(0, Number(arg) || 0)}`
    await run(`if application "${target}" is running then tell application "${target}" to ${verb}`)
  }

  /**
   * Lanza la solicitud de permiso de Automatización de macOS.
   * Si ninguna app de música está abierta, abre Spotify (si está instalado) o Música,
   * porque macOS solo pregunta cuando se envía un evento a una app en ejecución.
   */
  async requestAutomation(): Promise<boolean> {
    const running = async (name: string) =>
      (await run(`return application "${name}" is running`).catch(() => 'false')).trim() === 'true'
    const hasSpotify = existsSync('/Applications/Spotify.app') || existsSync(join(homedir(), 'Applications/Spotify.app'))
    let targets: string[] = []
    if (await running('Spotify')) targets.push('Spotify')
    if (await running('Music')) targets.push('Music')
    if (!targets.length) targets = [hasSpotify ? 'Spotify' : 'Music']
    let ok = false
    for (const name of targets) {
      try {
        // Sin "if running": así abre la app si hace falta y macOS muestra el aviso.
        await run(`tell application "${name}" to get player state`)
        ok = true
      } catch (e) {
        if (String(e).includes('-1743')) this.automationDenied = true
      }
    }
    if (ok) this.automationDenied = false
    this.automationGranted = ok
    return ok
  }

  dispose(): void {
    this.bridge.dispose()
  }
}
