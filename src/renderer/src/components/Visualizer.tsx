import { cx } from '../util'

export function Visualizer({ playing, bars = 4, className }: { playing: boolean; bars?: number; className?: string }) {
  return (
    <span className={cx('viz', playing && 'viz-on', className)} aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <span key={i} style={{ animationDelay: `${i * -0.23}s` }} />
      ))}
    </span>
  )
}
