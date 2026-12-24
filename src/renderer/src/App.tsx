import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { NowPlaying, Settings } from '../../shared/types'
import { usePlayer } from './player'
import { cx } from './util'
import { MusicView, useCurrent } from './components/MusicView'
import { SearchView } from './components/SearchView'
import { FoldersView } from './components/FoldersView'
import { SettingsView } from './components/SettingsView'
import { SetupWizard } from './components/SetupWizard'
import { Visualizer } from './components/Visualizer'
import { Folder, Gear, Island, Music, Pin, Search } from './components/Icons'

type Tab = 'music' | 'search' | 'folders' | 'settings'

const TABS: Array<{ id: Tab; label: string; icon: ReactNode }> = [
  { id: 'music', label: 'Música', icon: <Music width={15} height={15} /> },
  { id: 'search', label: 'Buscar', icon: <Search width={15} height={15} /> },
  { id: 'folders', label: 'Carpetas', icon: <Folder width={15} height={15} /> },
  { id: 'settings', label: 'Ajustes', icon: <Gear width={15} height={15} /> }
]

const EMPTY: NowPlaying = { source: 'none', title: '', artist: '', album: '', playing: false }

export default function App() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [np, setNp] = useState<NowPlaying>(EMPTY)
  const [hover, setHover] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [pinned, setPinned] = useState(false)
  /** true después de hacer clic dentro: la isla no se cierra hasta un clic fuera o Esc. */
  const [engaged, setEngaged] = useState(false)
  const [tab, setTab] = useState<Tab>('music')
  const [dragging, setDragging] = useState(false)
  const [clock, setClock] = useState(() => new Date())
  const [notch, setNotch] = useState<{ notch: boolean; barHeight: number }>({ notch: false, barHeight: 32 })
  const islandRef = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<number | undefined>(undefined)
  const player = usePlayer()
  const cur = useCurrent(np, player)

  const setupMode = !!settings?.firstRun
  const keepOpen = pinned || setupMode || dragging || engaged

  useEffect(() => {
    const api = window.island
    api.settings.get().then(setSettings)
    api.media.get().then(setNp)
    api.app.info().then((i) => setNotch({ notch: i.notch, barHeight: i.barHeight }))
    const offs = [
      api.media.onUpdate(setNp),
      api.island.onHover(setHover),
      api.island.onBlur(() => setEngaged(false)),
      api.island.onOpen((view) => {
        if (view === 'setup') api.settings.get().then(setSettings)
        setTab(view === 'setup' ? 'settings' : (view as Tab))
        setExpanded(true)
        setPinned(true)
      })
    ]
    const t = setInterval(() => setClock(new Date()), 15000)
    return () => {
      offs.forEach((o) => o())
      clearInterval(t)
    }
  }, [])

  // Abrir al pasar el cursor; cerrar con retraso al salir.
  useEffect(() => {
    window.clearTimeout(closeTimer.current)
    if (hover || keepOpen) {
      setExpanded(true)
    } else {
      closeTimer.current = window.setTimeout(() => setExpanded(false), settings?.collapseDelay ?? 450)
    }
  }, [hover, keepOpen, settings?.collapseDelay])

  useEffect(() => {
    window.island.island.setInteractive(keepOpen)
  }, [keepOpen])

  // Informa al proceso principal qué zona de la ventana es la isla (para los clics).
  useLayoutEffect(() => {
    const el = islandRef.current
    if (!el) return
    const report = () => {
      const r = el.getBoundingClientRect()
      window.island.island.setRect({ x: r.x, y: r.y, width: r.width, height: r.height })
    }
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Arrastrar archivos sobre la isla abre el estante.
  useEffect(() => {
    let depth = 0
    const enter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      depth++
      setDragging(true)
      setTab('folders')
    }
    const leave = () => {
      depth = Math.max(0, depth - 1)
      if (!depth) setDragging(false)
    }
    const drop = () => {
      depth = 0
      setDragging(false)
    }
    const over = (e: DragEvent) => e.preventDefault()
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    window.addEventListener('dragover', over)
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'q') window.island.app.quit()
      if (e.key === 'Escape' && !setupMode) {
        setEngaged(false)
        setPinned(false)
        setExpanded(false)
      }
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
      window.removeEventListener('dragover', over)
      window.removeEventListener('keydown', key)
    }
  }, [setupMode])

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => (s ? { ...s, ...patch } : s))
    window.island.settings.set(patch).then(setSettings)
  }, [])

  const addMusicFolder = useCallback(async () => {
    const p = await window.island.files.pickFolder()
    if (!p) return
    const s = await window.island.settings.get()
    if (!s.musicFolders.includes(p)) update({ musicFolders: [...s.musicFolders, p] })
    await window.island.search.reindex()
  }, [update])

  if (!settings) return null

  const time = clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const big = expanded

  return (
    <div className={cx('stage', notch.notch && 'notch')} style={{ ['--bar' as string]: `${notch.barHeight}px` }}>
      <div
        ref={islandRef}
        className={cx('island', big ? 'open' : 'closed', cur && !big && 'has-media', setupMode && 'setup-mode')}
        onMouseDown={() => {
          setEngaged(true)
          window.island.island.focus()
        }}
        onFocus={() => setEngaged(true)}
        onContextMenu={(e) => {
          e.preventDefault()
          window.island.island.menu()
        }}
      >
        {!big && (
          <div className="pill" onClick={() => setExpanded(true)}>
            {cur ? (
              <>
                <div className="pill-art" style={cur.artwork ? { backgroundImage: `url("${cur.artwork}")` } : undefined}>
                  {!cur.artwork && <Music width={12} height={12} />}
                </div>
                <span className="pill-spacer" />
                <Visualizer playing={cur.playing} />
              </>
            ) : (
              <>
                <Island width={14} height={14} className="pill-logo" />
                <span className="pill-spacer" />
                <span className="pill-time">{time}</span>
              </>
            )}
          </div>
        )}

        {big && (
          <div className="panel">
            {setupMode ? (
              <SetupWizard settings={settings} update={update} addMusicFolder={addMusicFolder} onDone={() => setPinned(false)} />
            ) : (
              <>
                <header className="tabs">
                  {TABS.map((t) => (
                    <button key={t.id} className={cx('tab', tab === t.id && 'on')} onClick={() => setTab(t.id)}>
                      {t.icon}
                      <span>{t.label}</span>
                    </button>
                  ))}
                  <span className="pill-spacer" />
                  {cur && tab !== 'music' && (
                    <button className="mini-now" onClick={() => setTab('music')} title={cur.title}>
                      <Visualizer playing={cur.playing} />
                      <span>{cur.title}</span>
                    </button>
                  )}
                  <button
                    className={cx('icon-btn sm', pinned && 'on')}
                    title={pinned ? 'Desfijar (Esc)' : 'Mantener abierta'}
                    onClick={() => setPinned(!pinned)}
                  >
                    <Pin width={14} height={14} />
                  </button>
                </header>
                <div className="view">
                  {tab === 'music' && <MusicView cur={cur} player={player} onSearch={() => setTab('search')} />}
                  {tab === 'search' && <SearchView player={player} active={tab === 'search'} />}
                  {tab === 'folders' && <FoldersView settings={settings} update={update} player={player} dragging={dragging} />}
                  {tab === 'settings' && (
                    <SettingsView settings={settings} update={update} addMusicFolder={addMusicFolder} onSetup={() => update({ firstRun: true })} />
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
