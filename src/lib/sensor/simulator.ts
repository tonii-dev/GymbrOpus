import type { Sample, Vec3 } from './engine'

/** Synthetic weight-stack set: realistic fatigue, controlled eccentrics,
 *  a failed partial rep at the end, MEMS noise + bias + a tilted phone. */
export interface SimRepPlan { con: number; hold: number; ecc: number; pause: number; rom: number }

export interface SimOptions {
  reps?: number
  rate?: number
  noise?: number
  bias?: number
  tiltDeg?: number
  flipSign?: boolean
  seed?: number
  eccTarget?: number
  withFail?: boolean
  touchAndGo?: boolean | 'bottom'
}

function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5
    return ((s >>> 0) % 100000) / 100000
  }
}

export function planSet(o: SimOptions = {}): SimRepPlan[] {
  const r = rng(o.seed ?? 7)
  const n = o.reps ?? 9
  const ecc = o.eccTarget ?? 3
  const plan: SimRepPlan[] = []
  for (let i = 0; i < n; i++) {
    const f = i / Math.max(1, n - 1)
    plan.push({
      con: 0.62 + 0.9 * f ** 2.2 + (r() - 0.5) * 0.08,
      hold: o.touchAndGo === true ? 0.05 : 0.9 + (r() - 0.5) * 0.3,
      ecc: ecc + (r() - 0.5) * 0.5 - (i === 3 ? 1.1 : 0), // one rushed eccentric
      pause: o.touchAndGo ? 0.02 : 0.35 + r() * 0.3,
      rom: 0.42 + (r() - 0.5) * 0.03,
    })
  }
  if (o.withFail !== false) plan.push({ con: 1.4, hold: 0.4, ecc: 1.2, pause: 0.4, rom: 0.14 })
  return plan
}

/** world-frame vertical acceleration timeline (up positive) */
export function verticalProfile(plan: SimRepPlan[], rate: number, lead = 1.6, tail = 7) {
  const dt = 1 / rate
  const out: number[] = []
  const still = (sec: number) => { for (let i = 0; i < Math.round(sec * rate); i++) out.push(0) }
  // velocity bump v(t) = (S/D)(1-cos(2πt/D)) → a(t) = (S/D)(2π/D) sin(2πt/D)
  const move = (S: number, D: number) => {
    const N = Math.round(D * rate)
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) * dt
      out.push((S / D) * ((2 * Math.PI) / D) * Math.sin((2 * Math.PI * t) / D))
    }
  }
  still(lead)
  for (const r of plan) {
    still(r.pause)
    move(r.rom, r.con)
    still(r.hold)
    move(-r.rom, r.ecc)
  }
  still(tail)
  return out
}

export function* simulateSet(o: SimOptions = {}): Generator<Sample> {
  const rate = o.rate ?? 60
  const r = rng((o.seed ?? 7) + 99)
  const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) / Math.sqrt(0.5) }
  const tilt = ((o.tiltDeg ?? 12) * Math.PI) / 180
  // device "up" axis in device frame (phone tilted around x then y)
  const upDev: Vec3 = { x: Math.sin(tilt) * 0.6, y: Math.sin(tilt) * 0.8, z: Math.cos(tilt) }
  const noise = o.noise ?? 0.04
  const b = o.bias ?? 0.03
  const biasV: Vec3 = { x: b, y: -b * 0.7, z: b * 0.5 }
  const sign = o.flipSign ? -1 : 1
  const prof = verticalProfile(planSet(o), rate)
  for (let i = 0; i < prof.length; i++) {
    const a = prof[i]
    const n = () => gauss() * noise
    const acc = { x: upDev.x * a + biasV.x + n(), y: upDev.y * a + biasV.y + n(), z: upDev.z * a + biasV.z + n() }
    const g = 9.81
    const accG = { x: acc.x + upDev.x * g, y: acc.y + upDev.y * g, z: acc.z + upDev.z * g }
    yield {
      t: i / rate,
      acc: { x: sign * acc.x, y: sign * acc.y, z: sign * acc.z },
      accG: { x: sign * accG.x, y: sign * accG.y, z: sign * accG.z },
    }
  }
}
