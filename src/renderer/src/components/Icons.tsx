import type { SVGProps } from 'react'

const I = (d: string) => (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden {...p}>
    <path d={d} />
  </svg>
)

export const Play = I('M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z')
export const Pause = I('M7 5h3.5v14H7zM13.5 5H17v14h-3.5z')
export const Next = I('M5 5.8v12.4a.8.8 0 0 0 1.24.66L15 13v5h2.5V6H15v5L6.24 5.14A.8.8 0 0 0 5 5.8z')
export const Prev = I('M19 5.8v12.4a.8.8 0 0 1-1.24.66L9 13v5H6.5V6H9v5l8.76-5.86A.8.8 0 0 1 19 5.8z')
export const Music = I('M9 17.5A2.5 2.5 0 1 1 6.5 15c.17 0 .34.02.5.05V5.5l11-2v11a2.5 2.5 0 1 1-2-2.45V7.1L9 8.5z')
export const Search = I('M10.5 4a6.5 6.5 0 0 1 5.18 10.43l4.45 4.44-1.41 1.42-4.45-4.45A6.5 6.5 0 1 1 10.5 4zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z')
export const Folder = I('M3 6.5A1.5 1.5 0 0 1 4.5 5h4.38a1.5 1.5 0 0 1 1.06.44L11.5 7h8A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z')
export const File = I('M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm7 1.5V9h4.5z')
export const Gear = I('M12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zm-1.4-6h2.8l.5 2.6c.6.2 1.2.5 1.7.9l2.5-.9 1.4 2.4-2 1.7a7 7 0 0 1 0 1.9l2 1.7-1.4 2.4-2.5-.9c-.5.4-1.1.7-1.7.9l-.5 2.6h-2.8l-.5-2.6a6.5 6.5 0 0 1-1.7-.9l-2.5.9-1.4-2.4 2-1.7a7 7 0 0 1 0-1.9l-2-1.7 1.4-2.4 2.5.9c.5-.4 1.1-.7 1.7-.9z')
export const Close = I('M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z')
export const Pin = I('M14.5 3 21 9.5l-1.4 1.4-1.1-1.1-3.7 3.7.3 3.8-1.4 1.4-3.3-3.3L5 20.8 3.2 19l5.4-5.4-3.3-3.3 1.4-1.4 3.8.3 3.7-3.7-1.1-1.1z')
export const Up = I('M12 5l7 7-1.4 1.4L13 8.8V20h-2V8.8l-4.6 4.6L5 12z')
export const Plus = I('M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z')
export const Check = I('M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6L20.1 8.4 18.7 7z')
export const External = I('M14 4h6v6h-2V7.4l-7.3 7.3-1.4-1.4L16.6 6H14zM5 6h6v2H6v10h10v-5h2v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z')
export const Bell = I('M12 3a6 6 0 0 1 6 6v4l2 3v1H4v-1l2-3V9a6 6 0 0 1 6-6zm-2 16h4a2 2 0 0 1-4 0z')
export const Island = I('M6 9h12a3 3 0 0 1 0 6H6a3 3 0 0 1 0-6z')
export const Lyrics = I('M4 5h16v2H4zm0 4h10v2H4zm0 4h16v2H4zm0 4h8v2H4zm13.5-1.5a2.5 2.5 0 1 1 0 .01zM19 9h2v7.5h-2z')
export const Heart = I('M12 21s-7.6-4.7-10.1-9.4C.3 8.7 1.8 5.3 5.2 5.3c2 0 3.3 1.1 3.9 2.1.6-1 1.9-2.1 3.9-2.1 3.4 0 4.9 3.4 3.3 6.3C19.6 16.3 12 21 12 21z')
export const Power = I('M11 3h2v9h-2zM7.05 6.34 8.46 7.76a6 6 0 1 0 7.08 0l1.41-1.42a8 8 0 1 1-9.9 0z')
export const Volume = I('M3 9.5v5h3.5L11 19V5L6.5 9.5H3zm11-1.2a4.5 4.5 0 0 1 0 7.4v-2.1a2.5 2.5 0 0 0 0-3.2zm0-3.8a8 8 0 0 1 0 15v-2.1a6 6 0 0 0 0-10.8z')
export const Repeat = I('M7 7h9v2.5L20 6l-4-3.5V5H5v6h2V7zm10 10H8v-2.5L4 18l4 3.5V19h11v-6h-2v4z')
export const Calendar = I('M7 2v2H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2zm12 7v10H5V9zM7 11v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2z')
