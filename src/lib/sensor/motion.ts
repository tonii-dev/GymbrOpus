import type { Sample } from './engine'
import { simulateSet } from './simulator'

type DMEPerm = { requestPermission?: () => Promise<'granted' | 'denied'> }

export function motionSupported() {
  return typeof window !== 'undefined' && 'DeviceMotionEvent' in window
}

/** Must be called from a tap (iOS asks the user). */
export async function requestMotionPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!motionSupported()) return 'unsupported'
  const D = (window as unknown as { DeviceMotionEvent: DMEPerm }).DeviceMotionEvent
  if (typeof D.requestPermission === 'function') {
    try {
      return await D.requestPermission()
    } catch {
      return 'denied'
    }
  }
  return 'granted'
}

export interface Source { stop: () => void }

/** live phone sensor. Resolves `onNoData` if nothing arrives within 1.5 s (desktop browser). */
export function startPhoneSource(onSample: (s: Sample) => void, onNoData: () => void): Source {
  let got = false
  const handler = (e: DeviceMotionEvent) => {
    const a = e.acceleration
    const g = e.accelerationIncludingGravity
    const hasA = a && a.x !== null && a.y !== null && a.z !== null
    const hasG = g && g.x !== null && g.y !== null && g.z !== null
    if (!hasA && !hasG) return
    got = true
    onSample({
      t: e.timeStamp / 1000,
      acc: hasA ? { x: a!.x!, y: a!.y!, z: a!.z! } : null,
      accG: hasG ? { x: g!.x!, y: g!.y!, z: g!.z! } : null,
    })
  }
  window.addEventListener('devicemotion', handler)
  const timer = window.setTimeout(() => { if (!got) onNoData() }, 1500)
  return {
    stop: () => {
      window.removeEventListener('devicemotion', handler)
      window.clearTimeout(timer)
    },
  }
}

/** demo source: plays a realistic simulated set in real time */
export function startDemoSource(onSample: (s: Sample) => void, opts: { eccTarget: number; reps?: number }): Source {
  const gen = simulateSet({ seed: Math.floor(Math.random() * 9999), eccTarget: opts.eccTarget, reps: opts.reps ?? 9, noise: 0.04 })
  const t0 = performance.now()
  let next = gen.next()
  let stopped = false
  const tick = () => {
    if (stopped) return
    const now = (performance.now() - t0) / 1000
    while (!next.done && next.value.t <= now) {
      onSample(next.value)
      next = gen.next()
    }
    if (!next.done) raf = requestAnimationFrame(tick)
  }
  let raf = requestAnimationFrame(tick)
  return { stop: () => { stopped = true; cancelAnimationFrame(raf) } }
}

/** keep the screen on during a set */
export async function keepAwake(): Promise<() => void> {
  try {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    if (nav.wakeLock) {
      const lock = await nav.wakeLock.request('screen')
      return () => { lock.release().catch(() => {}) }
    }
  } catch { /* not allowed */ }
  return () => {}
}
