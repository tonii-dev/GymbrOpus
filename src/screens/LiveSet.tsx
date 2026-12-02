import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { LiveRequest } from '../App'
import { useStore, type RepLog } from '../lib/store'
import { RepEngine, velocityLoss, type Phase, type RepData } from '../lib/sensor/engine'
import { keepAwake, requestMotionPermission, startDemoSource, startPhoneSource, type Source } from '../lib/sensor/motion'
import { coach } from '../lib/coach'
import { fmtKg } from '../lib/analytics'
import { announceSet } from './Workout'
import { GhostButton, Icon, PrimaryButton, Stepper, nf1, nf2 } from '../components/ui/kit'
import { RepColumns } from '../components/charts/charts'
import type { LiveRef } from '../components/three/StackScene'

const StackScene = lazy(() => import('../components/three/StackScene'))

type Step = 'setup' | 'calib' | 'live' | 'summary'

const PHASE_WORD: Record<Phase, string> = {
  calib: 'Fermo',
  bottom: 'Spingi',
  up: 'Esplodi',
  top: 'Tieni',
  down: 'Giù',
}
const PHASE_BG: Record<Phase, string> = {
  calib: 'rgba(94,119,140,0.10)',
  bottom: 'rgba(232,238,241,0.04)',
  up: 'rgba(242,194,48,0.13)',
  top: 'rgba(232,238,241,0.07)',
  down: 'rgba(53,169,198,0.13)',
}

