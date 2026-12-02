import { useEffect, type ReactNode } from 'react'

export const Icon = {
  home: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9v11h14V9" /></svg>
  ),
  plates: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={p.className}><rect x="5" y="4" width="14" height="4" rx="1" /><rect x="5" y="10" width="14" height="4" rx="1" /><rect x="5" y="16" width="14" height="4" rx="1" /><path d="M12 2v2" /></svg>
  ),
  chart: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}><path d="M4 19h16" /><path d="m5 15 4-5 4 3 6-8" /></svg>
  ),
  gear: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={p.className}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></svg>
  ),
  phone: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={p.className}><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M10.5 18.5h3" /></svg>
  ),
  pencil: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}><path d="M4 20h4L19 9l-4-4L4 16v4Z" /></svg>
  ),
  x: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className={p.className}><path d="M6 6l12 12M18 6 6 18" /></svg>
  ),
  check: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={p.className}><path d="m5 12.5 4.5 4.5L19 7" /></svg>
  ),
  chevron: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}><path d="m9 6 6 6-6 6" /></svg>
  ),
  up: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}><path d="m6 14 6-6 6 6" /></svg>
  ),
  down: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}><path d="m6 10 6 6 6-6" /></svg>
  ),
  bolt: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="currentColor" className={p.className}><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" /></svg>
  ),
  trophy: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8" /></svg>
  ),
  info: (p: { className?: string }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={p.className}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
  ),
}

export function Sheet({ open, onClose, title, children, tall }: { open: boolean; onClose: () => void; title: string; children: ReactNode; tall?: boolean }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Chiudi" className="fade-in absolute inset-0 bg-steel-950/70 backdrop-blur-[2px]" onClick={onClose} />
      <div className={`sheet-in pb-safe relative w-full max-w-md rounded-t-[22px] border-t border-steel-600/60 bg-steel-850 px-5 pt-3 ${tall ? 'max-h-[92dvh]' : 'max-h-[85dvh]'} overflow-y-auto`}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-steel-600" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-[28px] font-extrabold leading-none">{title}</h2>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-full bg-steel-700 text-chalk-2" aria-label="Chiudi">
            <Icon.x className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Stepper({ label, value, onChange, step = 1, min = 0, max = 999, suffix, big }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string; big?: boolean }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 100) / 100)))
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-[15px] text-chalk-2">{label}</span>
      <div className="flex items-center gap-1">
        <button aria-label={`${label}: meno ${step}`} onClick={() => set(value - step)} className="grid size-11 place-items-center rounded-xl bg-steel-700 text-2xl leading-none active:bg-steel-600">−</button>
        <label className="relative">
          <span className="sr-only">{label}</span>
          <input
            inputMode="decimal"
            value={Number.isFinite(value) ? String(value).replace('.', ',') : ''}
            onChange={(e) => {
              const v = parseFloat(e.target.value.replace(',', '.'))
              if (!Number.isNaN(v)) set(v)
              else if (e.target.value === '') onChange(0)
            }}
            className={`tnum font-display w-[86px] bg-transparent text-center font-extrabold outline-none ${big ? 'text-[40px]' : 'text-[30px]'}`}
          />
          {suffix && <span className="pointer-events-none absolute -bottom-1.5 left-0 right-0 text-center text-[11px] text-chalk-3">{suffix}</span>}
        </label>
        <button aria-label={`${label}: più ${step}`} onClick={() => set(value + step)} className="grid size-11 place-items-center rounded-xl bg-steel-700 text-2xl leading-none active:bg-steel-600">+</button>
      </div>
    </div>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-steel-950/60 p-1">
      {options.map((o) => (
        <button
          key={o.v}
          role="radio"
          aria-checked={value === o.v}
          onClick={() => onChange(o.v)}
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${value === o.v ? 'bg-chalk text-steel-900' : 'text-chalk-2'}`}
        >
          {o.l}
        </button>
      ))}
    </div>
  )
}

export function PrimaryButton({ children, onClick, className = '', disabled }: { children: ReactNode; onClick?: () => void; className?: string; disabled?: boolean }) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={`flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-volt text-[17px] font-bold text-volt-ink shadow-[0_6px_0_0_#9C7A12] transition-transform active:translate-y-[3px] active:shadow-[0_3px_0_0_#9C7A12] disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  )
}

export function GhostButton({ children, onClick, className = '' }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button onClick={onClick} className={`flex h-12 items-center justify-center gap-2 rounded-xl border border-steel-600 px-4 text-[15px] font-semibold text-chalk active:bg-steel-700 ${className}`}>
      {children}
    </button>
  )
}

export function fmtDur(sec: number) {
  const s = Math.max(0, Math.round(sec))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

export const nf1 = (n: number) => n.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const nf2 = (n: number) => n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
