/**
 * RepEngine — turns raw DeviceMotion samples from a phone resting on a
 * weight stack into reps, phases, velocity and range of motion.
 *
 * Pipeline per sample:
 *  1. calibration: average accelerationIncludingGravity while still → "up" axis
 *  2. project linear acceleration onto that axis, remove running bias, low-pass
 *  3. integrate to velocity / position; zero-velocity update (ZUPT) whenever the
 *     stack is still, then retro-correct drift linearly over the last segment
 *  4. phase state machine on velocity: bottom → up → top → down → bottom …
 */

export type Vec3 = { x: number; y: number; z: number }
export type Sample = { t: number; acc: Vec3 | null; accG: Vec3 | null }
export type Phase = 'calib' | 'bottom' | 'up' | 'top' | 'down'

export interface RepData {
  n: number // 1-based index among full reps (partials get the next n but don't count)
  partial: boolean
  conStart: number
  conEnd: number
  con: number // concentric seconds
  topHold: number | null
  ecc: number | null // eccentric seconds
  bottomPause: number | null // pause before this rep started
  rom: number // metres, concentric displacement
  mcv: number // mean concentric velocity m/s
  peak: number // peak concentric velocity m/s
  eccRom: number | null
}

export type EngineEvent =
  | { type: 'calibrated' }
  | { type: 'calibUnstable' }
  | { type: 'phase'; phase: Phase; t: number }
  | { type: 'rep'; rep: RepData }
  | { type: 'eccentric'; rep: RepData }
  | { type: 'refine'; reps: RepData[] }
  | { type: 'setEnd'; reps: RepData[] }

export interface EngineOptions {
  calibSec: number
  stillStd: number // m/s² std (filtered) below which the stack counts as still — adapted at calibration
  stillMax: number // m/s² max |a| (filtered) allowed while still — adapted at calibration
  zuptVmax: number // only zero velocity when |v| is already this small (or quiet for long)
  zuptLongQuiet: number // seconds of quiet that force a ZUPT whatever v is
  stillWindow: number // seconds
  vOn: number // m/s to start a movement phase
  minRom: number // m, smaller concentric moves are ignored
  partialRatio: number // ROM below this fraction of reference ROM → partial
  ignoreRatio: number // ROM below this fraction is noise, not even a partial
  autoEndSec: number // still at bottom this long after ≥1 rep → set ends
  lowpassHz: number
}

export const DEFAULT_ENGINE_OPTIONS: EngineOptions = {
  calibSec: 0.8,
  stillStd: 0.04,
  stillMax: 0.12,
  zuptVmax: 0.15,
  zuptLongQuiet: 1.2,
  stillWindow: 0.2,
  vOn: 0.06,
  minRom: 0.05,
  partialRatio: 0.6,
  ignoreRatio: 0.22,
  autoEndSec: 5,
  lowpassHz: 7,
}

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z
const len = (a: Vec3) => Math.sqrt(dot(a, a))

interface BufSample { t: number; dt: number; a: number; v: number }
interface PhaseRec { kind: 'up' | 'down'; start: number; end: number; rep: RepData }

export class RepEngine {
  opt: EngineOptions
  private listeners: ((e: EngineEvent) => void)[] = []

  phase: Phase = 'calib'
  reps: RepData[] = []
  /** live values for UI */
  a = 0
  v = 0
  p = 0
  t = 0
  noise = 0

  private lastT: number | null = null
  private calib: Vec3[] = []
  private calibStart = 0
  private up: Vec3 = { x: 0, y: 0, z: 1 }
  private gMag = 9.81
  private bias = 0
  private aFilt = 0
  private win: number[] = []
  private quietSince: number | null = null
  private stillA0: { t: number; a0: number; biasAt?: number }[] = []
  private calibAccV: Vec3[] = []
  private still = false
  private stillSince = 0
  private buf: BufSample[] = []
  private hist: { t: number; dt: number; a: number }[] = []
  private open: PhaseRec[] = [] // phases since last ZUPT, for drift refinement

