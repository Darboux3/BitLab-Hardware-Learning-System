import { useEffect, useState } from 'react'
import { defaults, type V } from './model'
export type Progress = { tasks: number; quiz: number; miss: number[]; v: V; tab: number; visited: boolean }
export const start = () =>
  defaults.map((v, i): Progress => ({ tasks: 0, quiz: 0, miss: [0, 0, 0], v, tab: 0, visited: i === 0 }))
export const done = (p: Progress) => p.tasks === 3 && p.quiz === 3
export const key = 'bitlab.course.1'
export function useSaved<T>(
  name: string,
  initial: T,
  valid?: (value: T) => boolean,
  repair?: (input: unknown, blank: T) => T,
) {
  const [loaded] = useState(() => {
    let raw: string | null = null
    try {
      raw = localStorage.getItem(name)
      if (raw !== null) {
        const parsed = JSON.parse(raw)
        if (!valid || valid(parsed)) return { value: parsed as T, rejected: null }
        if (repair) return { value: repair(parsed, initial), rejected: raw }
      }
    } catch {
      // Keep the unreadable input available for the local recovery notice until the page closes.
    }
    return { value: initial, rejected: repair ? raw : null }
  })
  const [value, save] = useState<T>(loaded.value)
  useEffect(() => {
    try {
      localStorage.setItem(name, JSON.stringify(value))
    } catch {
      queueMicrotask(() => window.dispatchEvent(new Event('unsaved')))
    }
  }, [value, name])
  return [value, save, loaded.rejected] as const
}
let audio: AudioContext | undefined
export function clickSound(strong = false) {
  try {
    audio ??= new AudioContext()
    const ctx = audio
    if (ctx.state === 'suspended') void ctx.resume()
    const wave = ctx.createOscillator(),
      amp = ctx.createGain()
    wave.type = 'sine'
    const t = ctx.currentTime
    wave.frequency.setValueAtTime(strong ? 1100 : 720, t)
    wave.frequency.exponentialRampToValueAtTime(strong ? 1580 : 230, t + 0.055)
    amp.gain.setValueAtTime(0.05, t)
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.085)
    wave.connect(amp).connect(ctx.destination)
    wave.start()
    wave.stop(t + 0.09)
  } catch {
    /* A muted system or unavailable audio must never prevent learning. */
  }
}
