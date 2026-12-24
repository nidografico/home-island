import { useEffect, useRef, useState } from 'react'

// ---------------- Batería ----------------
export interface Battery {
  level: number // 0..1
  charging: boolean
}

/** Estado de la batería del equipo (Mac y Windows), vía la API del navegador de Chromium. */
export function useBattery(): Battery | null {
  const [bat, setBat] = useState<Battery | null>(null)
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<any> }
    if (!nav.getBattery) return
    let batt: any
    const update = () => batt && setBat({ level: batt.level, charging: batt.charging })
    nav.getBattery().then((b) => {
      batt = b
      update()
      b.addEventListener('levelchange', update)
      b.addEventListener('chargingchange', update)
    })
    return () => {
      if (!batt) return
      batt.removeEventListener('levelchange', update)
      batt.removeEventListener('chargingchange', update)
    }
  }, [])
  return bat
}

// ---------------- Clima ----------------
export interface Weather {
  temp: number
  code: number
  icon: string
  label: string
  place: string
}

// Íconos y texto para los códigos de tiempo de Open-Meteo (WMO).
function describe(code: number): { icon: string; label: string } {
  if (code === 0) return { icon: '☀️', label: 'Despejado' }
  if (code <= 2) return { icon: '🌤️', label: 'Poco nuboso' }
  if (code === 3) return { icon: '☁️', label: 'Nublado' }
  if (code <= 48) return { icon: '🌫️', label: 'Niebla' }
  if (code <= 57) return { icon: '🌦️', label: 'Llovizna' }
  if (code <= 67) return { icon: '🌧️', label: 'Lluvia' }
  if (code <= 77) return { icon: '🌨️', label: 'Nieve' }
  if (code <= 82) return { icon: '🌧️', label: 'Chubascos' }
  if (code <= 86) return { icon: '🌨️', label: 'Chubascos de nieve' }
  if (code <= 99) return { icon: '⛈️', label: 'Tormenta' }
  return { icon: '🌡️', label: '' }
}

/**
 * Clima por ciudad (sin cuenta ni clave): geocodificación + pronóstico de Open-Meteo.
 * Si no hay ciudad configurada, no muestra nada. Se actualiza cada 30 minutos.
 */
export function useWeather(city: string): Weather | null {
  const [w, setW] = useState<Weather | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    setW(null)
    const q = city.trim()
    if (!q) return
    let cancelled = false
    const load = async () => {
      try {
        const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=es&format=json`)).json()
        const place = g?.results?.[0]
        if (!place) return
        const f = await (
          await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code`)
        ).json()
        const cur = f?.current
        if (cancelled || !cur) return
        const d = describe(cur.weather_code)
        setW({ temp: Math.round(cur.temperature_2m), code: cur.weather_code, icon: d.icon, label: d.label, place: place.name })
      } catch {
        /* sin conexión: se intenta de nuevo en el próximo ciclo */
      }
    }
    load()
    timer.current = window.setInterval(load, 30 * 60 * 1000)
    return () => {
      cancelled = true
      window.clearInterval(timer.current)
    }
  }, [city])
  return w
}