  // movement bookkeeping
  private phaseStart = 0
  private phaseStartP = 0
  private peakV = 0
  private endCandidate: number | null = null
  private endCandidateP = 0
  private endCandidateV = 0
  private lastConEnd = 0
  private lastEccEnd: number | null = null
  private current: RepData | null = null // rep waiting for its eccentric
  private ended = false
  private lastBoundary = -1

  constructor(opt: Partial<EngineOptions> = {}) {
    this.opt = { ...DEFAULT_ENGINE_OPTIONS, ...opt }
  }

  on(fn: (e: EngineEvent) => void) {
    this.listeners.push(fn)
    return () => { this.listeners = this.listeners.filter((l) => l !== fn) }
  }
  private emit(e: EngineEvent) { for (const l of this.listeners) l(e) }

  get fullReps() { return this.reps.filter((r) => !r.partial).length }

  private restSince = 0
  private setPhase(p: Phase, t: number) {
    if ((p === 'bottom' || p === 'top') && p !== this.phase) this.restSince = t
    this.phase = p
    this.emit({ type: 'phase', phase: p, t })
  }

  push(s: Sample) {
    if (this.lastT === null) { this.lastT = s.t; this.calibStart = s.t }
    let dt = s.t - this.lastT
    this.lastT = s.t
    if (dt <= 0 || dt > 0.2) dt = 1 / 60
    this.t = s.t

    if (this.phase === 'calib') return this.calibrate(s)

    // 2. vertical linear acceleration (up positive)
    let aRaw: number
    if (s.acc) aRaw = dot(s.acc, this.up)
    else if (s.accG) aRaw = dot(s.accG, this.up) - this.gMag
    else return
    const a0 = aRaw - this.bias
    const rc = 1 / (2 * Math.PI * this.opt.lowpassHz)
    const alpha = dt / (rc + dt)
    this.aFilt += alpha * (a0 - this.aFilt)
    const a = this.aFilt
    this.a = a

    // stillness on a short window of the filtered signal
    const n = Math.max(4, Math.round(this.opt.stillWindow / dt))
    this.win.push(a)
    if (this.win.length > n) this.win.shift()
    const mean = this.win.reduce((x, y) => x + y, 0) / this.win.length
    const std = Math.sqrt(this.win.reduce((x, y) => x + (y - mean) ** 2, 0) / this.win.length)
    const maxAbs = Math.max(...this.win.map(Math.abs))
    // a slow movement has small but *sustained* acceleration → its window mean gives it away
    // hysteresis: once still, it takes clearer motion to leave
    const h = this.still ? 1.8 : 1
    const meanThr = Math.max(0.025, 1.1 * this.noise) * h
    const quiet = this.win.length >= n && std < this.opt.stillStd * h && maxAbs < this.opt.stillMax * h && Math.abs(mean) < meanThr
    if (quiet) { if (this.quietSince === null) this.quietSince = s.t } else this.quietSince = null

    this.hist.push({ t: s.t, dt, a })
    if (this.hist.length > 240) this.hist.shift()

    // 3. integrate
    this.v += a * dt
    this.p += this.v * dt
    this.buf.push({ t: s.t, dt, a, v: this.v })

    // quiet acceleration with real speed = constant-velocity motion (slow eccentric): keep integrating
    const nowStill = quiet && (Math.abs(this.v) < this.opt.zuptVmax || s.t - (this.quietSince ?? s.t) > this.opt.zuptLongQuiet)
    const becameStill = nowStill && !this.still
    if (becameStill) { this.still = true; this.stillSince = s.t; this.stillA0 = [] }
    else if (!nowStill && this.still) { this.still = false; this.stillA0 = [] }

    // phase logic first, so a phase that ends now is refined by this ZUPT
    this.stateMachine(s.t)
    if ((this.phase === 'up' || this.phase === 'down') && s.t - this.phaseStart > 7) {
      // lost track (drift): fall back to rest
      this.v = 0
      this.endCandidate = null
      this.buf = [{ t: s.t, dt, a: 0, v: 0 }]
      this.open = []
      this.setPhase('bottom', s.t)
    }

    if (nowStill) {
      if (becameStill) this.zupt(s.t)
      this.v = 0
      // bias tracking with a 0.6 s lag, so the gentle start of the next movement
      // (which can look "still") never leaks into the bias estimate
      this.stillA0.push({ t: s.t, a0, biasAt: this.bias })
      while (this.stillA0.length && s.t - this.stillA0[0].t > 0.6) {
        const old = this.stillA0.shift()!
        if (old.t - this.stillSince > 0.3) this.bias += 0.01 * (old.a0 + (this.bias - old.biasAt!))
      }
      this.buf = [{ t: s.t, dt, a: 0, v: 0 }]
    }

    // auto end
    if (!this.ended && this.fullReps > 0 && this.phase === 'bottom' && s.t - this.restSince > this.opt.autoEndSec) {
      this.ended = true
      this.emit({ type: 'setEnd', reps: this.reps })
    }
  }

