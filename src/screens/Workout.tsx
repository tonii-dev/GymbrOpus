import { useEffect, useMemo, useState } from 'react'
import type { LiveRequest, Tab } from '../App'
import { useStore, useActiveSession, type SetLog } from '../lib/store'
import { MODE_LABEL, type Exercise } from '../lib/program'
import { effectiveLoad, e1rm, fmtKg, isPR, sessionStats, setsFor, suggest } from '../lib/analytics'
import { coach } from '../lib/coach'
import { GhostButton, Icon, PrimaryButton, Sheet, Stepper, fmtDur, nf1 } from '../components/ui/kit'

export const SET_LOGGED = 'gb:set-logged'
export function announceSet(exId: string) {
  window.dispatchEvent(new CustomEvent(SET_LOGGED, { detail: { exId } }))
}

export default function Workout({ onLive, go }: { onLive: (r: LiveRequest) => void; go: (t: Tab) => void }) {
  const { exercises, sessions, settings, startSession, finishSession, discardSession, removeSet, logSet } = useStore()
  const session = useActiveSession()
  const list = exercises.filter((e) => e.enabled)
  const [open, setOpen] = useState<string | null>(null)
  const [manual, setManual] = useState<Exercise | null>(null)
  const [ending, setEnding] = useState(false)
  const [rest, setRest] = useState<{ end: number; total: number; name: string } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [, force] = useState(0)

  // tick for timers
  useEffect(() => {
    const t = setInterval(() => force((x) => x + 1), 500)
    return () => clearInterval(t)
  }, [])

  const current = useMemo(() => {
    if (!session) return list[0]?.id ?? null
    return list.find((e) => setsFor(session, e.id).length < e.sets)?.id ?? null
  }, [session, list])
  const shown = open ?? current

  // after a set: rest timer + PR check
  useEffect(() => {
    const h = (e: Event) => {
      const exId = (e as CustomEvent).detail.exId as string
      const st = useStore.getState()
      const s = st.sessions.find((x) => x.id === st.activeId)
      const ex = st.exercises.find((x) => x.id === exId)
      if (!s || !ex) return
      const sets = setsFor(s, exId)
      const last = sets[sets.length - 1]
      if (last && isPR(ex, last, st.sessions, st.settings, s.id)) {
        setToast(`Record su ${ex.name}: ${fmtKg(e1rm(effectiveLoad(ex, last, st.settings), last.reps))} kg di massimale stimato`)
        coach.done()
        setTimeout(() => setToast(null), 4500)
      }
      const more = sets.length < ex.sets
      const nextEx = st.exercises.filter((x) => x.enabled).find((x) => setsFor(s, x.id).length < x.sets)
      if (more || nextEx) setRest({ end: Date.now() + ex.rest * 1000, total: ex.rest, name: more ? `${ex.name}, serie ${sets.length + 1}` : nextEx!.name })
      setOpen(null)
    }
    window.addEventListener(SET_LOGGED, h)
    return () => window.removeEventListener(SET_LOGGED, h)
  }, [])

  // rest end sound
  const restLeft = rest ? (rest.end - Date.now()) / 1000 : 0
  useEffect(() => {
    if (!rest) return
    const left = (rest.end - Date.now()) / 1000
    const ids: number[] = []
    if (left > 10) ids.push(window.setTimeout(() => coach.tick(), (left - 10) * 1000))
    ids.push(window.setTimeout(() => { coach.up(); setRest(null) }, Math.max(0, left * 1000)))
    return () => ids.forEach(clearTimeout)
  }, [rest])

  const elapsed = session ? (Date.now() - session.start) / 1000 : 0
  const doneSets = session ? session.logs.reduce((a, l) => a + l.sets.length, 0) : 0
  const totalSets = list.reduce((a, e) => a + e.sets, 0)

  return (
    <div className="pt-safe">
      <header className="sticky top-0 z-30 border-b border-steel-700/60 bg-steel-900/95 px-5 pb-3 pt-2 backdrop-blur-md">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="font-display text-[40px] font-extrabold leading-none">Upper A</h1>
            <p className="mt-1 text-[13.5px] text-chalk-2 tnum">
              {session ? `${fmtDur(elapsed)} · ${doneSets} di ${totalSets} serie` : `${list.length} esercizi · ${totalSets} serie`}
            </p>
          </div>
          {session ? (
            <button onClick={() => setEnding(true)} className="h-10 rounded-xl bg-steel-700 px-4 text-[15px] font-semibold active:bg-steel-600">Termina</button>
          ) : (
            <button onClick={() => { coach.unlock(); startSession() }} className="h-10 rounded-xl bg-volt px-4 text-[15px] font-bold text-volt-ink">Inizia</button>
          )}
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-steel-700" role="progressbar" aria-valuenow={doneSets} aria-valuemax={totalSets} aria-label="Serie completate">
          <div className="h-full rounded-full bg-volt transition-[width] duration-500" style={{ width: `${(doneSets / Math.max(1, totalSets)) * 100}%` }} />
        </div>
      </header>

      {rest && restLeft > 0 && (
        <div className="fade-in sticky top-[92px] z-20 mx-4 mt-3 overflow-hidden rounded-2xl border border-steel-600 bg-steel-800" role="timer" aria-live="off">
          <div className="absolute inset-y-0 left-0 bg-steel-700" style={{ width: `${(1 - restLeft / rest.total) * 100}%` }} />
          <div className="relative flex items-center gap-3 px-4 py-2.5">
            <p className="font-display w-[78px] text-[34px] font-extrabold leading-none tnum">{fmtDur(restLeft)}</p>
            <p className="flex-1 text-[13px] leading-tight text-chalk-2">Recupero<br /><span className="text-chalk">Poi: {rest.name}</span></p>
            <button onClick={() => setRest({ ...rest, end: rest.end + 30000, total: rest.total + 30 })} className="h-9 rounded-lg bg-steel-600 px-3 text-sm font-semibold">+30 s</button>
            <button onClick={() => setRest(null)} className="h-9 rounded-lg bg-steel-600 px-3 text-sm font-semibold">Salta</button>
          </div>
        </div>
      )}

      <ol className="mt-3 space-y-2 px-4">
        {list.map((ex, idx) => (
          <ExerciseRow
            key={ex.id}
            ex={ex}
            idx={idx}
            expanded={shown === ex.id}
            onToggle={() => setOpen(shown === ex.id ? '__none' : ex.id)}
            sets={session ? setsFor(session, ex.id) : []}
            sessionId={session?.id}
            onLive={(w) => { coach.unlock(); onLive({ exId: ex.id, weight: w }) }}
            onManual={() => setManual(ex)}
            onRemove={(id) => removeSet(ex.id, id)}
            settingsEcc={settings.eccTarget}
            sessions={sessions}
          />
        ))}
      </ol>

      {manual && (
        <ManualSheet
          ex={manual}
          onClose={() => setManual(null)}
          onSave={(data) => {
            logSet(manual.id, data)
            setManual(null)
            announceSet(manual.id)
          }}
        />
      )}

      <Sheet open={ending} onClose={() => setEnding(false)} title="Termina seduta">
        {session && <EndSummary sessionId={session.id} />}
        <div className="mt-5 space-y-3">
          <PrimaryButton onClick={() => { finishSession(); setEnding(false); setRest(null); go('progressi') }}>
            <Icon.check className="size-5" /> Salva e termina
          </PrimaryButton>
          <GhostButton className="w-full text-warn" onClick={() => { if (confirm('Scartare la seduta? Le serie registrate oggi verranno cancellate.')) { discardSession(); setEnding(false); setRest(null) } }}>
            Scarta seduta
          </GhostButton>
        </div>
      </Sheet>

      {toast && (
        <div className="pop fixed inset-x-4 top-[max(env(safe-area-inset-top),14px)] z-[70] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-volt px-4 py-3 text-volt-ink shadow-xl" role="status">
          <Icon.trophy className="size-6 shrink-0" />
          <p className="text-[14.5px] font-semibold leading-snug">{toast}</p>
        </div>
      )}
    </div>
  )
}

