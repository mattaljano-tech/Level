/**
 * Korta pip via Web Audio – för vilotimern och intervaller.
 * iPhone kan inte vibrera från webbappar, så ljudet är signalen där.
 * Ljudet blandas med musik (Spotify fortsätter spela). Telefonens ljudlös-läge kan stänga av det.
 */

let ctx: AudioContext | null = null

/** Måste skapas/låsas upp av en användarhandling (iOS) – anropas vid första trycket i appen */
export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return
      ctx = new AC()
    }
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    ctx = null
  }
}

/** Ett eller flera korta pip. Tyst om ljudet inte gått att låsa upp. */
export function beep(pattern: { hz: number; ms: number }[] = [{ hz: 880, ms: 140 }, { hz: 1175, ms: 200 }]) {
  if (!ctx) return
  try {
    if (ctx.state === 'suspended') void ctx.resume()
    let t = ctx.currentTime + 0.02
    for (const p of pattern) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = p.hz
      // Mjuk in- och uttoning, så att det inte klickar
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + p.ms / 1000)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + p.ms / 1000 + 0.02)
      t += p.ms / 1000 + 0.06
    }
  } catch {
    /* ljud är en bonus – aldrig ett fel */
  }
}

/** Lås upp ljudet vid första tryck var som helst i appen */
export function installAudioUnlock() {
  const once = () => {
    unlockAudio()
    window.removeEventListener('pointerdown', once)
    window.removeEventListener('keydown', once)
  }
  window.addEventListener('pointerdown', once)
  window.addEventListener('keydown', once)
}
