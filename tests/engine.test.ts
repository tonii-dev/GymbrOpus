import { describe, it, expect } from 'vitest'
import { RepEngine, type RepData } from '../src/lib/sensor/engine'
import { simulateSet, planSet } from '../src/lib/sensor/simulator'

function run(opts: Parameters<typeof simulateSet>[0]) {
  const e = new RepEngine()
  let ended: RepData[] | null = null
  e.on((ev) => { if (ev.type === 'setEnd') ended = ev.reps })
  for (const s of simulateSet(opts)) e.push(s)
  return { e, ended: ended as RepData[] | null }
}

describe('RepEngine on simulated sets', () => {
  for (const cfg of [
    { seed: 7 },
    { seed: 3, flipSign: true },
    { seed: 11, noise: 0.07, bias: 0.06, tiltDeg: 25 },
    { seed: 5, rate: 100 },
  ]) {
    it(`counts reps & phases ${JSON.stringify(cfg)}`, () => {
      const plan = planSet(cfg)
      const { e, ended } = run(cfg)
      expect(ended).not.toBeNull()
      const full = e.reps.filter((r) => !r.partial)
      const partial = e.reps.filter((r) => r.partial)
      expect(full.length).toBe(plan.length - 1)
      expect(partial.length).toBe(1)
      full.forEach((r, i) => {
        expect(Math.abs(r.con - plan[i].con)).toBeLessThan(0.2)
        expect(r.ecc).not.toBeNull()
        expect(Math.abs((r.ecc ?? 0) - plan[i].ecc)).toBeLessThan(0.35)
        expect(Math.abs(r.rom - plan[i].rom) / plan[i].rom).toBeLessThan(0.15)
      })
      // fatigue → last full rep slower than first
      expect(full[full.length - 1].mcv).toBeLessThan(full[0].mcv * 0.75)
    })
  }
})

describe('no pause at the bottom (stretch → explode)', () => {
  it('still counts every rep', () => {
    const cfg = { seed: 1, touchAndGo: 'bottom' as const }
    const plan = planSet(cfg)
    const { e } = run(cfg)
    expect(e.reps.filter((r) => !r.partial).length).toBe(plan.length - 1)
  })
})
