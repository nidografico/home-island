import { execFile } from 'child_process'

// Vigila los dispositivos Bluetooth conectados y avisa cuando uno se conecta o
// se desconecta. No hay una API ligera de eventos multiplataforma, así que se
// consulta el estado cada pocos segundos y se comparan las listas.

function run(cmd: string, args: string[], timeout = 6000): Promise<string> {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout, maxBuffer: 8 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
      resolve(err ? '' : stdout)
    })
  })
}

/** Nombres de los dispositivos Bluetooth conectados ahora mismo (macOS). */
async function connectedMac(): Promise<Set<string>> {
  const out = await run('system_profiler', ['SPBluetoothDataType', '-json'])
  const names = new Set<string>()
  if (!out) return names
  try {
    const data = JSON.parse(out)
    const groups = data?.SPBluetoothDataType ?? []
    for (const g of groups) {
      const list = g?.device_connected ?? g?.devices_list ?? []
      for (const entry of list) {
        for (const [name, info] of Object.entries(entry as Record<string, { device_isconnected?: string }>)) {
          // En device_connected todos están conectados; en devices_list hay que comprobarlo.
          const connected = g?.device_connected ? true : info?.device_isconnected === 'attrib_Yes'
          if (connected && name.trim()) names.add(name.trim())
        }
      }
    }
  } catch {
    /* formato inesperado */
  }
  return names
}

/** Nombres de los dispositivos Bluetooth presentes y en marcha (Windows, aproximado). */
async function connectedWin(): Promise<Set<string>> {
  const ps = `Get-PnpDevice -Class Bluetooth -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'OK' } | Select-Object -ExpandProperty FriendlyName`
  const out = await run('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', ps])
  const names = new Set<string>()
  for (const raw of out.split(/\r?\n/)) {
    const name = raw.trim()
    // Se descartan el adaptador/radio y las entradas genéricas: solo interesan los accesorios.
    if (!name || /bluetooth (radio|adapter|device|enumerator)|generic|microsoft/i.test(name)) continue
    names.add(name)
  }
  return names
}

export class BluetoothWatcher {
  private timer: NodeJS.Timeout | null = null
  private known: Set<string> | null = null
  private busy = false

  constructor(private onEvent: (name: string, connected: boolean) => void) {}

  private supported(): boolean {
    return process.platform === 'darwin' || process.platform === 'win32'
  }

  start(interval = 6000): void {
    if (this.timer || !this.supported()) return
    this.known = null // la primera lectura solo fija la línea base, sin avisar
    this.poll()
    this.timer = setInterval(() => this.poll(), interval)
  }

  private async poll(): Promise<void> {
    if (this.busy) return
    this.busy = true
    try {
      const now = process.platform === 'darwin' ? await connectedMac() : await connectedWin()
      if (this.known) {
        for (const name of now) if (!this.known.has(name)) this.onEvent(name, true)
        for (const name of this.known) if (!now.has(name)) this.onEvent(name, false)
      }
      this.known = now
    } finally {
      this.busy = false
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.known = null
  }
}