  /** stop externally (button) */
  finish() {
    if (this.ended) return
    if (this.current && this.current.ecc === null && this.phase === 'down') {
      this.current.ecc = this.t - this.phaseStart
    }
    this.ended = true
    this.emit({ type: 'setEnd', reps: this.reps })
  }

  private calibrate(s: Sample) {
    const g = s.accG
    if (!g) {
      // no gravity vector available: assume z up, rely on acc only
      if (s.acc && s.t - this.calibStart > this.opt.calibSec) { this.finishCalib(); }
      return
    }
    this.calib.push(g)
    if (s.acc) this.calibAccV.push(s.acc)
    const mags = this.calib.map(len)
    const m = mags.reduce((a, b) => a + b, 0) / mags.length
    const sd = Math.sqrt(mags.reduce((a, b) => a + (b - m) ** 2, 0) / mags.length)
    if (sd > 0.25) {
      this.calib = []
      this.calibAccV = []
      this.calibStart = s.t
      this.emit({ type: 'calibUnstable' })
      return
    }
    if (s.t - this.calibStart >= this.opt.calibSec && this.calib.length >= 10) {
      const sum = this.calib.reduce((acc, v) => ({ x: acc.x + v.x, y: acc.y + v.y, z: acc.z + v.z }), { x: 0, y: 0, z: 0 })
      const l = len(sum)
      this.up = { x: sum.x / l, y: sum.y / l, z: sum.z / l }
      this.gMag = l / this.calib.length
      // adapt stillness thresholds to this phone's noise
      const vert = this.calib.map((g2) => dot(g2, this.up) - this.gMag)
      let f = 0
      const rc = 1 / (2 * Math.PI * this.opt.lowpassHz)
      const filt = vert.map((x) => (f += (1 / 60 / (rc + 1 / 60)) * (x - f)))
      const fm = filt.reduce((a, b) => a + b, 0) / filt.length
      const sigma = Math.sqrt(filt.reduce((a, b) => a + (b - fm) ** 2, 0) / filt.length)
      this.noise = sigma
      if (this.calibAccV.length) this.bias = this.calibAccV.reduce((acc2, v2) => acc2 + dot(v2, this.up), 0) / this.calibAccV.length
      this.opt.stillStd = Math.max(this.opt.stillStd, 2.5 * sigma)
      this.opt.stillMax = Math.max(this.opt.stillMax, 5 * sigma)
      this.finishCalib()
    }
  }

  private finishCalib() {
    this.still = true
    this.stillSince = this.t
    this.emit({ type: 'calibrated' })
    this.setPhase('bottom', this.t)
  }

