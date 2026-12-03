// Synthesized WebAudio sound effects — no audio files, no network.
// Everything is guarded: no context exists until the first user gesture,
// and every call is a no-op (never a throw) when audio is unavailable.

export function createAudio() {
  let ctx = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  // Create the context and the always-on engine/skid voices. Call from a
  // user gesture (keydown / click) so the browser allows audio.
  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineOsc1.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc1.start();
      engineOsc2.start();
      // Skid: looped white noise through a band-pass filter.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 800;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(skidGain);
      skidGain.connect(ctx.destination);
      noise.start();
    } catch {
      ctx = null;
    }
  }

  // Engine hum follows the speed ratio (0..1); silent when not racing.
  function engine(ratio, active) {
    if (!ctx || !engineOsc1 || !engineGain) return;
    try {
      const freq = 55 + ratio * 175;
      const t = ctx.currentTime;
      engineOsc1.frequency.setTargetAtTime(freq, t, 0.05);
      engineOsc2.frequency.setTargetAtTime(freq * 0.5, t, 0.05);
      engineGain.gain.setTargetAtTime(active && !muted ? 0.05 + ratio * 0.05 : 0, t, 0.08);
    } catch { /* audio is best-effort */ }
  }

  function skid(on) {
    if (!ctx || !skidGain) return;
    try {
      skidGain.gain.setTargetAtTime(on && !muted ? 0.04 : 0, ctx.currentTime, 0.05);
    } catch { /* audio is best-effort */ }
  }

  function tone(freq, startAt, dur, vol = 0.12) {
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + startAt;
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch { /* audio is best-effort */ }
  }

  return {
    ensure,
    engine,
    skid,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (!muted) ensure();
      if (ctx && engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      if (ctx && skidGain) skidGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      return muted;
    },
    // Countdown beep: low for 3-2-1, high for GO.
    count(final) { tone(final ? 880 : 440, 0, 0.18); },
    lap() { tone(660, 0, 0.12); tone(990, 0.12, 0.2); },
    boost() { tone(520, 0, 0.08); tone(780, 0.08, 0.08); tone(1040, 0.16, 0.14); },
    finish() {
      tone(523, 0, 0.15);
      tone(659, 0.15, 0.15);
      tone(784, 0.3, 0.15);
      tone(1047, 0.45, 0.35);
    },
  };
}
