import { execFile } from 'child_process'
import { screen } from 'electron'

export interface NotchGeometry {
  /** Ancho del notch en puntos (0 si la pantalla no tiene). */
  width: number
  /** Alto de la zona ocupada por la cámara (= barra de menús en pantallas con notch). */
  height: number
  /** Identificador del modelo, p. ej. "Mac16,12" (MacBook Air M4). */
  model: string
}

// macOS 12+ informa las zonas libres a cada lado del notch (auxiliaryTopLeft/RightArea)
// y el margen seguro superior. Así cada modelo (Air M2/M3/M4, Pro 14"/16") usa su medida real.
const SCRIPT = `
ObjC.import('AppKit')
JSON.stringify($.NSScreen.screens.js.map((s) => ({
  w: s.frame.size.width, h: s.frame.size.height,
  left: s.auxiliaryTopLeftArea.size.width, right: s.auxiliaryTopRightArea.size.width,
  top: s.safeAreaInsets.top
})))
`

const run = (cmd: string, args: string[]) =>
  new Promise<string>((resolve) => execFile(cmd, args, { timeout: 4000 }, (_e, out) => resolve(String(out ?? '').trim())))

let model = ''

export async function readNotch(): Promise<NotchGeometry> {
  if (process.platform !== 'darwin') return { width: 0, height: 0, model: '' }
  if (!model) model = await run('sysctl', ['-n', 'hw.model'])
  const primary = screen.getPrimaryDisplay()
  try {
    const screens = JSON.parse(await run('osascript', ['-l', 'JavaScript', '-e', SCRIPT])) as Array<{
      w: number; h: number; left: number; right: number; top: number
    }>
    const s = screens.find((x) => Math.round(x.w) === primary.bounds.width && Math.round(x.h) === primary.bounds.height) ?? screens[0]
    if (s && s.top > 0 && s.left > 0 && s.right > 0) {
      return { width: Math.round(s.w - s.left - s.right), height: Math.round(s.top), model }
    }
    return { width: 0, height: 0, model }
  } catch {
    // Respaldo: en pantallas con notch la barra de menús mide ~37 pt en lugar de ~24.
    const bar = primary.workArea.y - primary.bounds.y
    return bar > 30 ? { width: 210, height: bar, model } : { width: 0, height: 0, model }
  }
}
