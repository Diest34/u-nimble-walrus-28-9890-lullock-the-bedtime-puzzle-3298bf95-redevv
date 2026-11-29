// Sound, all synthesised with WebAudio — no audio files, no network. A low
// two-tone pad hums underneath everything, and a settled ring answers with
// one soft chime that rings out for seconds. Nothing here is loud: the pad
// starts at a whisper, and hush() in the world turns it down further as the
// sky dims. Audio only starts after the player's first gesture.

import { HUSH } from './config.js';

export function createAudio() {
  let context = null;
  let padGain = null;
  let muted = false;
  let started = false;

  /** Build the audio graph on the first gesture; safe to call twice. */
  function ensure() {
    if (started) {
      if (context && context.state === 'suspended') void context.resume();
      return true;
    }
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      context = new AudioContextClass();
      padGain = context.createGain();
      padGain.gain.value = 0;
      padGain.connect(context.destination);
      // Two low sines, a fifth apart, breathing slowly through a lowpass.
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.connect(padGain);
      for (const [frequency, gain] of [[110, 0.5], [164.81, 0.32], [220, 0.18]]) {
        const oscillator = context.createOscillator();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        const voice = context.createGain();
        voice.gain.value = gain;
        oscillator.connect(voice);
        voice.connect(filter);
        oscillator.start();
      }
      const lfo = context.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.07;
      const lfoGain = context.createGain();
      lfoGain.gain.value = 0.25;
      lfo.connect(lfoGain);
      lfoGain.connect(padGain.gain);
      lfo.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  /** Follow the world's hush: 1 is the full whisper, 0 is silence. */
  function setHush(amount) {
    if (!started || !padGain) return;
    const target = muted ? 0 : HUSH.padGain * amount;
    padGain.gain.setTargetAtTime(target, context.currentTime, 1.2);
  }

  /** One soft chime: a sine and its fifth, fading over four slow seconds. */
  function chime(frequency) {
    if (!started || muted) return;
    const now = context.currentTime;
    for (const [partial, gain] of [[1, 0.16], [1.5, 0.07], [2, 0.04]]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency * partial;
      const voice = context.createGain();
      voice.gain.setValueAtTime(0, now);
      voice.gain.linearRampToValueAtTime(gain, now + 0.03);
      voice.gain.exponentialRampToValueAtTime(0.0001, now + 4);
      oscillator.connect(voice);
      voice.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + 4.2);
    }
  }

  /** The tiny tick of a ring stepping into place: barely there. */
  function tick() {
    if (!started || muted) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.value = 660;
    const voice = context.createGain();
    voice.gain.setValueAtTime(0.05, now);
    voice.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    oscillator.connect(voice);
    voice.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.4);
  }

  function setMuted(value) {
    muted = value;
    if (started && padGain) {
      padGain.gain.setTargetAtTime(muted ? 0 : HUSH.padGain, context.currentTime, 0.4);
    }
  }

  return { ensure, setHush, chime, tick, setMuted, isMuted: () => muted };
}
