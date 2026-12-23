import type { IslandApi } from '../../preload'

declare global {
  interface Window {
    island: IslandApi
  }
}

export {}