  private stateMachine(t: number) {
    const { vOn } = this.opt
    const v = this.v
    switch (this.phase) {
      case 'bottom':
      case 'top': {
        if (v > vOn) this.startMove('up', t)
        else if (v < -vOn) this.startMove('down', t)
        break
      }
      case 'up': {
        this.peakV = Math.max(this.peakV, v)
        if (v < vOn * 0.4 || this.still) {
          if (this.endCandidate === null) { this.endCandidate = t; this.endCandidateP = this.p; this.endCandidateV = v }
          if (this.still) { this.endUp(this.endCandidate, this.endCandidateP); this.setPhase('top', t) }
          else if (v - Math.min(this.endCandidateV, vOn * 0.4) < -0.14) { this.endUp(this.endCandidate, this.endCandidateP); this.startMove('down', t) }
        } else if (this.endCandidate !== null && v > vOn) this.endCandidate = null
        break
      }
      case 'down': {
        this.peakV = Math.min(this.peakV, v)
        if (v > -vOn * 0.4 || this.still) {
          if (this.endCandidate === null) { this.endCandidate = t; this.endCandidateP = this.p; this.endCandidateV = v }
          if (this.still) { this.endDown(this.endCandidate, this.endCandidateP); this.setPhase('bottom', t) }
          else if (v - Math.max(this.endCandidateV, -vOn * 0.4) > 0.14) { this.endDown(this.endCandidate, this.endCandidateP); this.startMove('up', t) }
        } else if (this.endCandidate !== null && v < -vOn) this.endCandidate = null
        break
      }
    }
  }

  /** movement actually started slightly before |v| crossed vOn — walk back to v≈0 */
  private onsetTime(t: number) {
    for (let i = this.buf.length - 1; i >= 0; i--) {
      if (Math.abs(this.buf[i].v) < 0.012) return this.buf[i].t
    }
    return this.buf.length ? this.buf[0].t : t
  }

  private startMove(kind: 'up' | 'down', t: number) {
    const fromRest = this.phase === 'bottom' || this.phase === 'top'
    const dir = kind === 'up' ? 1 : -1
    let start: number
    if (fromRest) {
      // walk back through raw history while acceleration pushes in this direction:
      // the gentle start of a slow movement was masked as "still" and zeroed.
      const thr = Math.max(0.012, 0.8 * this.noise)
      let j = this.hist.length - 1
      while (j > 0 && this.hist[j - 1].a * dir > thr && this.hist[j - 1].t > this.lastBoundary) j--
      start = this.hist[j].t
      const p0 = this.p
      let vv = 0
      let pp = p0
      const nb: BufSample[] = [{ t: start, dt: 0, a: 0, v: 0 }]
      for (let k = j; k < this.hist.length; k++) {
        const h = this.hist[k]
        vv += h.a * h.dt
        pp += vv * h.dt
        nb.push({ t: h.t, dt: h.dt, a: h.a, v: vv })
      }
      this.v = vv
      this.p = pp
      this.buf = nb
      this.phaseStartP = p0
    } else {
      start = this.onsetTime(t)
      this.phaseStartP = this.positionAt(start)
    }
    if (kind === 'up' && this.current && this.current.ecc === null) this.current = null
    if (kind === 'down' && this.current && this.current.topHold === null) {
      this.current.topHold = Math.max(0, start - this.current.conEnd)
    }
    this.phaseStart = start
    this.peakV = 0
    this.endCandidate = null
    this.setPhase(kind, t)
  }

  private positionAt(t: number) {
    // approximate: current p minus displacement since t
    let d = 0
    for (let i = this.buf.length - 1; i >= 0 && this.buf[i].t > t; i--) d += this.buf[i].v * this.buf[i].dt
    return this.p - d
  }

  private refRom() {
    const full = this.reps.filter((r) => !r.partial).map((r) => r.rom).sort((a, b) => a - b)
    if (!full.length) return null
    return full[Math.floor(full.length / 2)]
  }

