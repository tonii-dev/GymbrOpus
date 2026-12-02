import type { CueMode } from './store'

/** Audio coach: short tones for phases + Italian voice. Must be unlocked by a tap on iOS. */
class Coach {
  private ctx: AudioContext | null = null
  private voice: SpeechSynthesisVoice | null = null
  mode: CueMode = 'voce'

  unlock() {
    try {
      // let audio play even with the ring/silent switch on (Safari 17+)
      const nav = navigator as Navigator & { audioSession?: { type: string } }
      if (nav.audioSession) nav.audioSession.type = 'playback'
    } catch { /* ignore */ }
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (AC) this.ctx = new AC()
    }
    this.ctx?.resume().catch(() => {})
    this.tone(880, 0.001, 0.0001) // silent primer
    if ('speechSynthesis' in window) {
      const pick = () => {
        const vs = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('it'))
        this.voice = vs.find((v) => /alice|federica|luca|enhanced|premium/i.test(v.name)) ?? vs[0] ?? null
      }
      pick()
      speechSynthesis.onvoiceschanged = pick
      const u = new SpeechSynthesisUtterance(' ')
      u.volume = 0
      speechSynthesis.speak(u)
    }
  }

  tone(freq: number, dur = 0.12, gain = 0.25, type: OscillatorType = 'sine', when = 0) {
    if (!this.ctx || this.mode === 'off') return
    const t = this.ctx.currentTime + when
    const o = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(this.ctx.destination)
    o.start(t)
    o.stop(t + dur + 0.02)
  }

  say(text: string, rate = 1.15) {
    if (this.mode !== 'voce' || !('speechSynthesis' in window)) return
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'it-IT'
    if (this.voice) u.voice = this.voice
    u.rate = rate
    speechSynthesis.speak(u)
  }

  /** go up — explode */
  up() {
    this.tone(660, 0.08, 0.3, 'square')
    this.tone(990, 0.12, 0.3, 'square', 0.07)
    if (this.mode === 'voce') this.say('su!', 1.4)
  }
  /** start the controlled descent */
  down() {
    this.tone(520, 0.14, 0.25, 'triangle')
    if (this.mode === 'voce') this.say('giù', 1.1)
  }
  tick() { this.tone(1200, 0.03, 0.12, 'sine') }
  count(n: number) {
    if (this.mode === 'voce') this.say(String(n), 1.3)
    else this.tone(1320, 0.06, 0.25, 'sine')
  }
  warn(text: string) {
    this.tone(220, 0.18, 0.3, 'sawtooth')
    if (this.mode === 'voce') setTimeout(() => this.say(text), 150)
  }
  done() {
    ;[523, 659, 784].forEach((f, i) => this.tone(f, 0.16, 0.25, 'triangle', i * 0.11))
  }
}

export const coach = new Coach()
