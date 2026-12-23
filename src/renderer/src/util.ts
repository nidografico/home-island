export const fmtTime = (s?: number): string => {
  if (!s || !Number.isFinite(s) || s < 0) return '0:00'
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

export const fmtSize = (b: number): string => {
  if (b < 1024) return `${b} B`
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(0)} KB`
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`
  return `${(b / 1024 ** 3).toFixed(1)} GB`
}

export const baseName = (p: string): string => p.split(/[\\/]/).filter(Boolean).pop() || p

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ')
