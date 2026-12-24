import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { IslandNotification, NowPlaying, Placement, Settings } from '../../shared/types'
import { usePlayer } from './player'
import { cx } from './util'
import { useCurrent } from './components/MusicView'
import { HubView, type HubPanel } from './components/HubView'
import { FoldersView } from './components/FoldersView'
import { SettingsView } from './components/SettingsView'
import { SetupWizard } from './components/SetupWizard'
import { Visualizer } from './components/Visualizer'
import { Marquee } from './components/Marquee'
import { AgendaView } from './components/AgendaView'
import { useLyrics } from './lyrics'
import { useBattery, useWeather } from './glances'
import { NotificationCard } from './components/NotificationCard'
import { openDonate } from './util'
import { Calendar, Close, Folder, Gear, Heart, Island, Music, Pin } from './components/Icons'

type Tab = 'home' | 'agenda' | 'folders' | 'settings'

const TABS: Array<{ id: Tab; label: string; icon: ReactNode }> = [
  { id: 'home', label: 'Música', icon: <Music width={15} height={15} /> },
  { id: 'agenda', label: 'Agenda', icon: <Calendar width={15} height={15} /> },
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
  /** Hay un campo de texto activo: mientras escribes, la isla nunca se cierra. */
  const [typing, setTyping] = useState(false)
  const [tab, setTab] = useState<Tab>('home')
  const [panel, setPanel] = useState<HubPanel>('none')
  const [searchQuery, setSearchQuery] = useState('')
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
  const battery = useBattery()
  const weather = useWeather(settings?.weatherCity ?? '')
  // La pestaña Letra solo aparece cuando la canción tiene letra (o se está buscando).
  const hasLyrics =
    !!lyr.lyrics && !lyr.lyrics.instrumental && ((lyr.lyrics.synced?.length ?? 0) > 0 || !!lyr.lyrics.plain)
  const showLyrics = hasLyrics || lyr.loading
  // Cola de notificaciones: se muestran de una en una y luego vuelve la música.
  const [notifs, setNotifs] = useState<IslandNotification[]>([])
  const notif = notifs[0]
  const dismiss = useCallback(() => setNotifs((q) => q.slice(1)), [])

  // Aviso breve en la pastilla: volumen o batería. Se muestra unos segundos y desaparece.
  const [hud, setHud] = useState<{ kind: 'volume' | 'battery'; level: number; charging?: boolean; muted?: boolean } | null>(null)
  const hudTimer = useRef<number | undefined>(undefined)
  const showHud = useCallback((h: NonNullable<typeof hud>) => {
    setHud(h)
    window.clearTimeout(hudTimer.current)
    hudTimer.current = window.setTimeout(() => setHud(null), 2400)
  }, [])

  const setupMode = !!settings?.firstRun
  // Permanece abierta solo mientras el cursor está encima (hover), se arrastra, o está fijada/config.
  // Al salir el cursor de la ventana se colapsa, aunque haya un clic o se esté escribiendo.
  const keepOpen = pinned || setupMode || dragging

  useEffect(() => {
    const api = window.island
    api.settings.get().then(setSettings)
    api.media.get().then(setNp)
    api.island.placement().then(setPlace)
    const offs = [
      api.media.onUpdate(setNp),
      api.island.onHover(setHover),
      api.island.onBlur(() => {
        const el = document.activeElement as HTMLElement | null
        const isTyping = !!el && el.matches('input, textarea, select')
        api.island.diag('island:blur-received', { isTyping })
        if (isTyping) return // escribiendo: solo se cierra con Esc o el botón
        setEngaged(false)
        setTyping(false)
      }),
      api.island.onPlacement(setPlace),
      api.settings.onChange(setSettings),
      api.notifications.onNotify((n) => setNotifs((q) => (q.some((x) => x.id === n.id) ? q : [...q, n].slice(-10)))),
      api.island.onVolume((v) => showHud({ kind: 'volume', level: v.level, muted: v.muted })),
      api.island.onOpen((view) => {
        if (view === 'setup') api.settings.get().then(setSettings)
        if (view === 'setup') setTab('settings')
        else if (view === 'agenda' || view === 'folders' || view === 'settings') setTab(view)
        else {
          setTab('home')
          if (view === 'lyrics' || view === 'search') setPanel(view)
        }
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

  // Nunca deben sonar dos a la vez: si YouTube Music está reproduciendo, se detiene
  // el reproductor interno (archivos locales / vistas previas) para que no se mezclen.
  useEffect(() => {
    if (np.app === 'YouTube Music' && np.playing && player.state.track) player.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [np.app, np.playing, player.state.track])

  // Aplica el volumen guardado al reproductor interno (al cargar y al cambiarlo).
  useEffect(() => {
    if (settings) player.setVolume(settings.volume)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.volume])

  // Si el panel de Letra está abierto y la canción no tiene letra, se cierra.
  useEffect(() => {
    if (panel === 'lyrics' && !showLyrics) setPanel('none')
    if (tab === 'agenda' && !settings?.calendarUrl) setTab('home')
  }, [tab, panel, showLyrics, settings?.calendarUrl])

  // Batería: aviso breve al conectar/desconectar el cargador y cuando queda poca.
  const prevCharging = useRef<boolean | null>(null)
  const lowWarned = useRef(false)
  useEffect(() => {
    if (!battery) return
    if (prevCharging.current !== null && battery.charging !== prevCharging.current) {
      showHud({ kind: 'battery', level: battery.level, charging: battery.charging })
    }
    prevCharging.current = battery.charging
    if (!battery.charging && battery.level <= 0.15 && !lowWarned.current) {
      showHud({ kind: 'battery', level: battery.level, charging: false })
      lowWarned.current = true
    }
    if (battery.level > 0.25) lowWarned.current = false
  }, [battery, showHud])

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

  useEffect(() => {
    window.island.island.diag('state', { expanded, hover, engaged, typing, pinned, dragging, setupMode })
  }, [expanded, hover, engaged, typing, pinned, dragging, setupMode])

  // Cada notificación se ve unos segundos (se pausa con el cursor encima).
  useEffect(() => {
    if (!notif || hover) return
    const t = window.setTimeout(dismiss, 6000)
    return () => window.clearTimeout(t)
  }, [notif, hover, dismiss])

  // Informa al proceso principal qué zona de la ventana es la isla (para el cursor y los clics).
  // Importante: la isla aparece después de cargar los ajustes, así que esto depende de ellos.
  const ready = !!settings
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
    // Respaldo: durante las animaciones de abrir/cerrar se vuelve a informar.
    const t = window.setInterval(report, 250)
    return () => {
      ro.disconnect()
      window.clearInterval(t)
    }
  }, [ready])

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
        setTyping(false)
        ;(document.activeElement as HTMLElement | null)?.blur?.()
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

  /** Cerrar la isla a propósito (botón ✕ o Esc). */
  const closeIsland = () => {
    window.island.island.diag('close:button')
    setPinned(false)
    setEngaged(false)
    setTyping(false)
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    setExpanded(false)
  }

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
        className={cx('island', big ? 'open' : 'closed', big && !setupMode && `size-${settings.islandSize}`, big && !setupMode && tab === 'home' && panel !== 'none' && 'tall', cur && !big && !notif && 'has-media', notif && !big && 'notifying', setupMode && 'setup-mode')}
        onMouseDownCapture={() => {
          setEngaged(true)
          window.island.island.focus()
        }}
        onFocus={(e) => {
          setEngaged(true)
          if ((e.target as HTMLElement).matches('input, textarea, select')) setTyping(true)
        }}
        onBlur={(e) => {
          if ((e.target as HTMLElement).matches('input, textarea, select')) setTyping(false)
        }}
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
            {hud ? (
              <div className="pill-hud">
                <span className="hud-ico">{hud.kind === 'volume' ? (hud.muted ? '🔇' : '🔊') : hud.charging ? '⚡' : '🔋'}</span>
                <div className="hud-bar">
                  <div className={cx('hud-fill', hud.kind === 'battery' && hud.level <= 0.15 && !hud.charging && 'low')} style={{ width: `${Math.round(hud.level * 100)}%` }} />
                </div>
                <span className="hud-val">{Math.round(hud.level * 100)}%</span>
              </div>
            ) : cur ? (
              <>
                {/* Arriba (junto a la cámara): solo iconos animados. */}
                <div className="pill-top">
                  <div className="pill-art" style={cur.artwork ? { backgroundImage: `url("${cur.artwork}")` } : undefined}>
                    {!cur.artwork && <Music width={12} height={12} />}
                  </div>
                  <span className="pill-spacer" />
                  <Visualizer playing={cur.playing} className="pill-viz" />
                </div>
                {/* Debajo del notch: la canción y por dónde suena. */}
                <div className="pill-bottom">
                  <Marquee className="pill-text" text={pillText} />
                  {cur.app && <span className="pill-app">{cur.app}</span>}
                </div>
              </>
            ) : (
              <>
                {weather ? (
                  <span className="pill-weather" title={`${weather.label} · ${weather.place}`}>
                    <span>{weather.icon}</span>
                    <span>{weather.temp}°</span>
                  </span>
                ) : (
                  <Island width={14} height={14} className="pill-logo" />
                )}
                <span className="pill-spacer" />
                <span className="pill-time">{time}</span>
                {battery && (
                  <span className={cx('pill-batt', battery.level <= 0.15 && !battery.charging && 'low')} title={battery.charging ? 'Cargando' : 'Batería'}>
                    {battery.charging && <span className="batt-bolt">⚡</span>}
                    {Math.round(battery.level * 100)}%
                  </span>
                )}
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
                  const visibleTabs = TABS.filter((t) => t.id !== 'agenda' || !!settings.calendarUrl)
                  const tabBtn = (t: (typeof TABS)[number]) => (
                    <button key={t.id} className={cx('tab', tab === t.id && 'on')} onClick={() => setTab(t.id)} title={t.label}>
                      {t.icon}
                      <span>{t.label}</span>
                    </button>
                  )
                  const pinBtn = (
                    <>
                      <button className="icon-btn sm donate-btn" title="Donar (PayPal)" onClick={openDonate}>
                        <Heart width={14} height={14} />
                      </button>
                      <button
                        className={cx('icon-btn sm', pinned && 'on')}
                        title={pinned ? 'Desfijar' : 'Mantener abierta'}
                        onClick={() => setPinned(!pinned)}
                      >
                        <Pin width={14} height={14} />
                      </button>
                      <button className="icon-btn sm close-btn" title="Cerrar la isla (Esc)" onClick={closeIsland}>
                        <Close width={13} height={13} />
                      </button>
                    </>
                  )
                  // Mac con notch: las pestañas se reparten a ambos lados de la cámara.
                  if (place.notch && place.centered) {
                    return (
                      <header className="tabs split" onMouseDown={beginDrag} title="Arrastra un espacio vacío para mover la isla">
                        <div className="tabs-side">{visibleTabs.slice(0, 3).map(tabBtn)}</div>
                        <span className="notch-gap" />
                        <div className="tabs-side right">
                          {visibleTabs.slice(3).map(tabBtn)}
                          {pinBtn}
                        </div>
                      </header>
                    )
                  }
                  return (
                    <header className="tabs" onMouseDown={beginDrag} title="Arrastra un espacio vacío para mover la isla">
                      {visibleTabs.map(tabBtn)}
                      <span className="pill-spacer" />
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
                  {tab === 'home' && <HubView
                      cur={cur}
                      player={player}
                      lyr={lyr}
                      service={settings.musicService}
                      volume={settings.volume}
                      onVolume={(v) => update({ volume: v })}
                      hasLyrics={showLyrics}
                      panel={panel}
                      setPanel={setPanel}
                      query={searchQuery}
                      setQuery={setSearchQuery}
                    />}
                  {tab === 'agenda' && <AgendaView onConfigure={() => setTab('settings')} />}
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
