import { useEffect, useState } from 'react'
import type { FileEntry, Settings, Track } from '../../../shared/types'
import type { Player } from '../player'
import { baseName, cx, fmtSize } from '../util'
import { Close, File, Folder, Music, Pin, Plus, Up } from './Icons'

const AUDIO = new Set(['.mp3', '.m4a', '.aac', '.flac', '.wav', '.ogg', '.opus', '.aiff', '.aif', '.wma'])

const toTrack = (f: FileEntry): Track => ({
  id: 'local:' + f.path,
  kind: 'local',
  title: f.name.replace(/\.[^.]+$/, ''),
  artist: '',
  album: baseName(f.path.slice(0, -f.name.length)),
  filePath: f.path
})

function dragOut(e: React.DragEvent, path: string) {
  e.preventDefault()
  window.island.files.startDrag(path)
}

interface Props {
  settings: Settings
  update: (p: Partial<Settings>) => void
  player: Player
  dragging: boolean
}

export function FoldersView({ settings, update, player, dragging }: Props) {
  const [shelf, setShelf] = useState<FileEntry[]>([])
  const [dir, setDir] = useState<string>(settings.shortcuts[0] ?? '')
  const [entries, setEntries] = useState<FileEntry[]>([])
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)
  const [overShortcuts, setOverShortcuts] = useState(false)

  useEffect(() => {
    window.island.files.describe(settings.shelf).then(setShelf)
  }, [settings.shelf])

  useEffect(() => {
    if (!dir) return
    setError('')
    window.island.files
      .list(dir)
      .then(setEntries)
      .catch(() => {
        setEntries([])
        setError('No hay permiso para leer esta carpeta.')
      })
  }, [dir])

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setOver(false)
    const paths = Array.from(e.dataTransfer.files).map((f) => window.island.files.pathFor(f)).filter(Boolean)
    if (paths.length) update({ shelf: Array.from(new Set([...settings.shelf, ...paths])) })
  }

  // Soltar carpetas en la barra las fija como accesos directos (los archivos van al estante).
  const onDropShortcut = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setOverShortcuts(false)
    const paths = Array.from(e.dataTransfer.files).map((f) => window.island.files.pathFor(f)).filter(Boolean)
    const items = await window.island.files.describe(paths)
    const dirs = items.filter((i) => i.isDir).map((i) => i.path)
    const files = items.filter((i) => !i.isDir).map((i) => i.path)
    const patch: Partial<Settings> = {}
    if (dirs.length) patch.shortcuts = Array.from(new Set([...settings.shortcuts, ...dirs]))
    if (files.length) patch.shelf = Array.from(new Set([...settings.shelf, ...files]))
    if (dirs.length || files.length) update(patch)
    if (dirs[0]) setDir(dirs[0])
  }

  const addFolder = async () => {
    const p = await window.island.files.pickFolder()
    if (p && !settings.shortcuts.includes(p)) update({ shortcuts: [...settings.shortcuts, p] })
    if (p) setDir(p)
  }

  const openEntry = (f: FileEntry) => {
    if (f.isDir) setDir(f.path)
    else if (AUDIO.has(f.ext)) player.play(toTrack(f), entries.filter((x) => AUDIO.has(x.ext)).map(toTrack))
    else window.island.files.open(f.path)
  }

  const parent = dir.replace(/[\\/][^\\/]+[\\/]?$/, '') || dir
  const pinned = settings.shortcuts.includes(dir)

  return (
    <div className="folders">
      <div
        className={cx('shelf', (over || dragging) && 'shelf-over')}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <div className="pane-head">
          <span>Estante</span>
          {shelf.length > 0 && <button className="link" onClick={() => update({ shelf: [] })}>Vaciar</button>}
        </div>
        {shelf.length === 0 ? (
          <div className="shelf-empty">Suelta archivos aquí para tenerlos a mano. Arrástralos de vuelta a cualquier app.</div>
        ) : (
          <div className="shelf-grid">
            {shelf.map((f) => (
              <div
                key={f.path}
                className="tile"
                draggable
                onDragStart={(e) => dragOut(e, f.path)}
                onDoubleClick={() => window.island.files.open(f.path)}
                title={f.path}
              >
                <button className="tile-x" onClick={() => update({ shelf: settings.shelf.filter((p) => p !== f.path) })}>
                  <Close width={10} height={10} />
                </button>
                {f.isDir ? <Folder width={26} height={26} /> : AUDIO.has(f.ext) ? <Music width={26} height={26} /> : <File width={26} height={26} />}
                <span>{f.name}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="browser">
        <div
          className={cx('shortcuts', overShortcuts && 'over')}
          onDragOver={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setOverShortcuts(true)
          }}
          onDragLeave={() => setOverShortcuts(false)}
          onDrop={onDropShortcut}
        >
          {settings.shortcuts.map((p) => (
            <div
              key={p}
              role="button"
              className={cx('shortcut', p === dir && 'on')}
              onClick={() => setDir(p)}
              onDoubleClick={() => window.island.files.open(p)}
              title={`${p}\nClic: ver aquí · Doble clic: abrir`}
            >
              <Folder width={20} height={20} />
              <span>{baseName(p)}</span>
              <button
                className="sc-x"
                title="Quitar acceso directo"
                onClick={(e) => {
                  e.stopPropagation()
                  update({ shortcuts: settings.shortcuts.filter((x) => x !== p) })
                }}
              >
                <Close width={9} height={9} />
              </button>
            </div>
          ))}
          <button className="shortcut add" onClick={addFolder} title="Agregar acceso directo">
            <Plus width={18} height={18} />
            <span>{settings.shortcuts.length ? 'Agregar' : 'Suelta carpetas aquí'}</span>
          </button>
        </div>
        <div className="pane-head">
          <button className="icon-btn sm" onClick={() => setDir(parent)} title="Subir"><Up width={14} height={14} /></button>
          <span className="crumb" title={dir}><bdi>{dir || 'Elige una carpeta'}</bdi></span>
          {dir && (
            <button
              className={cx('icon-btn sm', pinned && 'on')}
              title={pinned ? 'Quitar de accesos directos' : 'Fijar como acceso directo'}
              onClick={() =>
                update({ shortcuts: pinned ? settings.shortcuts.filter((p) => p !== dir) : [...settings.shortcuts, dir] })
              }
            >
              <Pin width={13} height={13} />
            </button>
          )}
        </div>
        <div className="list compact">
          {error && <div className="hint err">{error}</div>}
          {!error && entries.length === 0 && dir && <div className="hint">Carpeta vacía</div>}
          {entries.map((f) => (
            <div
              key={f.path}
              className="row"
              draggable
              onDragStart={(e) => dragOut(e, f.path)}
              onDoubleClick={() => openEntry(f)}
              title={f.isDir ? 'Doble clic para abrir' : AUDIO.has(f.ext) ? 'Doble clic para reproducir en la isla' : 'Doble clic para abrir'}
            >
              <span className={cx('row-icon', f.isDir && 'dir')}>
                {f.isDir ? <Folder width={15} height={15} /> : AUDIO.has(f.ext) ? <Music width={15} height={15} /> : <File width={15} height={15} />}
              </span>
              <div className="row-text"><strong>{f.name}</strong></div>
              {!f.isDir && <span className="row-dim">{fmtSize(f.size)}</span>}
              <button className="link" onClick={() => window.island.files.reveal(f.path)}>Mostrar</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
