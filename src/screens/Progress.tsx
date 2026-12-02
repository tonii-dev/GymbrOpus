import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { MUSCLES, MODE_LABEL, type Exercise } from '../lib/program'
import { DAY, exerciseHistory, fmtKg, muscleSets, performanceTrend, sessionStats, setsFor, sortedSessions, weekStart } from '../lib/analytics'
import { DeltaColumns, LineChart, MuscleBars } from '../components/charts/charts'
import { Icon, Sheet, Segmented, nf1 } from '../components/ui/kit'

const d = (t: number) => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })

export default function Progress() {
  const { sessions, exercises, settings, deleteSession } = useStore()
  const [week, setWeek] = useState<'questa' | 'scorsa'>('questa')
  const [detail, setDetail] = useState<Exercise | null>(null)
  const [sessionOpen, setSessionOpen] = useState<string | null>(null)
  const done = sortedSessions(sessions).filter((s) => s.end)
  const ws = weekStart(Date.now()) - (week === 'scorsa' ? 7 * DAY : 0)
  const ms = useMemo(() => muscleSets(sessions, exercises, ws, ws + 7 * DAY), [sessions, exercises, ws])
  const trend = performanceTrend(sessions, exercises, settings).filter((t) => t.delta !== null).slice(-10)
  const all = done.map((s) => sessionStats(s, exercises, settings))
  const tempoVals = all.map((a) => a.tempo).filter((x): x is number => x !== null)

  if (!done.length) {
    return (
      <div className="pt-safe px-5">
        <h1 className="font-display mt-2 text-[52px] font-extrabold leading-none">Progressi</h1>
        <div className="mt-6 rounded-2xl border border-dashed border-steel-600 px-4 py-5 text-[15px] leading-snug text-chalk-2">
          <p className="font-semibold text-chalk">Qui compaiono i numeri dopo la prima seduta.</p>
          <p className="mt-1">Forza stimata per esercizio, serie settimanali per muscolo, qualità delle discese e andamento seduta dopo seduta. Termina un allenamento per iniziare.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="pt-safe pb-4">
      <header className="px-5">
        <h1 className="font-display mt-2 text-[52px] font-extrabold leading-none">Progressi</h1>
        <p className="mt-1 text-[14px] text-chalk-2">{done.length} sedute da {d(done[0].start)}</p>
      </header>

      <dl className="mt-5 grid grid-cols-3 gap-2 px-5">
        <Tile k="serie totali" v={String(all.reduce((a, s) => a + s.sets, 0))} />
        <Tile k="rep stimolanti per seduta" v={String(Math.round(all.reduce((a, s) => a + s.stim, 0) / all.length))} />
        <Tile k="discese da 3 s" v={tempoVals.length ? `${Math.round((tempoVals.reduce((a, b) => a + b, 0) / tempoVals.length) * 100)}%` : '—'} />
      </dl>

      <Section title="Serie per muscolo" sub="Serie a cedimento; vale mezza serie per i muscoli che aiutano. La fascia chiara tra 10 e 20 è quella dove la ricerca vede più crescita.">
        <div className="mb-3"><Segmented label="Settimana" value={week} onChange={setWeek} options={[{ v: 'questa', l: 'Questa settimana' }, { v: 'scorsa', l: 'Settimana scorsa' }]} /></div>
        <MuscleBars label="Serie settimanali per muscolo" rows={MUSCLES.map((m) => ({ name: m.name, v: ms[m.id] }))} />
      </Section>

      {trend.length > 1 && (
        <Section title="Seduta dopo seduta" sub="Variazione media della forza stimata rispetto alla volta prima">
          <DeltaColumns label="Variazione di forza per seduta" items={trend.map((t) => ({ label: d(t.t), v: t.delta as number }))} />
        </Section>
      )}

      <Section title="Esercizi" sub="Tocca per la curva di forza">
        <ul className="divide-y divide-steel-700/60">
          {exercises.map((ex) => {
            const h = exerciseHistory(sessions, ex, settings)
            if (!h.length) return null
            const first = h[0].e1rm
            const last = h[h.length - 1].e1rm
            const delta = first > 0 ? last / first - 1 : 0
            return (
              <li key={ex.id}>
                <button onClick={() => setDetail(ex)} className="flex w-full items-center gap-3 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{ex.name}</span>
                    <span className="text-[12.5px] text-chalk-3">{h.length} sedute · ultimo {h[h.length - 1].first.reps} rep{ex.mode !== 'body' || h[h.length - 1].first.weight ? ` a ${fmtKg(h[h.length - 1].first.weight)} kg` : ''}</span>
                  </span>
                  <Spark values={h.map((x) => x.e1rm)} />
                  <span className={`w-14 text-right text-[13px] font-semibold tnum ${delta > 0.001 ? 'text-good' : 'text-chalk-3'}`}>{delta > 0 ? '+' : ''}{nf1(delta * 100)}%</span>
                  <Icon.chevron className="size-4 text-chalk-3" />
                </button>
              </li>
            )
          })}
        </ul>
      </Section>

      <Section title="Storico sedute">
        <ul className="divide-y divide-steel-700/60">
          {[...done].reverse().map((s) => {
            const st = sessionStats(s, exercises, settings)
            return (
              <li key={s.id}>
                <button onClick={() => setSessionOpen(s.id)} className="flex w-full items-center gap-3 py-3 text-left">
                  <span className="flex-1">
                    <span className="block font-semibold capitalize">{new Date(s.start).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                    <span className="text-[12.5px] text-chalk-3">{Math.round(st.dur)} min · {st.sets} serie · {fmtKg(st.tonnage / 1000)} t</span>
                  </span>
                  <Icon.chevron className="size-4 text-chalk-3" />
                </button>
              </li>
            )
          })}
        </ul>
      </Section>

      {detail && <ExerciseDetail ex={detail} onClose={() => setDetail(null)} />}
      <Sheet open={!!sessionOpen} onClose={() => setSessionOpen(null)} title="Seduta" tall>
        {sessionOpen && (() => {
          const s = sessions.find((x) => x.id === sessionOpen)
          if (!s) return null
          return (
            <div>
              <p className="-mt-2 mb-3 text-[14px] capitalize text-chalk-2">{new Date(s.start).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>
              <ul className="space-y-3">
                {s.logs.map((l) => {
                  const ex = exercises.find((e) => e.id === l.exId)
                  return (
                    <li key={l.exId} className="rounded-xl bg-steel-800 px-3.5 py-2.5">
                      <p className="font-semibold">{ex?.name ?? l.exId}</p>
                      <p className="mt-0.5 text-[14px] text-chalk-2 tnum">{l.sets.map((x) => `${x.weight ? fmtKg(x.weight) + '×' : ''}${x.reps}${x.partials ? '+' + x.partials : ''}`).join('   ')}</p>
                    </li>
                  )
                })}
              </ul>
              <button onClick={() => { if (confirm('Eliminare questa seduta dallo storico?')) { deleteSession(s.id); setSessionOpen(null) } }} className="mt-5 h-11 w-full rounded-xl border border-warn/50 text-[15px] font-semibold text-warn">Elimina seduta</button>
            </div>
          )
        })()}
      </Sheet>
    </div>
  )
}

function ExerciseDetail({ ex, onClose }: { ex: Exercise; onClose: () => void }) {
  const { sessions, settings } = useStore()
  const h = exerciseHistory(sessions, ex, settings)
  const best = h.reduce((a, b) => (b.e1rm > a.e1rm ? b : a), h[0])
  const tracked = sortedSessions(sessions).flatMap((s) => setsFor(s, ex.id)).filter((x) => x.repData?.length)
  const eccs = tracked.flatMap((x) => (x.repData ?? []).filter((r) => !r.partial && r.ecc !== null).map((r) => r.ecc as number))
  return (
    <Sheet open onClose={onClose} title={ex.name} tall>
      <p className="-mt-2 mb-3 text-[14px] text-chalk-2">{MODE_LABEL[ex.mode]} · massimale stimato (kg) per seduta</p>
      <LineChart label={`Massimale stimato di ${ex.name}`} unit="kg" points={h.map((x) => ({ x: x.t, y: Math.round(x.e1rm * 10) / 10, label: d(x.t) }))} />
      <dl className="mt-4 grid grid-cols-3 gap-2">
        <Tile k="massimale stimato" v={`${fmtKg(best.e1rm)}`} />
        <Tile k="serie migliore" v={`${best.first.weight ? fmtKg(best.first.weight) + '×' : ''}${best.first.reps}`} />
        <Tile k="discesa media" v={eccs.length ? `${nf1(eccs.reduce((a, b) => a + b, 0) / eccs.length)} s` : '—'} />
      </dl>
      <h3 className="mt-5 text-[15px] font-semibold">Ultime sedute</h3>
      <ul className="mt-2 divide-y divide-steel-700/60 pb-4">
        {[...h].reverse().slice(0, 12).map((x) => (
          <li key={x.sessionId} className="flex justify-between py-2.5 text-[14.5px]">
            <span className="text-chalk-2">{d(x.t)}</span>
            <span className="tnum">{x.sets.map((s) => `${s.weight ? fmtKg(s.weight) + '×' : ''}${s.reps}`).join('  ')}</span>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="mx-4 mt-4 rounded-2xl bg-steel-850 px-4 py-4">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      {sub && <p className="mb-3 mt-0.5 text-[13px] text-chalk-3">{sub}</p>}
      {!sub && <div className="mb-2" />}
      {children}
    </section>
  )
}

function Tile({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-steel-800 px-3 py-2.5">
      <dd className="font-display text-[28px] font-extrabold leading-none tnum">{v}</dd>
      <dt className="mt-1 text-[11.5px] leading-tight text-chalk-3">{k}</dt>
    </div>
  )
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="w-16" />
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 60 + 2},${20 - ((v - min) / (max - min || 1)) * 16}`).join(' ')
  const last = pts.split(' ').pop()!.split(',')
  return (
    <svg viewBox="0 0 64 24" className="h-6 w-16" aria-hidden="true">
      <polyline points={pts} fill="none" stroke="#5E778C" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="3" fill="#C98F0A" />
    </svg>
  )
}
