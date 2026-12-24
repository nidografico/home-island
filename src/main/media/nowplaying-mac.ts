import { app } from 'electron'
import { ChildProcessWithoutNullStreams, spawn } from 'child_process'
import { writeFileSync } from 'fs'
import { join } from 'path'
import { createInterface } from 'readline'
import type { MediaCommand, NowPlaying } from '../../shared/types'

// Lee el "Reproduciendo ahora" del sistema (MediaRemote) con JXA.
// osascript es un binario de Apple, así que puede consultar MediaRemote en
// macOS recientes, donde las apps de terceros ya no tienen acceso directo.
// Cubre YouTube y otros sitios en Safari/Chrome/Edge/Firefox, y cualquier app
// que publique lo que reproduce. Proceso persistente: una línea por comando.
const SCRIPT = String.raw`
ObjC.import('Foundation')
$.NSBundle.bundleWithPath('/System/Library/PrivateFrameworks/MediaRemote.framework').load
ObjC.bindFunction('MRMediaRemoteSendCommand', ['bool', ['int', 'id']])
ObjC.bindFunction('MRMediaRemoteSetElapsedTime', ['void', ['double']])
const R = $.NSClassFromString('MRNowPlayingRequest')
const stdin = $.NSFileHandle.fileHandleWithStandardInput
const stdout = $.NSFileHandle.fileHandleWithStandardOutput

function out(o) {
  stdout.writeData($(JSON.stringify(o) + '\n').dataUsingEncoding($.NSUTF8StringEncoding))
}
function nil(v) { return !v || (v.isNil && v.isNil()) }
function str(v) { try { return nil(v) ? null : ObjC.unwrap(v) } catch (e) { return null } }

function get() {
  const item = R.localNowPlayingItem
  if (nil(item)) return { none: true }
  const info = item.nowPlayingInfo
  if (nil(info)) return { none: true }
  const g = (k) => str(info.objectForKey('kMRMediaRemoteNowPlayingInfo' + k))
  const title = g('Title')
  if (!title) return { none: true }
  const elapsed = g('ElapsedTime') || 0
  const rate = g('PlaybackRate') || 0
  const ts = g('Timestamp')
  const playing = !!str(R.localIsPlaying)
  let position = elapsed
  if (playing && ts && ts.getTime) position = elapsed + Math.max(0, (Date.now() - ts.getTime()) / 1000) * (rate || 1)
  let bundle = null, parent = null, name = null
  try {
    const client = R.localNowPlayingPlayerPath.client
    bundle = str(client.bundleIdentifier)
    parent = str(client.parentApplicationBundleIdentifier)
    name = str(client.displayName)
  } catch (e) {}
  return { title, artist: g('Artist') || '', album: g('Album') || '', duration: g('Duration') || 0, position, playing, bundle: parent || bundle, app: name }
}

const CMD = { play: 0, pause: 1, toggle: 2, next: 4, prev: 5 }
let buf = ''
while (true) {
  const data = stdin.availableData
  if (!data || data.length == 0) break
  buf += ObjC.unwrap($.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding))
  let i
  while ((i = buf.indexOf('\n')) >= 0) {
    const parts = buf.slice(0, i).trim().split(' ')
    buf = buf.slice(i + 1)
    try {
      if (parts[0] === 'get') out(get())
      else if (parts[0] === 'seek') { $.MRMediaRemoteSetElapsedTime(Number(parts[1]) || 0); out({ ok: true }) }
      else if (parts[0] in CMD) out({ ok: $.MRMediaRemoteSendCommand(CMD[parts[0]], $()) })
      else out({ ok: false })
    } catch (e) {
      out({ error: String(e) })
    }
  }
}
`

export interface SystemNowPlaying extends NowPlaying {
  bundle?: string
}

export class MacNowPlayingBridge {
  private proc: ChildProcessWithoutNullStreams | null = null
  private queue: Array<(line: string | null) => void> = []
  private failures = 0

  private ensure(): ChildProcessWithoutNullStreams {
    if (this.proc && this.proc.exitCode === null && !this.proc.killed) return this.proc
    const file = join(app.getPath('userData'), 'nowplaying-bridge.js')
    writeFileSync(file, SCRIPT, 'utf8')
    const proc = spawn('/usr/bin/osascript', ['-l', 'JavaScript', file])
    createInterface({ input: proc.stdout }).on('line', (line) => this.queue.shift()?.(line))
    proc.stderr.on('data', () => {})
    proc.on('exit', () => {
      this.queue.splice(0).forEach((r) => r(null))
      this.proc = null
    })
    this.proc = proc
    return proc
  }

  private send(cmd: string): Promise<any> {
    // Si falla varias veces seguidas (p. ej. una versión de macOS sin MediaRemote), se desactiva.
    if (this.failures > 5) return Promise.resolve(null)
    return new Promise((resolve) => {
      const proc = this.ensure()
      const done = (line: string | null) => {
        clearTimeout(timer)
        let r: any = null
        try {
          r = line ? JSON.parse(line) : null
        } catch {}
        this.failures = r && !r.error ? 0 : this.failures + 1
        resolve(r)
      }
      const timer = setTimeout(() => {
        const i = this.queue.indexOf(done)
        if (i >= 0) this.queue.splice(i, 1)
        this.failures++
        resolve(null)
      }, 3000)
      this.queue.push(done)
      proc.stdin.write(cmd + '\n')
    })
  }

  async get(): Promise<SystemNowPlaying | null> {
    const r = await this.send('get')
    if (!r || r.none || r.error || !r.title) return null
    return {
      source: 'system',
      app: prettyApp(r.bundle, r.app),
      bundle: r.bundle ?? undefined,
      title: r.title,
      artist: r.artist ?? '',
      album: r.album ?? '',
      playing: !!r.playing,
      position: r.position || undefined,
      duration: r.duration || undefined
    }
  }

  async command(cmd: MediaCommand, arg?: number): Promise<void> {
    await this.send(cmd === 'seek' ? `seek ${Number(arg) || 0}` : cmd)
  }

  dispose(): void {
    this.proc?.kill()
  }
}

function prettyApp(bundle?: string, name?: string): string | undefined {
  const b = (bundle ?? '').toLowerCase()
  if (b.includes('safari') || b.includes('webkit')) return 'Safari'
  if (b.includes('chrome')) return 'Chrome'
  if (b.includes('edgemac')) return 'Edge'
  if (b.includes('firefox')) return 'Firefox'
  if (b.includes('brave')) return 'Brave'
  if (b.includes('arc')) return 'Arc'
  if (b.includes('spotify')) return 'Spotify'
  if (b === 'com.apple.music') return 'Música'
  return name ?? undefined
}