  private endUp(end: number, pEnd: number) {
    const con = end - this.phaseStart
    const rom = pEnd - this.phaseStartP
    this.lastBoundary = end
    const ref = this.refRom()
    if (rom < Math.max(this.opt.minRom, (ref ?? 0) * this.opt.ignoreRatio) || con < 0.15) return
    const partial = ref !== null && rom < ref * this.opt.partialRatio
    const rep: RepData = {
      n: this.reps.length + 1,
      partial,
      conStart: this.phaseStart,
      conEnd: end,
      con,
      topHold: null,
      ecc: null,
      bottomPause: this.lastEccEnd !== null ? Math.max(0, this.phaseStart - this.lastEccEnd) : null,
      rom,
      mcv: rom / con,
      peak: this.peakV,
      eccRom: null,
    }
    this.reps.push(rep)
    this.current = rep
    this.lastConEnd = end
    this.open.push({ kind: 'up', start: this.phaseStart, end, rep })
    this.emit({ type: 'rep', rep })
  }

  private endDown(end: number, pEnd: number) {
    const ecc = end - this.phaseStart
    const rom = this.phaseStartP - pEnd
    this.lastBoundary = end
    if (!this.current || rom < this.opt.minRom * 0.5) return
    this.current.ecc = ecc
    this.current.eccRom = rom
    if (this.current.topHold === null) this.current.topHold = Math.max(0, this.phaseStart - this.current.conEnd)
    this.lastEccEnd = end
    this.open.push({ kind: 'down', start: this.phaseStart, end, rep: this.current })
    this.emit({ type: 'eccentric', rep: this.current })
    this.current = null
  }

  /** zero-velocity update: velocity should be 0 now. Spread the residual linearly
   *  over the segment since the previous ZUPT and recompute metrics of phases in it. */
  private zupt(t: number) {
    const buf = this.buf
    if (buf.length < 3) { this.open = []; return }
    const t0 = buf[0].t
    const T = t - t0
    const r = this.v
    if (T <= 0) { this.open = []; return }
    const vc = buf.map((b) => ({ t: b.t, dt: b.dt, v: b.v - (r * (b.t - t0)) / T }))
    const touched: RepData[] = []
    this.open.forEach((ph, idx) => {
      if (ph.start < t0 - 0.05) return
      const nextStart = idx + 1 < this.open.length ? this.open[idx + 1].start : t
      const dir = ph.kind === 'up' ? 1 : -1
      let d = 0
      let pk = 0
      let pkI = -1
      vc.forEach((s, i) => {
        if (s.t > ph.start && s.t <= nextStart && s.v * dir > pk) { pk = s.v * dir; pkI = i }
      })
      let end = ph.end
      if (pkI >= 0) {
        end = vc[vc.length - 1].t
        for (let i = pkI; i < vc.length; i++) {
          if (vc[i].t > nextStart || vc[i].v * dir < 0.02 * pk) { end = vc[i].t; break }
        }
      }
      for (const s of vc) if (s.t > ph.start && s.t <= end) d += s.v * s.dt
      if (ph.kind === 'up') {
        if (d > this.opt.minRom * 0.5) {
          ph.rep.rom = d
          ph.rep.con = end - ph.start
          ph.rep.conEnd = end
          ph.rep.mcv = d / Math.max(0.05, ph.rep.con)
          ph.rep.peak = pk
        }
      } else {
        if (-d > 0) ph.rep.eccRom = -d
        ph.rep.ecc = end - ph.start
        ph.rep.topHold = Math.max(0, ph.start - ph.rep.conEnd)
      }
      if (!touched.includes(ph.rep)) touched.push(ph.rep)
    })
    // re-check partial flag with refined ROMs
    const ref = this.refRom()
    if (ref) for (const r2 of this.reps) r2.partial = r2.rom < ref * this.opt.partialRatio
    let k = 0
    for (const r2 of this.reps) r2.n = r2.partial ? r2.n : ++k
    this.open = []
    if (touched.length) this.emit({ type: 'refine', reps: this.reps })
  }
}

/** velocity loss of rep i vs best of first two full reps (0..1) */
export function velocityLoss(reps: RepData[]): number[] {
  const full = reps.filter((r) => !r.partial)
  if (!full.length) return reps.map(() => 0)
  const best = Math.max(...full.slice(0, 2).map((r) => r.mcv))
  return reps.map((r) => (best > 0 ? Math.max(0, 1 - r.mcv / best) : 0))
}
