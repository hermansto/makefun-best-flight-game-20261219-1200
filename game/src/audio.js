// Procedural WebAudio: engine hum tied to throttle, ring chime,
// touchdown thud, stall warble. Starts only after a user gesture;
// every sound is synthesised here, no audio files, no network.
export function makeAudio() {
  let ctx = null, engineOsc = null, engineGain = null, propOsc = null;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    propOsc = ctx.createOscillator();
    propOsc.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter); propOsc.connect(filter);
    filter.connect(engineGain); engineGain.connect(ctx.destination);
    engineOsc.start(); propOsc.start();
  }
  function blip(freq, dur, type, vol, slideTo) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  }
  return {
    gesture: ensure,
    update(throttle, speed, stalled) {
      if (!ctx) return;
      const rpm = 38 + throttle * 74 + speed * 0.12;
      engineOsc.frequency.value = rpm;
      propOsc.frequency.value = rpm * 2.02;
      engineGain.gain.value = 0.015 + throttle * 0.05;
      if (stalled && Math.random() < 0.06) blip(880, 0.14, 'sine', 0.05, 660);
    },
    ring() { blip(784, 0.22, 'sine', 0.16); setTimeout(() => blip(1175, 0.3, 'sine', 0.16), 90); },
    thud(hard) { blip(hard ? 70 : 110, 0.35, 'sine', 0.3, 42); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.4, 'triangle', 0.18), i * 140)); },
  };
}
