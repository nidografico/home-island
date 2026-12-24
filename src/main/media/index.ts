import type { MediaCommand, NowPlaying } from '../../shared/types'
import { MacMediaProvider } from './mac'
import { WindowsMediaProvider } from './windows'
import { searchOnline } from '../search'

export interface MediaProvider {
  get(): Promise<NowPlaying | null>
  command(cmd: MediaCommand, arg?: number): Promise<void>
  dispose(): void
}

class NullProvider implements MediaProvider {
  async get() {
    return null
  }
  async command() {}
  dispose() {}
}

export const EMPTY: NowPlaying = { source: 'none', title: '', artist: '', album: '', playing: false }

export function createProvider(): MediaProvider {
  if (process.platform === 'darwin') return new MacMediaProvider()
  if (process.platform === 'win32') return new WindowsMediaProvider()
  return new NullProvider()
}

const artCache = new Map<string, string | null>()

/** "Canción, Artista - Video Oficial" -> "Canción, Artista" */
export function cleanTitle(t: string): string {
  return t
    .replace(/[([](?:official|oficial|video|lyric|letra|audio|hd|4k|visualizer|music video)[^)\]]*[)\]]/gi, '')
    .replace(/\s+[-|–]\s+(?:video|official|oficial|lyric|letra|audio)[^-|–]*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Busca carátula en iTunes cuando la app no la entrega (p. ej. Música de Apple). */
export async function fillArtwork(np: NowPlaying): Promise<NowPlaying> {
  if (np.artwork || !np.title) return np
  const key = `${np.artist}|${np.title}`
  if (!artCache.has(key)) {
    artCache.set(key, null)
    try {
      const q = np.source === 'system' ? cleanTitle(np.title) : `${np.artist} ${np.title}`
      const [hit] = await searchOnline(q, 1)
      artCache.set(key, hit?.artwork ?? null)
    } catch {
      artCache.delete(key)
    }
  }
  return { ...np, artwork: artCache.get(key) ?? undefined }
}

export class MediaPoller {
  current: NowPlaying = EMPTY
  private timer: NodeJS.Timeout | null = null
  private busy = false

  constructor(
    readonly provider: MediaProvider,
    private onChange: (np: NowPlaying, trackChanged: boolean) => void
  ) {}

  start(interval = 1200): void {
    this.stop()
    this.tick()
    this.timer = setInterval(() => this.tick(), interval)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  async tick(): Promise<void> {
    if (this.busy) return
    this.busy = true
    try {
      const raw = (await this.provider.get()) ?? EMPTY
      const np = await fillArtwork(raw)
      const changed = np.title !== this.current.title || np.artist !== this.current.artist
      this.current = np
      this.onChange(np, changed && np.source !== 'none')
    } finally {
      this.busy = false
    }
  }

  async command(cmd: MediaCommand, arg?: number): Promise<void> {
    await this.provider.command(cmd, arg)
    setTimeout(() => this.tick(), 250)
  }
}
