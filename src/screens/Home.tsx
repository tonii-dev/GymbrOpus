import { lazy, Suspense, useMemo, useState } from 'react'
import type { Tab } from '../App'
import { useStore } from '../lib/store'
import { MUSCLES, type Muscle } from '../lib/program'
import { coachNote, DAY, muscleSets, sessionStats, sortedSessions, weekStart } from '../lib/analytics'
import { Icon, PrimaryButton, nf1 } from '../components/ui/kit'

const BodyScene = lazy(() => import('../components/three/BodyScene'))

const DAYS = ['L', 'M', 'M', 'G', 'V', 'S', 'D']
const DAY_NAMES = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica']

export default function Home({ go }: { go: (t: Tab) => void }) {
  const { sessions, exercises, settings, activeId, startSession } = useStore()
  const [sel, setSel] = useState<Muscle | null>(null)
  const now = Date.now()
  const ws = weekStart(now)
  const week = useMemo(() => muscleSets(sessions, exercises, ws, ws + 7 * DAY), [sessions, exercises, ws])
  const today = (new Date().getDay() + 6) % 7 // 0 = Monday
  const doneDays = new Set(sessions.filter((s) => s.start >= ws && s.logs.length).map((s) => (new Date(s.start).getDay() + 6) % 7))
  const isUpperDay = settings.upperDays.includes(today + 1)
  const last = sortedSessions(sessions).filter((s) => s.end).pop()
  const lastStats = last ? sessionStats(last, exercises, settings) : null
  const note = coachNote(sessions, exercises, settings)
  const active = sessions.find((s) => s.id === activeId)
  const activeSets = active?.logs.reduce((a, l) => a + l.sets.length, 0) ?? 0
  const planned = exercises.filter((e) => e.enabled).reduce((a, e) => a + e.sets, 0)
  const totalWeek = sessions.filter((s) => s.start >= ws).reduce((a, s) => a + s.logs.reduce((b, l) => b + l.sets.length, 0), 0)

  const dateLabel = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="pt-safe">
      <header className="px-5 pt-2">
        <p className="text-[15px] capitalize text-chalk-2">{dateLabel}</p>
        <h1 className="font-display mt-1 text-[64px] font-extrabold leading-[0.85] tracking-tight">
          {isUpperDay ? 'Upper A' : settings.cardioDays.includes(today + 1) ? 'Cardio' : 'Recupero'}
        </h1>
        <p className="mt-2 text-[15px] text-chalk-2">
          {isUpperDay
            ? `${exercises.filter((e) => e.enabled).length} esercizi, ${planned} serie, tutte a cedimento.`
            : `Oggi niente pesi${settings.cardioDays.includes(today + 1) ? ', solo cardio' : ''}. Il prossimo upper è ${nextUpper(today, settings.upperDays)}.`}
        </p>
      </header>

      {/* week strip */}
      <ol className="mt-5 grid grid-cols-7 gap-1.5 px-5" aria-label="Settimana">
        {DAYS.map((d, i) => {
          const upper = settings.upperDays.includes(i + 1)
          const done = doneDays.has(i)
          const isToday = i === today
          return (
            <li key={i} className={`flex flex-col items-center gap-1.5 rounded-xl py-2 ${isToday ? 'bg-steel-800' : ''}`} aria-label={`${DAY_NAMES[i]}: ${upper ? 'upper' : settings.cardioDays.includes(i + 1) ? 'cardio' : 'riposo'}${done ? ', fatto' : ''}`}>
              <span className={`text-[12px] font-semibold ${isToday ? 'text-chalk' : 'text-chalk-3'}`}>{d}</span>
              {upper ? (
                <span className={`grid size-7 place-items-center rounded-md ${done ? 'bg-volt text-volt-ink' : 'border-2 border-steel-600'}`}>
                  {done ? <Icon.check className="size-4" /> : <span className="font-display text-[13px] font-extrabold text-chalk-2">U</span>}
                </span>
              ) : settings.cardioDays.includes(i + 1) ? (
                <span className="grid size-7 place-items-center font-display text-[13px] font-extrabold text-ecc-hi/80">C</span>
              ) : (
                <span className="grid size-7 place-items-center">
                  <span className="h-[3px] w-4 rounded-full bg-steel-600" />
                </span>
              )}
            </li>
          )
        })}
      </ol>

      {/* body */}
      <section className="relative mt-4" aria-label="Volume della settimana sul corpo">
        <div className="h-[380px]">
          <Suspense fallback={<div className="grid h-full place-items-center text-chalk-3">Carico il modello…</div>}>
            <BodyScene sets={week} selected={sel} onSelect={setSel} />
          </Suspense>
        </div>
        <div className="pointer-events-none absolute left-5 top-2">
          <p className="font-display text-[44px] font-extrabold leading-none tnum">{totalWeek}</p>
          <p className="text-[13px] text-chalk-2">serie a cedimento<br />questa settimana</p>
        </div>
        <div className="absolute right-5 top-3 w-[120px]">
          <div className="h-2 rounded-full" style={{ background: 'linear-gradient(90deg,#2E4860,#F2C230)' }} />
          <div className="mt-1 flex justify-between text-[11px] text-chalk-3"><span>0</span><span>18+ serie</span></div>
        </div>
        {sel ? (
          <div className="fade-in absolute inset-x-5 bottom-2 flex items-center justify-between rounded-2xl border border-steel-600 bg-steel-850/95 px-4 py-3">
            <div>
              <p className="font-semibold">{MUSCLES.find((m) => m.id === sel)?.name}</p>
              <p className="text-[13px] text-chalk-2">{volumeNote(week[sel])}</p>
            </div>
            <p className="font-display text-[34px] font-extrabold tnum">{nf1(week[sel]).replace(',0', '')}</p>
          </div>
        ) : (
          <p className="absolute inset-x-0 bottom-3 text-center text-[13px] text-chalk-3">Tocca un muscolo per vedere le serie</p>
        )}
      </section>

      <div className="space-y-4 px-5">
        <PrimaryButton onClick={() => { startSession(); go('allena') }}>
          <Icon.bolt className="size-5" />
          {active ? `Riprendi l'allenamento (${activeSets} serie)` : 'Inizia allenamento'}
        </PrimaryButton>

        {note && (
          <div className={`flex gap-3 rounded-2xl border px-4 py-3.5 ${note.tone === 'warn' ? 'border-warn/50 bg-warn/8' : 'border-steel-700 bg-steel-850'}`}>
            <Icon.info className={`mt-0.5 size-5 shrink-0 ${note.tone === 'warn' ? 'text-warn' : note.tone === 'good' ? 'text-good' : 'text-chalk-3'}`} />
            <p className="text-[14.5px] leading-snug">{note.text}</p>
          </div>
        )}

        {last && lastStats && (
          <section className="rounded-2xl bg-steel-850 px-4 py-4" aria-label="Ultima seduta">
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold">Ultima seduta</h2>
              <span className="text-[13px] text-chalk-3">{new Date(last.start).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'short' })}</span>
            </div>
            <dl className="mt-3 grid grid-cols-4 gap-2">
              <Stat k="durata" v={`${Math.round(lastStats.dur)}′`} />
              <Stat k="serie" v={String(lastStats.sets)} />
              <Stat k="rep stimolanti" v={String(Math.round(lastStats.stim))} />
              <Stat k="discese ok" v={lastStats.tempo === null ? '—' : `${Math.round(lastStats.tempo * 100)}%`} />
            </dl>
          </section>
        )}

        {!sessions.length && (
          <section className="rounded-2xl border border-dashed border-steel-600 px-4 py-4 text-[14.5px] leading-snug text-chalk-2">
            <p className="font-semibold text-chalk">Le prime sedute servono a calibrare.</p>
            <p className="mt-1">Per ogni esercizio scegli un carico che ti porti a cedimento nel range indicato. Dalla seconda volta i carichi te li propongo io, e il modello qui sopra si colora con il volume della settimana.</p>
          </section>
        )}
      </div>
    </div>
  )
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dd className="font-display text-[28px] font-extrabold leading-none tnum">{v}</dd>
      <dt className="mt-1 text-[11.5px] leading-tight text-chalk-3">{k}</dt>
    </div>
  )
}

function volumeNote(v: number) {
  if (v === 0) return 'Ancora nessuna serie questa settimana.'
  if (v < 10) return 'Sotto la fascia produttiva (10–20).'
  if (v <= 20) return 'Dentro la fascia produttiva.'
  return 'Oltre 20: guarda che il recupero tenga.'
}

function nextUpper(today: number, days: number[]) {
  for (let k = 1; k <= 7; k++) {
    const d = ((today + k) % 7) + 1
    if (days.includes(d)) return k === 1 ? 'domani' : DAY_NAMES[d - 1]
  }
  return '—'
}