export default function LiveSet({ req, onClose }: { req: LiveRequest; onClose: () => void }) {
  const ex = useStore((s) => s.exercises.find((e) => e.id === req.exId))!
  const settings = useStore((s) => s.settings)
  const logSet = useStore((s) => s.logSet)
  const [step, setStep] = useState<Step>('setup')
  const [weight, setWeight] = useState(req.weight || 0)
  const [phase, setPhase] = useState<Phase>('calib')
  const [reps, setReps] = useState<RepData[]>([])
  const [demo, setDemo] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [unstable, setUnstable] = useState(false)
  const [, tick] = useState(0)

  const engine = useRef<RepEngine | null>(null)
  const source = useRef<Source | null>(null)
  const release = useRef<() => void>(() => {})
  const live = useRef<LiveRef>({ p: 0, phase: 'calib' })
  const timers = useRef<{ hold?: number; ecc?: number }>({})
  const downAt = useRef(0)
  const raf = useRef(0)

  const clearTimers = () => {
    window.clearTimeout(timers.current.hold)
    window.clearInterval(timers.current.ecc)
    timers.current = {}
  }

  const stopAll = useCallback(() => {
    source.current?.stop()
    source.current = null
    clearTimers()
    window.clearInterval(raf.current)
    release.current()
  }, [])

  useEffect(() => () => stopAll(), [stopAll])

  const begin = async (useDemo: boolean) => {
    coach.unlock()
    setProblem(null)
    if (!useDemo) {
      const perm = await requestMotionPermission()
      if (perm === 'denied') { setProblem('Safari non ha dato accesso ai sensori. Chiudi la scheda, riaprila e tocca "Consenti" quando te lo chiede.'); return }
      if (perm === 'unsupported') { setProblem('Questo browser non fornisce l\'accelerometro. Apri la pagina in Safari sull\'iPhone, oppure prova la simulazione.'); return }
    }
    release.current = await keepAwake()
    const e = new RepEngine({ autoEndSec: settings.autoEnd })
    engine.current = e
    setReps([])
    setPhase('calib')
    setDemo(useDemo)
    setStep('calib')

    e.on((ev) => {
      switch (ev.type) {
        case 'calibUnstable': setUnstable(true); break
        case 'calibrated':
          setUnstable(false)
          setStep('live')
          coach.tone(880, 0.1, 0.25)
          if (settings.cue === 'voce') coach.say('Pronto. Spingi.')
          break
        case 'phase':
          setPhase(ev.phase)
          if (ev.phase === 'down') {
            window.clearTimeout(timers.current.hold)
            downAt.current = performance.now()
            let n = 0
            window.clearInterval(timers.current.ecc)
            timers.current.ecc = window.setInterval(() => {
              n++
              if (n >= settings.eccTarget) { coach.up(); window.clearInterval(timers.current.ecc) } else coach.tick()
            }, 1000)
          }
          if (ev.phase === 'up' || ev.phase === 'bottom') window.clearInterval(timers.current.ecc)
          break
        case 'rep':
          setReps([...e.reps])
          if (ev.rep.partial) coach.warn('parziale')
          else {
            coach.count(e.fullReps)
            if (settings.holdTop > 0) {
              window.clearTimeout(timers.current.hold)
              timers.current.hold = window.setTimeout(() => { if (e.phase === 'top') coach.down() }, settings.holdTop * 1000)
            }
          }
          break
        case 'eccentric':
          setReps([...e.reps])
          if (!ev.rep.partial && ev.rep.ecc !== null && ev.rep.ecc < settings.eccTarget - 0.6) coach.warn('più lenta')
          break
        case 'refine':
          setReps([...ev.reps])
          break
        case 'setEnd':
          setReps([...ev.reps])
          stopAll()
          coach.done()
          setStep('summary')
          break
      }
    })

    const push = (s: Parameters<RepEngine['push']>[0]) => {
      e.push(s)
      live.current.p = e.p
      live.current.phase = e.phase
    }
    source.current = useDemo
      ? startDemoSource(push, { eccTarget: settings.eccTarget })
      : startPhoneSource(push, () => {
          source.current?.stop()
          setStep('setup')
          setProblem('Nessun dato dai sensori: probabilmente sei su un computer. Prova la simulazione per vedere come funziona.')
        })

    window.clearInterval(raf.current)
    raf.current = window.setInterval(() => tick((x) => (x + 1) % 1000), 100)
  }

  const finishNow = () => engine.current?.finish()

  const full = reps.filter((r) => !r.partial)
  const vl = velocityLoss(reps)
  const lastFull = full[full.length - 1]
  const lastVL = lastFull ? vl[reps.indexOf(lastFull)] : 0
  const eccNow = phase === 'down' ? (performance.now() - downAt.current) / 1000 : null
  const selectedPlates = Math.max(1, Math.min(14, Math.round(weight / Math.max(ex.step, 5)) || 6))

  if (step === 'summary') {
    return <Summary exName={ex.name} reps={reps} weight={weight} setWeight={setWeight} step={ex.step} eccTarget={settings.eccTarget} demo={demo}
      onSave={(count, partials) => {
        const repData: RepLog[] = reps.map((r) => ({ con: r.con, ecc: r.ecc, hold: r.topHold, rom: r.rom, mcv: r.mcv, peak: r.peak, partial: r.partial }))
        logSet(ex.id, { weight, reps: count, partials, tracked: true, repData })
        announceSet(ex.id)
        onClose()
      }}
      onDiscard={onClose}
      onRetry={() => { setStep('setup'); setReps([]) }}
    />
  }

  return (
    <div className="fade-in fixed inset-0 z-[60] mx-auto flex max-w-md flex-col bg-steel-950" style={{ backgroundImage: step === 'live' ? `linear-gradient(${PHASE_BG[phase]}, ${PHASE_BG[phase]})` : undefined, transition: 'background-image 200ms' }}>
      <header className="pt-safe flex items-center justify-between px-5">
        <div>
          <p className="text-[13px] text-chalk-3">{demo ? 'Simulazione' : 'Dal pacco pesi'}</p>
          <h1 className="font-display text-[30px] font-extrabold leading-none">{ex.name} · {fmtKg(weight)} kg</h1>
        </div>
        <button onClick={() => { stopAll(); onClose() }} className="grid size-10 place-items-center rounded-full bg-steel-800 text-chalk-2" aria-label="Chiudi"><Icon.x className="size-5" /></button>
      </header>

      {step === 'setup' && (
        <div className="flex flex-1 flex-col px-5 pb-safe">
          <div className="relative -mx-5 h-[38dvh] min-h-[240px] [mask-image:linear-gradient(to_bottom,black_80%,transparent)]">
            <Suspense fallback={null}><StackScene live={live} selected={selectedPlates} step={Math.max(ex.step, 5)} /></Suspense>
          </div>
          <ol className="space-y-3 text-[15px] leading-snug">
            {[
              'Appoggia il telefono sulla piastra in cima al pacco, schermo in su. Un supporto MagSafe si attacca da solo all\'acciaio.',
              'Metti le cuffie: ti dico io quando spingere, tenere e scendere.',
              'Tocca Inizia e lascia il pacco fermo un secondo per la calibrazione.',
            ].map((t, i) => (
              <li key={i} className="flex gap-3">
                <span className="font-display grid size-7 shrink-0 place-items-center rounded-md bg-steel-800 text-[15px] font-extrabold text-volt">{i + 1}</span>
                <span className="text-chalk-2">{t}</span>
              </li>
            ))}
          </ol>
          <div className="mt-3 rounded-xl bg-steel-850 px-3">
            <Stepper label="Carico" value={weight} onChange={setWeight} step={ex.step} suffix="kg" />
          </div>
          {problem && <p className="mt-3 rounded-xl border border-warn/50 bg-warn/10 px-3.5 py-2.5 text-[14px] text-chalk" role="alert">{problem}</p>}
          <div className="mt-auto space-y-2.5 pt-4">
            <PrimaryButton onClick={() => begin(false)}><Icon.phone className="size-5" /> Inizia</PrimaryButton>
            <GhostButton className="w-full" onClick={() => begin(true)}>Simula una serie</GhostButton>
          </div>
        </div>
      )}

      {(step === 'calib' || step === 'live') && (
        <div className="flex flex-1 flex-col">
          <div className="relative h-[36dvh] min-h-[220px] [mask-image:linear-gradient(to_bottom,black_82%,transparent)]">
            <Suspense fallback={null}><StackScene live={live} selected={selectedPlates} step={Math.max(ex.step, 5)} /></Suspense>
            {step === 'calib' && (
              <div className="absolute inset-0 grid place-items-center">
                <p className="rounded-2xl bg-steel-950/80 px-5 py-3 text-center text-[17px] font-semibold">
                  {unstable ? 'Si muove: lascia il pacco fermo' : 'Calibro… pacco fermo'}
                </p>
              </div>
            )}
          </div>

          <div className="flex items-end justify-between px-5">
            <div aria-live="polite" aria-label={`${full.length} ripetizioni`}>
              <p className="font-display text-[150px] font-extrabold leading-[0.78] tnum">{full.length}</p>
              <p className="mt-2 text-[14px] text-chalk-2">rep{reps.length > full.length ? ` + ${reps.length - full.length} parziale` : ''}</p>
            </div>
            <div className="mb-1 text-right">
              <p className={`font-display text-[64px] font-extrabold leading-none ${phase === 'up' ? 'text-volt' : phase === 'down' ? 'text-ecc-hi' : 'text-chalk'}`}>{PHASE_WORD[phase]}</p>
              {phase === 'down' && eccNow !== null ? (
                <div className="mt-2 w-[170px]">
                  <div className="relative h-2.5 overflow-hidden rounded-full bg-steel-700">
                    <div className="h-full rounded-full bg-ecc-hi" style={{ width: `${Math.min(100, (eccNow / settings.eccTarget) * 100)}%` }} />
                  </div>
                  <p className="mt-1 text-[13px] text-chalk-2 tnum">{nf1(eccNow)} di {settings.eccTarget} s</p>
                </div>
              ) : (
                <p className="mt-2 text-[13px] text-chalk-3">{phase === 'top' ? `${settings.holdTop} s di contrazione` : phase === 'bottom' && full.length ? 'concentrica esplosiva' : ' '}</p>
              )}
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-4 gap-2 px-5">
            <Metric k="velocità" v={lastFull ? nf2(lastFull.mcv) : '—'} u="m/s" />
            <Metric k="perdita vel." v={lastFull ? `${Math.round(lastVL * 100)}` : '—'} u="%" warn={lastVL >= 0.3} />
            <Metric k="discesa" v={lastFull?.ecc != null ? nf1(lastFull.ecc) : '—'} u="s" warn={lastFull?.ecc != null && lastFull.ecc < settings.eccTarget - 0.6} />
            <Metric k="escursione" v={lastFull ? `${Math.round(lastFull.rom * 100)}` : '—'} u="cm" />
          </dl>

          <div className="mt-3 px-5">
            {reps.length > 0 ? (
              <RepColumns label="Velocità di spinta per ripetizione" values={reps.map((r) => r.mcv)} partial={reps.map((r) => r.partial)} unit="m/s" color="#C98F0A" height={84} />
            ) : (
              <p className="py-6 text-center text-[14px] text-chalk-3">{step === 'live' ? 'Vai quando vuoi: la prima rep parte la serie.' : ' '}</p>
            )}
          </div>

          <div className="pb-safe mt-auto px-5 pt-2">
            <GhostButton className="w-full" onClick={finishNow}>Fine serie</GhostButton>
            <p className="mt-2 text-center text-[12px] text-chalk-3">Si chiude da sola dopo {settings.autoEnd} s di pacco fermo.</p>
          </div>
        </div>
      )}
    </div>
  )
}

