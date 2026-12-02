import { useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { MODE_LABEL, type Exercise, type Mode } from '../lib/program'
import { coach } from '../lib/coach'
import { Icon, Segmented, Sheet, Stepper } from '../components/ui/kit'

const DAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']

export default function Settings() {
  const { settings, updateSettings, exercises, updateExercise, moveExercise, sessions, importData, resetAll } = useStore()
  const [edit, setEdit] = useState<Exercise | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)

  const exportData = () => {
    const data = JSON.stringify({ app: 'GymbrOpus', version: 1, exportedAt: new Date().toISOString(), exercises, sessions, settings }, null, 2)
    const blob = new Blob([data], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `gymbropus-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    setMsg('Backup esportato.')
  }

  const onImport = async (f: File) => {
    try {
      const d = JSON.parse(await f.text())
      if (d.app !== 'GymbrOpus' || !Array.isArray(d.sessions)) throw new Error('formato')
      importData(d)
      setMsg(`Backup importato: ${d.sessions.length} sedute.`)
    } catch {
      setMsg('Il file non è un backup di GymbrOpus.')
    }
  }

  const toggleDay = (key: 'upperDays' | 'cardioDays', day: number) => {
    const other = key === 'upperDays' ? 'cardioDays' : 'upperDays'
    const on = settings[key].includes(day)
    updateSettings({
      [key]: on ? settings[key].filter((x) => x !== day) : [...settings[key], day].sort(),
      [other]: settings[other].filter((x) => x !== day),
    } as Partial<typeof settings>)
  }

  return (
    <div className="pt-safe pb-4">
      <h1 className="font-display mt-2 px-5 text-[52px] font-extrabold leading-none">Impostazioni</h1>

      <Group title="Comandi durante la serie">
        <Segmented label="Tipo di comandi" value={settings.cue} onChange={(v) => { updateSettings({ cue: v }); coach.mode = v; coach.unlock(); v === 'voce' ? coach.say('Spingi, tieni, giù') : coach.up() }} options={[{ v: 'voce', l: 'Voce' }, { v: 'toni', l: 'Solo toni' }, { v: 'off', l: 'Muto' }]} />
        <div className="mt-2">
          <Stepper label="Discesa (negativa)" value={settings.eccTarget} onChange={(v) => updateSettings({ eccTarget: v })} min={1} max={8} suffix="secondi" />
          <Stepper label="Contrazione in alto" value={settings.holdTop} onChange={(v) => updateSettings({ holdTop: v })} min={0} max={5} suffix="secondi" />
          <Stepper label="Fine serie automatica" value={settings.autoEnd} onChange={(v) => updateSettings({ autoEnd: v })} min={3} max={20} suffix="s da fermo" />
        </div>
        <p className="mt-1 text-[12.5px] leading-snug text-chalk-3">Se l'iPhone è in silenzioso e non senti i toni, alza il volume con le cuffie collegate.</p>
      </Group>

      <Group title="Settimana">
        <p className="mb-2 text-[13px] text-chalk-3">Giorni upper</p>
        <DayPicker days={settings.upperDays} onToggle={(d) => toggleDay('upperDays', d)} tone="volt" />
        <p className="mb-2 mt-3 text-[13px] text-chalk-3">Giorni cardio (non tracciati)</p>
        <DayPicker days={settings.cardioDays} onToggle={(d) => toggleDay('cardioDays', d)} tone="ecc" />
        <div className="mt-3">
          <Stepper label="Peso corporeo" value={settings.bodyweight} onChange={(v) => updateSettings({ bodyweight: v })} step={0.5} min={30} max={250} suffix="kg" />
        </div>
        <p className="text-[12.5px] text-chalk-3">Serve per stimare la forza su trazioni, dips e flessioni.</p>
      </Group>

      <Group title="Esercizi della seduta">
        <ul className="divide-y divide-steel-700/60">
          {exercises.map((ex, i) => (
            <li key={ex.id} className={`flex items-center gap-2 py-2 ${ex.enabled ? '' : 'opacity-50'}`}>
              <div className="flex flex-col">
                <button onClick={() => moveExercise(ex.id, -1)} disabled={i === 0} className="grid size-7 place-items-center text-chalk-3 disabled:opacity-30" aria-label={`Sposta su ${ex.name}`}><Icon.up className="size-4" /></button>
                <button onClick={() => moveExercise(ex.id, 1)} disabled={i === exercises.length - 1} className="grid size-7 place-items-center text-chalk-3 disabled:opacity-30" aria-label={`Sposta giù ${ex.name}`}><Icon.down className="size-4" /></button>
              </div>
              <button onClick={() => setEdit(ex)} className="flex-1 text-left">
                <span className="block font-semibold">{ex.name}</span>
                <span className="text-[12.5px] text-chalk-3">{ex.sets} serie · {ex.repMin}–{ex.repMax} rep · {MODE_LABEL[ex.mode]}</span>
              </button>
              <Toggle on={ex.enabled} onChange={(v) => updateExercise(ex.id, { enabled: v })} label={`Includi ${ex.name}`} />
            </li>
          ))}
        </ul>
      </Group>

      <Group title="Dati">
        <p className="text-[13px] leading-snug text-chalk-3">I dati restano solo su questo telefono. Aggiungi l'app alla schermata Home (Condividi → Aggiungi alla schermata Home) così Safari non li cancella, e ogni tanto esporta un backup.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={exportData} className="h-11 rounded-xl bg-steel-700 text-[15px] font-semibold">Esporta backup</button>
          <button onClick={() => file.current?.click()} className="h-11 rounded-xl bg-steel-700 text-[15px] font-semibold">Importa backup</button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
        </div>
        {msg && <p className="mt-2 text-[13.5px] text-chalk-2" role="status">{msg}</p>}
        <button onClick={() => { if (confirm('Cancellare tutte le sedute e ripristinare il programma? Non si può annullare.')) { resetAll(); setMsg('Dati cancellati.') } }} className="mt-4 h-11 w-full rounded-xl border border-warn/50 text-[15px] font-semibold text-warn">Cancella tutti i dati</button>
      </Group>

      <p className="mt-6 px-5 text-center text-[12px] text-chalk-3">GymbrOpus · costruita da Claude Opus 5.5</p>

      {edit && <ExerciseEditor ex={exercises.find((e) => e.id === edit.id)!} onClose={() => setEdit(null)} onChange={(p) => updateExercise(edit.id, p)} />}
    </div>
  )
}

function ExerciseEditor({ ex, onClose, onChange }: { ex: Exercise; onClose: () => void; onChange: (p: Partial<Exercise>) => void }) {
  return (
    <Sheet open onClose={onClose} title={ex.name}>
      <Segmented<Mode> label="Attrezzo" value={ex.mode} onChange={(m) => onChange({ mode: m })} options={[{ v: 'stack', l: 'Pacco pesi' }, { v: 'free', l: 'Pesi liberi' }, { v: 'body', l: 'Corpo libero' }]} />
      <p className="mt-1.5 text-[12.5px] text-chalk-3">Solo col pacco pesi il telefono può tracciare la serie.</p>
      <div className="mt-2">
        <Stepper label="Serie" value={ex.sets} onChange={(v) => onChange({ sets: v })} min={1} max={8} />
        <Stepper label="Rep minime" value={ex.repMin} onChange={(v) => onChange({ repMin: Math.min(v, ex.repMax) })} min={1} max={50} />
        <Stepper label="Rep massime" value={ex.repMax} onChange={(v) => onChange({ repMax: Math.max(v, ex.repMin) })} min={1} max={60} />
        <Stepper label="Incremento" value={ex.step} onChange={(v) => onChange({ step: v })} step={0.5} min={0.5} max={20} suffix="kg" />
        <Stepper label="Recupero" value={ex.rest} onChange={(v) => onChange({ rest: v })} step={15} min={30} max={600} suffix="secondi" />
      </div>
      <div className="h-4" />
    </Sheet>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mx-4 mt-4 rounded-2xl bg-steel-850 px-4 py-4">
      <h2 className="mb-3 text-[17px] font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-volt' : 'bg-steel-600'}`}>
      <span className={`absolute top-0.5 size-6 rounded-full bg-chalk shadow transition-transform ${on ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
    </button>
  )
}

function DayPicker({ days, onToggle, tone }: { days: number[]; onToggle: (d: number) => void; tone: 'volt' | 'ecc' }) {
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {DAYS.map((l, i) => {
        const on = days.includes(i + 1)
        return (
          <button key={l} onClick={() => onToggle(i + 1)} aria-pressed={on} className={`h-10 rounded-lg text-[13px] font-semibold ${on ? (tone === 'volt' ? 'bg-volt text-volt-ink' : 'bg-ecc text-steel-950') : 'bg-steel-800 text-chalk-3'}`}>
            {l}
          </button>
        )
      })}
    </div>
  )
}
