import { useLayoutEffect, useRef, useState } from 'react'
import { cx } from '../util'

/** Texto de una línea que se desplaza si no cabe. */
export function Marquee({ text, className }: { text: string; className?: string }) {
  const box = useRef<HTMLSpanElement>(null)
  const inner = useRef<HTMLSpanElement>(null)
  const [shift, setShift] = useState(0)

  useLayoutEffect(() => {
    const b = box.current
    const i = inner.current
    if (!b || !i) return
    const measure = () => setShift(Math.max(0, i.scrollWidth - b.clientWidth))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(b)
    return () => ro.disconnect()
  }, [text])

  const seconds = Math.max(6, shift / 18)
  return (
    <span ref={box} className={cx('marquee', className)} title={text}>
      <span
        key={text}
        ref={inner}
        className={cx('marquee-in', shift > 0 && 'run')}
        style={shift > 0 ? ({ '--shift': `-${shift}px`, animationDuration: `${seconds}s` } as React.CSSProperties) : undefined}
      >
        {text}
      </span>
    </span>
  )
}