function Metric({ k, v, u, warn }: { k: string; v: string; u: string; warn?: boolean }) {
  return (
    <div className="rounded-xl bg-steel-850 px-2.5 py-2">
      <dd className={`font-display text-[26px] font-extrabold leading-none tnum ${warn ? 'text-warn' : ''}`}>{v}<span className="ml-0.5 text-[13px] font-semibold text-chalk-3">{u}</span></dd>
      <dt className="mt-1 text-[11px] text-chalk-3">{k}</dt>
    </div>
  )
}

function Summary({ exName, reps, weight, setWeight, step, eccTarget, demo, onSave, onDiscard, onRetry }: {
  exName: string; reps: RepData[]; weight: number; setWeight: (n: number) => void; step: number; eccTarget: number; demo: boolean
  onSave: (reps: number, partials: number) => void; onDiscard: () => void; onRetry: () => void
}) {
  const full = reps.filter((r) => !r.partial)
  const [count, setCount] = useState(full.length)
  const [partials, setPartials] = useState(reps.length - full.length)
  const vl = velocityLoss(reps)
  const eccs = full.map((r) => r.ecc).filter((x): x is number => x !== null)
  const eccOk = eccs.filter((e) => e >= eccTarget - 0.4).length
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
  const finalVL = full.length ? vl[reps.indexOf(full[full.length - 1])] : 0
  const failure = finalVL >= 0.35 || partials > 0

  return (
    <div className="fade-in fixed inset-0 z-[60] mx-auto max-w-md overflow-y-auto bg-steel-900">
      <div className="pt-safe px-5 pb-8">
        <p className="text-[13px] text-chalk-3">{demo ? 'Simulazione · ' : ''}{exName}</p>
        <div className="mt-1 flex items-end gap-4">
          <p className="font-display text-[120px] font-extrabold leading-[0.8] tnum">{full.length}</p>
          <div className="pb-1">
            <p className="font-display text-[30px] font-extrabold leading-none">rep a {fmtKg(weight)} kg</p>
            <p className={`mt-1.5 text-[14.5px] ${failure ? 'text-good' : 'text-warn'}`}>
              {failure ? 'Cedimento raggiunto: la velocità è crollata sulle ultime rep.' : `Perdita di velocità solo del ${Math.round(finalVL * 100)}%: forse c'era ancora qualcosa nel serbatoio.`}
            </p>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-3 gap-2">
          {[
            ['discesa media', `${nf1(avg(eccs))} s`],
            ['discese ok', eccs.length ? `${eccOk}/${eccs.length}` : '—'],
            ['spinta media', `${nf1(avg(full.map((r) => r.con)))} s`],
            ['velocità 1ª rep', full[0] ? `${nf2(full[0].mcv)}` : '—'],
            ['perdita finale', `${Math.round(finalVL * 100)}%`],
            ['escursione', `${Math.round(avg(full.map((r) => r.rom)) * 100)} cm`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-steel-800 px-3 py-2.5">
              <dd className="font-display text-[24px] font-extrabold leading-none tnum">{v}</dd>
              <dt className="mt-1 text-[11.5px] text-chalk-3">{k}</dt>
            </div>
          ))}
        </dl>

        {reps.length > 0 && (
          <>
            <h2 className="mt-6 text-[15px] font-semibold">Velocità di spinta</h2>
            <p className="text-[12.5px] text-chalk-3">m/s per ripetizione; tratteggiate le parziali</p>
            <RepColumns label="Velocità di spinta per ripetizione" values={reps.map((r) => r.mcv)} partial={reps.map((r) => r.partial)} unit="m/s" color="#C98F0A" />
            <h2 className="mt-4 text-[15px] font-semibold">Durata della discesa</h2>
            <p className="text-[12.5px] text-chalk-3">secondi per ripetizione, obiettivo {eccTarget} s</p>
            <RepColumns label="Durata della discesa per ripetizione" values={reps.map((r) => r.ecc ?? 0)} partial={reps.map((r) => r.partial)} target={eccTarget} unit="s" color="#35A9C6" />
          </>
        )}

        <div className="mt-5 rounded-xl bg-steel-850 px-3">
          <Stepper label="Carico" value={weight} onChange={setWeight} step={step} suffix="kg" />
          <Stepper label="Rep complete" value={count} onChange={setCount} />
          <Stepper label="Rep parziali" value={partials} onChange={setPartials} />
        </div>
        <p className="mt-2 text-[12.5px] text-chalk-3">Se il conteggio non torna correggilo qui: salvo quello che vedi.</p>

        <div className="mt-5 space-y-2.5">
          <PrimaryButton onClick={() => onSave(count, partials)} disabled={count <= 0}><Icon.check className="size-5" /> Salva serie</PrimaryButton>
          <div className="flex gap-2">
            <GhostButton className="flex-1" onClick={onRetry}>Rifai</GhostButton>
            <GhostButton className="flex-1" onClick={onDiscard}>Scarta</GhostButton>
          </div>
        </div>
      </div>
    </div>
  )
}
