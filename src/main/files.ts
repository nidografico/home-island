import { readdir, stat } from 'fs/promises'
import { extname, join } from 'path'
import type { FileEntry } from '../shared/types'

export async function listDir(dir: string): Promise<FileEntry[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const out = await Promise.all(
    entries
      .filter((e) => !e.name.startsWith('.') && e.name !== 'desktop.ini')
      .map(async (e): Promise<FileEntry | null> => {
        const p = join(dir, e.name)
        try {
          const s = await stat(p)
          return { name: e.name, path: p, isDir: s.isDirectory(), size: s.size, ext: extname(e.name).toLowerCase() }
        } catch {
          return null
        }
      })
  )
  return (out.filter(Boolean) as FileEntry[]).sort((a, b) =>
    a.isDir === b.isDir ? a.name.localeCompare(b.name, undefined, { numeric: true }) : a.isDir ? -1 : 1
  )
}

export async function describe(paths: string[]): Promise<FileEntry[]> {
  const out: FileEntry[] = []
  for (const p of paths) {
    try {
      const s = await stat(p)
      out.push({ name: p.split(/[\\/]/).pop() || p, path: p, isDir: s.isDirectory(), size: s.size, ext: extname(p).toLowerCase() })
    } catch {
      /* el archivo ya no existe: se omite */
    }
  }
  return out
}
