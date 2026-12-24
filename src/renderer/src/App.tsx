import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { IslandNotification, NowPlaying, Placement, Settings } from '../../shared/types'
import { usePlayer } from './player'
import { cx } from './util'
import { MusicView, useCurrent } from './components/MusicView'
import { SearchView } from './components/SearchView'
import { FoldersView } from './components/FoldersView'
import { SettingsView } from './components/SettingsView'
import { SetupWizard } from './components/SetupWizard'
import { Visualizer } from './components/Visualizer'
import { Marquee } from './components/Marquee'
import { LyricsView } from './components/LyricsView'
import { useLyrics } from './lyrics'
import { NotificationCard } from './components/NotificationCard'
import { Folder, Gear, Island, Lyrics as LyricsIcon, Music, Pin, Search } from './components/Icons'

type Tab = 'music' | 'lyrics' | 'search' | 'folders' | 'settings'

const TABS: Array<{ id: Tab; label: string; icon: ReactNode }> = [
  { id: 'music', label: 'Música', icon: <Music width={15} height={15} /> },
  { id: 'lyrics', label: 'Letra', icon: <LyricsIcon width={15} height={15} /> },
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
  const [place, setPlace] = useState<Placement>({ atTop: true, centered: true, notch: false, barHeight: 32, notchWidth: 0, notchHeight: 0, model: '' })
  const dragRef = useRef<{ x: number; y: number; started: boolean } | null>(null)
  const suppressClick = useRef(false)
  const islandRef = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<number | undefined>(undefined)
  const player = usePlayer()
  const cur = useCurrent(np, player)
  const lyr = useLyrics(cur)
  // Cola de notificaciones: se muestran de una en una y luego vuelve la música.
  const [notifs, setNotifs] = useState<IslandNotification[]>([])
  const notif = notifs[0]
  const dismiss = useCallback(() => setNotifs((q) => q.slice(1)), [])

  const setupMode = !!settings?.firstRun
  const keepOpen = pinned || setupMode || dragging || engaged

  useEffect(() => {
    const api = window.island
    api.settings.get().then(setSettings)
    api.media.get().then(setNp)
    api.island.placement().then(setPlace)
    const offs = [
      api.media.onUpdate(setNp),
      api.island.onHover(setHover),
      api.island.onBlur(() => setEngaged(false)),
      api.island.onPlacement(setPlace),
      api.settings.onChange(setSettings),
      api.notifications.onNotify((n) => setNotifs((q) => (q.some((x) => x.id === n.id) ? q : [...q, n].slice(-10)))),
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
      closeTimer.current = window.setTimeout(() => setExpanded(false), settings?.collapseDelay ?? 800)
    }
  }, [hover, keepOpen, settings?.collapseDelay])

  useEffect(() => {
    window.island.island.setInteractive(keepOpen)
  }, [keepOpen])

  // Cada notificación se ve unos segundos (se pausa con el cursor encima).
  useEffect(() => {
    if (!notif || hover) return
    const t = window.setTimeout(dismiss, 6000)
    return () => window.clearTimeout(t)
  }, [notif, hover, dismiss])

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

  // Mover la isla: mantener pulsado sobre la pastilla o la barra de pestañas y arrastrar.
  useEffect(() => {
    const move = (e: MouseEvent) => {
      const d = dragRef.current
      if (!d || d.started) return
      if (Math.abs(e.screenX - d.x) + Math.abs(e.screenY - d.y) > 12) {
        d.started = true
        document.body.classList.add('moving')
        window.island.island.dragStart()
      }
    }
    const up = () => {
      const d = dragRef.current
      dragRef.current = null
      if (d?.started) {
        suppressClick.current = true
        setTimeout(() => (suppressClick.current = false), 50)
        document.body.classList.remove('moving')
        window.island.island.dragEnd()
      }
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
  }, [])

  const beginDrag = (e: React.MouseEvent) => {
    if (e.button !== 0 || settings?.lockPosition !== false) return
    if ((e.target as HTMLElement).closest('button, input, select, a, [draggable="true"], .bar')) return
    dragRef.current = { x: e.screenX, y: e.screenY, started: false }
  }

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
  const line = settings.lyricsInPill && lyr.active >= 0 ? lyr.lyrics?.synced?.[lyr.active]?.text : ''
  const pillText = cur ? line || [cur.title, cur.artist].filter(Boolean).join(' · ') : ''

  return (
    <div
      className={cx('stage', place.notch && place.centered && 'notch', !place.atTop && 'floating', settings.lockPosition === false && 'movable')}
      style={{ ['--bar' as string]: `${place.barHeight}px`, ['--notch-w' as string]: `${place.notchWidth || 210}px` } as React.CSSProperties}
    >
      <div
        ref={islandRef}
        className={cx('island', big ? 'open' : 'closed', cur && !big && !notif && 'has-media', notif && !big && 'notifying', setupMode && 'setup-mode')}
        onMouseDownCapture={() => {
          setEngaged(true)
          window.island.island.focus()
        }}
        onFocus={() => setEngaged(true)}
        onContextMenu={(e) => {
          e.preventDefault()
          window.island.island.menu()
        }}
      >
        {!big && notif && (
          <div className="notif-wrap">
            <NotificationCard
              n={notif}
              onOpen={() => {
                window.island.notifications.click(notif)
                dismiss()
              }}
              onClose={dismiss}
            />
          </div>
        )}

        {!big && !notif && (
          <div
            className="pill"
            onMouseDown={beginDrag}
            onClick={() => !suppressClick.current && setExpanded(true)}
            title={settings.lockPosition ? 'Clic derecho: menú' : 'Arrastra para mover la isla · Clic derecho: menú'}
          >
            {cur ? (
              <>
                <div className="pill-art" style={cur.artwork ? { backgroundImage: `url("${cur.artwork}")` } : undefined}>
                  {!cur.artwork && <Music width={12} height={12} />}
                </div>
                <Visualizer playing={cur.playing} className="pill-viz" />
                <Marquee className="pill-text" text={pillText} />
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
                {(() => {
                  const tabBtn = (t: (typeof TABS)[number]) => (
                    <button key={t.id} className={cx('tab', tab === t.id && 'on')} onClick={() => setTab(t.id)} title={t.label}>
                      {t.icon}
                      <span>{t.label}</span>
                    </button>
                  )
                  const pinBtn = (
                    <button
                      className={cx('icon-btn sm', pinned && 'on')}
                      title={pinned ? 'Desfijar (Esc)' : 'Mantener abierta'}
                      onClick={() => setPinned(!pinned)}
                    >
                      <Pin width={14} height={14} />
                    </button>
                  )
                  // Mac con notch: las pestañas se reparten a ambos lados de la cámara.
                  if (place.notch && place.centered) {
                    return (
                      <header className="tabs split" onMouseDown={beginDrag} title="Arrastra un espacio vacío para mover la isla">
                        <div className="tabs-side">{TABS.slice(0, 3).map(tabBtn)}</div>
                        <span className="notch-gap" />
                        <div className="tabs-side right">
                          {TABS.slice(3).map(tabBtn)}
                          {pinBtn}
                        </div>
                      </header>
                    )
                  }
                  return (
                    <header className="tabs" onMouseDown={beginDrag} title="Arrastra un espacio vacío para mover la isla">
                      {TABS.map(tabBtn)}
                      <span className="pill-spacer" />
                      {cur && tab !== 'music' && (
                        <button className="mini-now" onClick={() => setTab('music')} title={cur.title}>
                          <Visualizer playing={cur.playing} />
                          <span>{cur.title}</span>
                        </button>
                      )}
                      {pinBtn}
                    </header>
                  )
                })()}
                {notif && (
                  <div className="notif-overlay">
                    <NotificationCard
                      n={notif}
                      onOpen={() => {
                        window.island.notifications.click(notif)
                        dismiss()
                      }}
                      onClose={dismiss}
                    />
                  </div>
                )}
                <div className="view">
                  {tab === 'music' && <MusicView cur={cur} player={player} onSearch={() => setTab('search')} />}
                  {tab === 'lyrics' && <LyricsView cur={cur} player={player} state={lyr} />}
                  {tab === 'search' && <SearchView player={player} active={tab === 'search'} hasYtKey={!!settings.youtubeApiKey} onSaveKey={(k) => update({ youtubeApiKey: k })} />}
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
