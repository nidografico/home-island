import { execFile, type ChildProcess } from 'child_process'

// Vigila el volumen del sistema en macOS con un solo proceso osascript (JXA) que
// imprime solo cuando cambia. Así podemos mostrar el volumen en la isla (HUD).
const SCRIPT = `
ObjC.import('stdlib')
const app = Application.currentApplication()
app.includeStandardAdditions = true
const out = $.NSFileHandle.fileHandleWithStandardOutput
const emit = (o) => out.writeData($(JSON.stringify(o) + '\\n').dataUsingEncoding($.NSUTF8StringEncoding))
let lastV = -1, lastM = null, first = true
while (true) {
  const s = app.getVolumeSettings()
  const v = Math.round(s.outputVolume)
  const m = s.outputMuted
  if (v !== lastV || m !== lastM) {
    if (!first) emit({ v: v, m: m })
    lastV = v; lastM = m; first = false
  }
  delay(0.25)
}
`

export class VolumeWatcher {
  private proc: ChildProcess | null = null
  private buf = ''

  constructor(private onChange: (level: number, muted: boolean) => void) {}

  start(): void {
    if (this.proc || process.platform !== 'darwin') return
    this.proc = execFile('osascript', ['-l', 'JavaScript', '-e', SCRIPT])
    this.proc.stdout?.on('data', (d: Buffer) => {
      this.buf += d.toString()
      let i
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim()
        this.buf = this.buf.slice(i + 1)
        if (!line) continue
        try {
          const o = JSON.parse(line)
          this.onChange(Math.max(0, Math.min(100, o.v)) / 100, !!o.m)
        } catch {
          /* línea incompleta o ajena */
        }
      }
    })
    this.proc.on('exit', () => {
      this.proc = null
    })
  }

  stop(): void {
    this.proc?.kill()
    this.proc = null
  }
}
