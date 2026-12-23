import { app } from 'electron'
import { ChildProcessWithoutNullStreams, spawn } from 'child_process'
import { writeFileSync } from 'fs'
import { join } from 'path'
import { createInterface } from 'readline'
import type { MediaCommand, NowPlaying } from '../../shared/types'
import type { MediaProvider } from './index'

// Proceso de PowerShell persistente que habla con
// Windows.Media.Control (los controles multimedia del sistema, SMTC).
// Funciona con Spotify, navegadores, Groove/Reproductor multimedia, etc.
// Protocolo: una línea de comando por stdin -> una línea JSON por stdout.
const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation` + '`' + String.raw`1'
})[0]
function Await($op, [Type]$type) {
  $task = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
  $task.Wait(-1) | Out-Null
  $task.Result
}
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$lastKey = ''
$lastArt = $null

function Get-Art($props) {
  if ($null -eq $props.Thumbnail) { return $null }
  $stream = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
  $net = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
  $ms = New-Object System.IO.MemoryStream
  $net.CopyTo($ms)
  $type = if ($stream.ContentType) { $stream.ContentType } else { 'image/png' }
  $b64 = [Convert]::ToBase64String($ms.ToArray())
  $ms.Dispose(); $net.Dispose()
  return "data:$type;base64,$b64"
}

function Reply($obj) { [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress)); [Console]::Out.Flush() }

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $parts = $line.Split(' ')
  try {
    $s = $mgr.GetCurrentSession()
    if ($null -eq $s) { Reply @{ source = 'none' }; continue }
    switch ($parts[0]) {
      'get' {
        $props = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
        $info = $s.GetPlaybackInfo()
        $tl = $s.GetTimelineProperties()
        $key = "$($props.Title)|$($props.Artist)"
        if ($key -ne $lastKey) { $lastKey = $key; try { $lastArt = Get-Art $props } catch { $lastArt = $null } }
        Reply @{
          source = 'system'
          app = $s.SourceAppUserModelId
          title = $props.Title
          artist = $props.Artist
          album = $props.AlbumTitle
          artwork = $lastArt
          playing = ($info.PlaybackStatus.ToString() -eq 'Playing')
          position = $tl.Position.TotalSeconds
          duration = $tl.EndTime.TotalSeconds
        }
      }
      'toggle' { $null = Await ($s.TryTogglePlayPauseAsync()) ([bool]); Reply @{ ok = $true } }
      'next'   { $null = Await ($s.TrySkipNextAsync()) ([bool]); Reply @{ ok = $true } }
      'prev'   { $null = Await ($s.TrySkipPreviousAsync()) ([bool]); Reply @{ ok = $true } }
      'seek'   { $null = Await ($s.TryChangePlaybackPositionAsync([long]([double]$parts[1] * 10000000))) ([bool]); Reply @{ ok = $true } }
      default  { Reply @{ ok = $false } }
    }
  } catch {
    Reply @{ error = $_.Exception.Message }
  }
}
`

export class WindowsMediaProvider implements MediaProvider {
  private proc: ChildProcessWithoutNullStreams | null = null
  private queue: Array<(line: string | null) => void> = []

  private ensure(): ChildProcessWithoutNullStreams {
    if (this.proc && !this.proc.killed && this.proc.exitCode === null) return this.proc
    const file = join(app.getPath('userData'), 'media-bridge.ps1')
    writeFileSync(file, '\uFEFF' + SCRIPT, 'utf8')
    const proc = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], {
      windowsHide: true
    })
    createInterface({ input: proc.stdout }).on('line', (line) => this.queue.shift()?.(line))
    proc.on('exit', () => {
      this.queue.splice(0).forEach((r) => r(null))
      this.proc = null
    })
    proc.stderr.on('data', () => {})
    this.proc = proc
    return proc
  }

  private send(cmd: string): Promise<any> {
    return new Promise((resolve) => {
      const proc = this.ensure()
      const timer = setTimeout(() => {
        const i = this.queue.indexOf(done)
        if (i >= 0) this.queue.splice(i, 1)
        resolve(null)
      }, 6000)
      const done = (line: string | null) => {
        clearTimeout(timer)
        try {
          resolve(line ? JSON.parse(line) : null)
        } catch {
          resolve(null)
        }
      }
      this.queue.push(done)
      proc.stdin.write(cmd + '\n')
    })
  }

  async get(): Promise<NowPlaying | null> {
    const r = await this.send('get')
    if (!r || r.error || r.source === 'none' || !r.title) return null
    return {
      source: 'system',
      app: prettyApp(r.app),
      title: r.title ?? '',
      artist: r.artist ?? '',
      album: r.album ?? '',
      artwork: r.artwork || undefined,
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

function prettyApp(id?: string): string | undefined {
  if (!id) return undefined
  const lower = id.toLowerCase()
  if (lower.includes('spotify')) return 'Spotify'
  if (lower.includes('chrome')) return 'Chrome'
  if (lower.includes('msedge')) return 'Edge'
  if (lower.includes('firefox')) return 'Firefox'
  if (lower.includes('zunemusic') || lower.includes('media')) return 'Reproductor multimedia'
  return id.split('!')[0].split('.').pop()
}
