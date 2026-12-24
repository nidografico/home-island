import { app } from 'electron'
import { appendFileSync, existsSync, renameSync, statSync } from 'fs'
import { join } from 'path'

// Registro de diagnóstico: por qué la isla se abre o se cierra y si la ventana se mueve.
// Archivo: <datos de la app>/diagnostics.log (máx. ~300 KB, con una copia anterior).
const file = () => join(app.getPath('userData'), 'diagnostics.log')

export function diag(event: string, data?: unknown): void {
  try {
    const f = file()
    if (existsSync(f) && statSync(f).size > 300_000) renameSync(f, f + '.old')
    const t = new Date().toISOString().slice(11, 23)
    appendFileSync(f, `${t} ${event}${data === undefined ? '' : ' ' + JSON.stringify(data)}\n`)
  } catch {
    /* el diagnóstico nunca debe romper la app */
  }
}
