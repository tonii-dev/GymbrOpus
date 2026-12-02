import type { Exercise, Muscle } from './program'
import { MUSCLES } from './program'
import type { Session, SetLog, Settings } from './store'

export const DAY = 86400000

/** load actually moved, kg */
export function effectiveLoad(ex: Exercise, set: SetLog, s: Settings) {
  return ex.mode === 'body' ? s.bodyweight * (ex.bwFactor ?? 1) + set.weight : set.weight
}

/** estimated 1RM (Epley), sets are to failure so reps = reps to failure */
export function e1rm(load: number, reps: number) {
  if (reps <= 0) return 0
  if (reps === 1) return load
  return load * (1 + Math.min(reps, 15) / 30)
}

export function fmtKg(n: number) {
  return (Math.round(n * 10) / 10).toLocaleString('it-IT', { maximumFractionDigits: 1 })
}

export function sortedSessions(sessions: Session[]) {
  return [...sessions].filter((s) => s.logs.length).sort((a, b) => a.start - b.start)
}

export function setsFor(session: Session, exId: string) {
  return session.logs.find((l) => l.exId === exId)?.sets ?? []
}

/** history of one exercise: one point per session (best e1RM of that day) */
export function exerciseHistory(sessions: Session[], ex: Exercise, st: Settings) {
  return sortedSessions(sessions)
    .map((s) => {
      const sets = setsFor(s, ex.id)
      if (!sets.length) return null
      const best = Math.max(...sets.map((x) => e1rm(effectiveLoad(ex, x, st), x.reps)))
      const first = sets[0]
      const tonnage = sets.reduce((a, x) => a + effectiveLoad(ex, x, st) * x.reps, 0)
      return { t: s.start, sessionId: s.id, e1rm: best, first, sets, tonnage }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
}

export type SuggestionKind = 'calibra' | 'aumenta' | 'stessa' | 'riduci' | 'reps'
export interface Suggestion {
  kind: SuggestionKind
  weight: number | null
  target: number | null // reps to beat on set 1
  text: string
  stall: boolean
  last?: SetLog[]
}

/** double progression, every set to failure */
export function suggest(ex: Exercise, sessions: Session[], st: Settings, excludeSessionId?: string): Suggestion {
  const hist = exerciseHistory(
    sessions.filter((s) => s.id !== excludeSessionId),
    ex,
    st,
  )
  if (!hist.length) {
    return {
      kind: 'calibra',
      weight: null,
      target: null,
      stall: false,
      text: `Prima volta: scegli un carico con cui arrivi a cedimento tra ${ex.repMin} e ${ex.repMax} rep. Da qui in poi i carichi li propongo io.`,
    }
  }
  const last = hist[hist.length - 1]
  const w = last.first.weight
  const r = last.first.reps
  const recent = hist.slice(-4).map((h) => h.e1rm)
  const stall = recent.length >= 4 && Math.max(...recent.slice(1)) <= recent[0] * 1.005

  if (ex.mode === 'body') {
    if (r >= ex.repMax) {
      return { kind: 'aumenta', weight: w + ex.step, target: ex.repMin + 2, stall, last: last.sets, text: `Hai chiuso ${r} rep a corpo libero: aggiungi ${fmtKg(ex.step)} kg di zavorra.` }
    }
    return { kind: 'reps', weight: w, target: r + 1, stall, last: last.sets, text: `Batti ${r} rep${w ? ` con ${fmtKg(w)} kg di zavorra` : ''}: punta a ${r + 1}.` }
  }
  if (r >= ex.repMax) {
    return { kind: 'aumenta', weight: w + ex.step, target: Math.max(ex.repMin, r - 3), stall, last: last.sets, text: `${r} rep a ${fmtKg(w)} kg: sei sopra il range, sali a ${fmtKg(w + ex.step)} kg.` }
  }
  if (r < ex.repMin) {
    const nw = Math.max(0, w - ex.step)
    return { kind: 'riduci', weight: nw, target: ex.repMin, stall, last: last.sets, text: `Solo ${r} rep a ${fmtKg(w)} kg: scendi a ${fmtKg(nw)} kg e rientra nel range ${ex.repMin}–${ex.repMax}.` }
  }
  return { kind: 'stessa', weight: w, target: r + 1, stall, last: last.sets, text: `Stesso carico, ${fmtKg(w)} kg: l'ultima volta ${r} rep, oggi punta a ${r + 1}.` }
}

/** Monday 00:00 of the week containing t */
export function weekStart(t: number) {
  const d = new Date(t)
  const day = (d.getDay() + 6) % 7
  d.setHours(0, 0, 0, 0)
  return d.getTime() - day * DAY
}

/** fractional hard sets per muscle in [from, to) */
export function muscleSets(sessions: Session[], exercises: Exercise[], from: number, to: number) {
  const out = Object.fromEntries(MUSCLES.map((m) => [m.id, 0])) as Record<Muscle, number>
  for (const s of sessions) {
    if (s.start < from || s.start >= to) continue
    for (const l of s.logs) {
      const ex = exercises.find((e) => e.id === l.exId)
      if (!ex) continue
      for (const m of Object.keys(ex.muscles) as Muscle[]) out[m] += (ex.muscles[m] ?? 0) * l.sets.length
    }
  }
  return out
}

/** "rep stimolanti": the last ~5 reps before failure carry the growth signal.
 *  With sensor data we count reps whose velocity has dropped ≥ 20 %. */
export function stimulatingReps(set: SetLog) {
  if (set.repData && set.repData.length >= 3) {
    const full = set.repData.filter((r) => !r.partial)
    if (full.length) {
      const best = Math.max(...full.slice(0, 2).map((r) => r.mcv))
      const slow = full.filter((r) => r.mcv <= best * 0.8).length
      return Math.min(5, Math.max(slow, Math.min(full.length, 2)))
    }
  }
  return Math.min(5, set.reps)
}

export function sessionStats(s: Session, exercises: Exercise[], st: Settings) {
  let sets = 0
  let reps = 0
  let tonnage = 0
  let stim = 0
  let eccOk = 0
  let eccTot = 0
  for (const l of s.logs) {
    const ex = exercises.find((e) => e.id === l.exId)
    if (!ex) continue
    for (const x of l.sets) {
      sets++
      reps += x.reps
      tonnage += effectiveLoad(ex, x, st) * x.reps
      stim += stimulatingReps(x)
      for (const r of x.repData ?? []) {
        if (r.partial || r.ecc === null) continue
        eccTot++
        if (r.ecc >= st.eccTarget - 0.4) eccOk++
      }
    }
  }
  const dur = ((s.end ?? Date.now()) - s.start) / 60000
  return { sets, reps, tonnage, stim, tempo: eccTot ? eccOk / eccTot : null, dur }
}

/** session performance vs the previous time each exercise was trained (mean % change of best e1RM) */
export function performanceTrend(sessions: Session[], exercises: Exercise[], st: Settings) {
  const list = sortedSessions(sessions).filter((s) => s.end)
  return list.map((s, i) => {
    const deltas: number[] = []
    for (const l of s.logs) {
      const ex = exercises.find((e) => e.id === l.exId)
      if (!ex || !l.sets.length) continue
      const best = Math.max(...l.sets.map((x) => e1rm(effectiveLoad(ex, x, st), x.reps)))
      for (let j = i - 1; j >= 0; j--) {
        const prev = setsFor(list[j], ex.id)
        if (prev.length) {
          const pb = Math.max(...prev.map((x) => e1rm(effectiveLoad(ex, x, st), x.reps)))
          if (pb > 0) deltas.push(best / pb - 1)
          break
        }
      }
    }
    return { t: s.start, id: s.id, delta: deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : null }
  })
}

/** a short coach note for the home screen */
export function coachNote(sessions: Session[], exercises: Exercise[], st: Settings) {
  const trend = performanceTrend(sessions, exercises, st).filter((x) => x.delta !== null)
  if (trend.length < 2) return null
  const [a, b] = trend.slice(-2).map((x) => x.delta as number)
  if (a < -0.02 && b < -0.02) {
    return {
      tone: 'warn' as const,
      text: 'Due sedute di fila in calo. Con tutto a cedimento tre volte a settimana il recupero è il limite: la prossima volta fai una sola serie per esercizio, poi riparti.',
    }
  }
  if (b > 0.01) return { tone: 'good' as const, text: `Ultima seduta: +${(b * 100).toFixed(1)}% di forza stimata rispetto alla volta prima.` }
  return { tone: 'neutral' as const, text: 'Forza stabile. Se un esercizio è fermo da quattro sedute te lo segnalo nella lista.' }
}

/** PR check for a just-logged set */
export function isPR(ex: Exercise, set: SetLog, sessions: Session[], st: Settings, currentSessionId: string) {
  const val = e1rm(effectiveLoad(ex, set, st), set.reps)
  let best = 0
  for (const s of sessions) {
    for (const x of setsFor(s, ex.id)) {
      if (s.id === currentSessionId && x.id === set.id) continue
      best = Math.max(best, e1rm(effectiveLoad(ex, x, st), x.reps))
    }
  }
  return best > 0 && val > best * 1.001
}