function ExerciseRow({ ex, idx, expanded, onToggle, sets, sessionId, onLive, onManual, onRemove, settingsEcc, sessions }: {
  ex: Exercise; idx: number; expanded: boolean; onToggle: () => void; sets: SetLog[]; sessionId?: string
  onLive: (w: number) => void; onManual: () => void; onRemove: (id: string) => void; settingsEcc: number; sessions: ReturnType<typeof useStore.getState>['sessions']
}) {
  const settings = useStore((s) => s.settings)
  const sug = useMemo(() => suggest(ex, sessions, settings, sessionId), [ex, sessions, settings, sessionId])
  const done = sets.length >= ex.sets
  const weight = sets.length ? sets[sets.length - 1].weight : sug.weight ?? 0
  const rows = Math.max(ex.sets, sets.length)

  return (
    <li className={`overflow-hidden rounded-2xl transition-colors ${expanded ? 'bg-steel-800' : 'bg-steel-850'}`}>
      <button onClick={onToggle} aria-expanded={expanded} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
        <span className={`font-display grid size-9 shrink-0 place-items-center rounded-lg text-[18px] font-extrabold ${done ? 'bg-volt text-volt-ink' : 'bg-steel-700 text-chalk-2'}`}>
          {done ? <Icon.check className="size-5" /> : idx + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16.5px] font-semibold">{ex.name}</span>
          <span className="block text-[12.5px] text-chalk-3">
            {MODE_LABEL[ex.mode]} · {ex.repMin}–{ex.repMax} rep{sug.stall ? ' · fermo da 4 sedute' : ''}
          </span>
        </span>
        <span className="font-display text-[20px] font-extrabold tnum text-chalk-2">{sets.length}/{ex.sets}</span>
      </button>

      {expanded && (
        <div className="fade-in px-4 pb-4">
          <p className="text-[14px] leading-snug text-chalk-2">{ex.cue}</p>
          <div className={`mt-3 rounded-xl px-3.5 py-3 text-[14px] leading-snug ${sug.kind === 'calibra' ? 'border border-dashed border-steel-600' : 'bg-steel-900/70'}`}>
            <p className="font-semibold text-chalk">{sug.kind === 'calibra' ? 'Calibrazione' : sug.kind === 'aumenta' ? 'Si sale' : sug.kind === 'riduci' ? 'Si scende' : 'Obiettivo'}</p>
            <p className="mt-0.5 text-chalk-2">{sug.text}</p>
            {sug.stall && <p className="mt-1.5 text-warn">Forza ferma nelle ultime 4 sedute: prova 4 secondi di negativa o una pausa di 2 secondi in allungamento.</p>}
          </div>

          <ul className="mt-3 divide-y divide-steel-700/70">
            {Array.from({ length: rows }, (_, i) => {
              const s = sets[i]
              if (s) {
                const eccs = (s.repData ?? []).filter((r) => !r.partial && r.ecc !== null).map((r) => r.ecc as number)
                const eccAvg = eccs.length ? eccs.reduce((a, b) => a + b, 0) / eccs.length : null
                return (
                  <li key={s.id} className="flex items-center gap-3 py-2.5">
                    <span className="w-14 text-[13px] text-chalk-3">Serie {i + 1}</span>
                    <span className="font-display flex-1 text-[24px] font-extrabold leading-none tnum">
                      {ex.mode === 'body' && !s.weight ? '' : `${fmtKg(s.weight)} kg × `}{s.reps}
                      {s.partials > 0 && <span className="ml-1.5 text-[15px] font-semibold text-chalk-3">+{s.partials} parz.</span>}
                    </span>
                    {s.tracked && (
                      <span className="flex items-center gap-1 rounded-md bg-steel-700 px-1.5 py-0.5 text-[11.5px] text-chalk-2" title="Tracciata dal sensore">
                        <Icon.phone className="size-3.5" />{eccAvg !== null ? `${nf1(eccAvg)} s` : ''}
                      </span>
                    )}
                    <button onClick={() => confirm('Eliminare questa serie?') && onRemove(s.id)} className="grid size-8 place-items-center rounded-lg text-chalk-3 active:bg-steel-700" aria-label={`Elimina serie ${i + 1}`}>
                      <Icon.x className="size-4" />
                    </button>
                  </li>
                )
              }
              const next = i === sets.length
              const target = i === 0 ? sug.target : sug.last?.[i]?.reps ?? null
              return (
                <li key={`p${i}`} className={`flex items-center gap-3 py-2.5 ${next ? '' : 'opacity-45'}`}>
                  <span className="w-14 text-[13px] text-chalk-3">Serie {i + 1}</span>
                  <span className="flex-1 text-[15px] text-chalk-2">
                    {weight ? `${fmtKg(weight)} kg` : ex.mode === 'body' ? 'Corpo libero' : 'Carico da scegliere'}
                    {target ? ` · punta a ${target}+` : ' · a cedimento'}
                  </span>
                </li>
              )
            })}
          </ul>

          <div className="mt-3 flex gap-2">
            {ex.mode === 'stack' ? (
              <>
                <PrimaryButton onClick={() => onLive(weight)} className="flex-1"><Icon.phone className="size-5" /> Traccia col telefono</PrimaryButton>
                <button onClick={onManual} className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-steel-600 text-chalk-2 active:bg-steel-700" aria-label="Inserisci a mano"><Icon.pencil className="size-5" /></button>
              </>
            ) : (
              <PrimaryButton onClick={onManual}><Icon.pencil className="size-5" /> Registra serie</PrimaryButton>
            )}
          </div>
          {ex.mode !== 'stack' && <p className="mt-2 text-center text-[12.5px] text-chalk-3">{ex.mode === 'body' ? 'A corpo libero il telefono non può seguire il movimento.' : 'Con i pesi liberi il telefono non ha un pacco su cui stare.'}</p>}
        </div>
      )}
    </li>
  )
}

