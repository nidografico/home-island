import type { BrowserWindow } from 'electron'
import { diag } from './diag'

// macOS aparta las ventanas al hacer clic en el fondo de pantalla ("mostrar escritorio"),
// en Mission Control y en Exposé. La isla debe quedarse anclada arriba, como el escritorio
// o los widgets: se marca la ventana como "estacionaria" (NSWindowCollectionBehaviorStationary).
// Electron no lo ofrece, así que se llama a AppKit directamente con koffi.
const CAN_JOIN_ALL_SPACES = 1 << 0
const STATIONARY = 1 << 4
const IGNORES_CYCLE = 1 << 6
const FULL_SCREEN_AUXILIARY = 1 << 8

export function makeStationary(win: BrowserWindow): number | null {
  if (process.platform !== 'darwin') return null
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const koffi = require('koffi')
    const objc = koffi.load('/usr/lib/libobjc.A.dylib')
    const sel = objc.func('sel_registerName', 'uint64', ['str'])
    const sendPtr = objc.func('objc_msgSend', 'uint64', ['uint64', 'uint64'])
    const sendSet = objc.func('objc_msgSend', 'void', ['uint64', 'uint64', 'uint64'])

    const view = win.getNativeWindowHandle().readBigUInt64LE(0)
    const nsWindow = sendPtr(view, sel('window'))
    const current = Number(sendPtr(nsWindow, sel('collectionBehavior')))
    const next = current | CAN_JOIN_ALL_SPACES | STATIONARY | IGNORES_CYCLE | FULL_SCREEN_AUXILIARY
    sendSet(nsWindow, sel('setCollectionBehavior:'), next)
    const applied = Number(sendPtr(nsWindow, sel('collectionBehavior')))
    diag('window:stationary', { before: current, after: applied })
    return applied
  } catch (e) {
    diag('window:stationary-error', String(e))
    return null
  }
}
