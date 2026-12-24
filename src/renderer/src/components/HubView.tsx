import type { MusicService } from '../../../shared/types'
import type { Player } from '../player'
import type { LyricsState } from '../lyrics'
import { cx } from '../util'
import { MusicView, type Current } from './MusicView'
import { LyricsView } from './LyricsView'
import { SearchView } from './SearchView'
import { Lyrics as LyricsIcon, Search } from './Icons'

export type HubPanel = 'none' | 'lyrics' | 'search'

interface Props {
  cur: Current | null
  player: Player
  lyr: LyricsState
  service: MusicService
  volume: number
  onVolume: (v: number) => void
  /** Hay letra disponible para la canción actual. */
  hasLyrics: boolean
  panel: HubPanel
  setPanel: (p: HubPanel) => void
  query: string
  setQuery: (q: string) => void
}

/** Pantalla principal: música, letra y buscador juntos. Letra y Buscar son botones
 *  que abren su panel debajo del reproductor; solo uno a la vez. */
export function HubView({ cur, player, lyr, service, volume, onVolume, hasLyrics, panel, setPanel, query, setQuery }: Props) {
  const open = panel !== 'none'
  const toggle = (p: HubPanel) => setPanel(panel === p ? 'none' : p)

  return (
    <div className={cx('hub', open && 'has-panel')}>
      <MusicView
        cur={cur}
        player={player}
        volume={volume}
        onVolume={onVolume}
        compact={open}
        onSearch={(q) => { setQuery(q); setPanel('search') }}
        onShowVideo={() => setPanel('search')}
      />

      <div className="hub-bar">
        <button
          className={cx('hub-toggle', panel === 'lyrics' && 'on')}
          disabled={!hasLyrics}
          title={hasLyrics ? 'Mostrar la letra' : 'Sin letra para esta canción'}
          onClick={() => toggle('lyrics')}
        >
          <LyricsIcon width={15} height={15} /> Letra
        </button>
        <button
          className={cx('hub-toggle', panel === 'search' && 'on')}
          title="Buscar y filtrar canciones"
          onClick={() => toggle('search')}
        >
          <Search width={15} height={15} /> Buscar
        </button>
      </div>

      {panel === 'lyrics' && (
        <div className="hub-panel">
          <LyricsView cur={cur} player={player} state={lyr} />
        </div>
      )}
      {panel === 'search' && (
        <div className="hub-panel">
          <SearchView key={query} player={player} service={service} initialQuery={query} />
        </div>
      )}
    </div>
  )
}