function ManualSheet({ ex, onClose, onSave }: { ex: Exercise; onClose: () => void; onSave: (s: Omit<SetLog, 'id' | 'at'>) => void }) {
  const { sessions, settings, activeId } = useStore()
  const session = sessions.find((s) => s.id === activeId)
  const done = session ? setsFor(session, ex.id) : []
  const sug = suggest(ex, sessions, settings, activeId ?? undefined)
  const lastHere = done[done.length - 1]
  const [w, setW] = useState(lastHere?.weight ?? sug.weight ?? 0)
  const [r, setR] = useState(lastHere ? Math.max(1, lastHere.reps - 1) : sug.last?.[done.length]?.reps ?? sug.target ?? ex.repMin)
  const [p, setP] = useState(0)
  return (
    <Sheet open onClose={onClose} title={ex.name}>
      <p className="-mt-2 mb-2 text-[14px] text-chalk-2">Serie {done.length + 1} · a cedimento</p>
      <Stepper label={ex.mode === 'body' ? 'Zavorra' : 'Carico'} value={w} onChange={setW} step={ex.step} suffix="kg" />
      <Stepper label="Rep complete" value={r} onChange={setR} step={1} big />
      <Stepper label="Rep parziali" value={p} onChange={setP} step={1} />
      <PrimaryButton className="mt-4" disabled={r <= 0} onClick={() => onSave({ weight: w, reps: r, partials: p, tracked: false })}>
        <Icon.check className="size-5" /> Salva serie
      </PrimaryButton>
    </Sheet>
  )
}

function EndSummary({ sessionId }: { sessionId: string }) {
  const { sessions, exercises, settings } = useStore()
  const s = sessions.find((x) => x.id === sessionId)
  if (!s) return null
  const st = sessionStats(s, exercises, settings)
  return (
    <dl className="grid grid-cols-3 gap-3">
      {[
        ['durata', `${Math.round(st.dur)}′`],
        ['serie', String(st.sets)],
        ['rep', String(st.reps)],
        ['tonnellaggio', `${fmtKg(st.tonnage / 1000)} t`],
        ['rep stimolanti', String(Math.round(st.stim))],
        ['discese ok', st.tempo === null ? '—' : `${Math.round(st.tempo * 100)}%`],
      ].map(([k, v]) => (
        <div key={k} className="rounded-xl bg-steel-800 px-3 py-2.5">
          <dd className="font-display text-[28px] font-extrabold leading-none tnum">{v}</dd>
          <dt className="mt-1 text-[11.5px] text-chalk-3">{k}</dt>
        </div>
      ))}
    </dl>
  )
}
