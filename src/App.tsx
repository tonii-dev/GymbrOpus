import { lazy, Suspense, useEffect, useState } from 'react'
import { Icon } from './components/ui/kit'
import Home from './screens/Home'
import Workout from './screens/Workout'
import Progress from './screens/Progress'
import Settings from './screens/Settings'
import { useStore } from './lib/store'
import { coach } from './lib/coach'

const LiveSet = lazy(() => import('./screens/LiveSet'))

export type Tab = 'oggi' | 'allena' | 'progressi' | 'impostazioni'
export interface LiveRequest { exId: string; weight: number }

export default function App() {
  const active = useStore((s) => s.activeId)
  const cue = useStore((s) => s.settings.cue)
  const [tab, setTab] = useState<Tab>(active ? 'allena' : 'oggi')
  const [live, setLive] = useState<LiveRequest | null>(null)

  useEffect(() => { coach.mode = cue }, [cue])
  useEffect(() => { window.scrollTo(0, 0) }, [tab])

  const tabs: { id: Tab; label: string; icon: keyof typeof Icon }[] = [
    { id: 'oggi', label: 'Oggi', icon: 'home' },
    { id: 'allena', label: 'Allenamento', icon: 'plates' },
    { id: 'progressi', label: 'Progressi', icon: 'chart' },
    { id: 'impostazioni', label: 'Impostazioni', icon: 'gear' },
  ]

  return (
    <div className="mx-auto min-h-full max-w-md bg-steel-900 shadow-[0_0_0_1px_#1C2F40]">
      <main className="pb-28">
        {tab === 'oggi' && <Home go={setTab} />}
        {tab === 'allena' && <Workout onLive={setLive} go={setTab} />}
        {tab === 'progressi' && <Progress />}
        {tab === 'impostazioni' && <Settings />}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-steel-700/70 bg-steel-900/92 backdrop-blur-md" aria-label="Sezioni">
        <ul className="grid grid-cols-4">
          {tabs.map((t) => {
            const I = Icon[t.icon]
            const on = tab === t.id
            return (
              <li key={t.id}>
                <button onClick={() => setTab(t.id)} aria-current={on ? 'page' : undefined} className={`relative flex w-full flex-col items-center gap-1 pb-1 pt-2.5 text-[11px] font-semibold ${on ? 'text-chalk' : 'text-chalk-3'}`}>
                  {on && <span className="absolute top-0 h-[3px] w-8 rounded-b bg-volt" />}
                  <I className="size-[22px]" />
                  {t.label}
                  {t.id === 'allena' && active && !on && <span className="absolute right-[30%] top-2 size-2 rounded-full bg-volt" aria-label="in corso" />}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {live && (
        <Suspense fallback={<div className="fixed inset-0 z-[60] bg-steel-950" />}>
          <LiveSet req={live} onClose={() => setLive(null)} />
        </Suspense>
      )}
    </div>
  )
}
