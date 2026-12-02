import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { DEFAULT_EXERCISES, type Exercise } from './program'

export interface RepLog {
  con: number
  ecc: number | null
  hold: number | null
  rom: number
  mcv: number
  peak: number
  partial: boolean
}

export interface SetLog {
  id: string
  weight: number // kg (added load for body exercises)
  reps: number
  partials: number
  tracked: boolean
  repData?: RepLog[]
  at: number
}

export interface ExerciseLog { exId: string; sets: SetLog[] }

export interface Session {
  id: string
  start: number
  end?: number
  logs: ExerciseLog[]
}

export type CueMode = 'voce' | 'toni' | 'off'

export interface Settings {
  cue: CueMode
  eccTarget: number
  holdTop: number
  autoEnd: number
  bodyweight: number
  upperDays: number[] // 1 = lunedì … 7 = domenica
  cardioDays: number[]
}

export const DEFAULT_SETTINGS: Settings = {
  cue: 'voce',
  eccTarget: 3,
  holdTop: 1,
  autoEnd: 5,
  bodyweight: 75,
  upperDays: [1, 3, 5],
  cardioDays: [2, 4],
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

interface State {
  exercises: Exercise[]
  sessions: Session[]
  activeId: string | null
  settings: Settings
  startSession: () => string
  logSet: (exId: string, set: Omit<SetLog, 'id' | 'at'>) => void
  removeSet: (exId: string, setId: string) => void
  finishSession: () => void
  discardSession: () => void
  deleteSession: (id: string) => void
  updateExercise: (id: string, patch: Partial<Exercise>) => void
  moveExercise: (id: string, dir: -1 | 1) => void
  updateSettings: (patch: Partial<Settings>) => void
  importData: (data: { exercises?: Exercise[]; sessions?: Session[]; settings?: Settings }) => void
  resetAll: () => void
}

const safeStorage = createJSONStorage(() => {
  try {
    const k = '__t'
    localStorage.setItem(k, '1')
    localStorage.removeItem(k)
    return localStorage
  } catch {
    const mem = new Map<string, string>()
    return {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    }
  }
})

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      exercises: DEFAULT_EXERCISES,
      sessions: [],
      activeId: null,
      settings: DEFAULT_SETTINGS,

      startSession: () => {
        const cur = get().activeId
        if (cur) return cur
        const s: Session = { id: uid(), start: Date.now(), logs: [] }
        set({ sessions: [...get().sessions, s], activeId: s.id })
        return s.id
      },

      logSet: (exId, data) => {
        const id = get().activeId ?? get().startSession()
        set({
          sessions: get().sessions.map((s) => {
            if (s.id !== id) return s
            const logs = s.logs.some((l) => l.exId === exId) ? s.logs : [...s.logs, { exId, sets: [] }]
            return {
              ...s,
              logs: logs.map((l) => (l.exId === exId ? { ...l, sets: [...l.sets, { ...data, id: uid(), at: Date.now() }] } : l)),
            }
          }),
        })
      },

      removeSet: (exId, setId) => {
        const id = get().activeId
        set({
          sessions: get().sessions.map((s) =>
            s.id !== id ? s : { ...s, logs: s.logs.map((l) => (l.exId === exId ? { ...l, sets: l.sets.filter((x) => x.id !== setId) } : l)).filter((l) => l.sets.length) },
          ),
        })
      },

      finishSession: () => {
        const id = get().activeId
        set({
          sessions: get()
            .sessions.map((s) => (s.id === id ? { ...s, end: Date.now() } : s))
            .filter((s) => s.id !== id || s.logs.length > 0),
          activeId: null,
        })
      },

      discardSession: () => {
        const id = get().activeId
        set({ sessions: get().sessions.filter((s) => s.id !== id), activeId: null })
      },

      deleteSession: (sid) => set({ sessions: get().sessions.filter((s) => s.id !== sid), activeId: get().activeId === sid ? null : get().activeId }),

      updateExercise: (id, patch) => set({ exercises: get().exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) }),

      moveExercise: (id, dir) => {
        const list = [...get().exercises]
        const i = list.findIndex((e) => e.id === id)
        const j = i + dir
        if (i < 0 || j < 0 || j >= list.length) return
        ;[list[i], list[j]] = [list[j], list[i]]
        set({ exercises: list })
      },

      updateSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),

      importData: (d) =>
        set({
          exercises: d.exercises ?? get().exercises,
          sessions: d.sessions ?? get().sessions,
          settings: { ...DEFAULT_SETTINGS, ...(d.settings ?? get().settings) },
          activeId: null,
        }),

      resetAll: () => set({ exercises: DEFAULT_EXERCISES, sessions: [], activeId: null, settings: DEFAULT_SETTINGS }),
    }),
    {
      name: 'gymbropus-v1',
      storage: safeStorage,
      version: 1,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>
        // keep new default exercises if the program grows in a future version
        const ex = p.exercises ?? current.exercises
        const missing = DEFAULT_EXERCISES.filter((d) => !ex.some((e) => e.id === d.id))
        return { ...current, ...p, exercises: [...ex, ...missing], settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) } }
      },
    },
  ),
)

export const useActiveSession = () => useStore((s) => s.sessions.find((x) => x.id === s.activeId) ?? null)
