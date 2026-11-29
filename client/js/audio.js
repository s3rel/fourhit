/* FourHit - ses (harici dosya yok, hepsi WebAudio ile uretilir) */
(function (root) {
  'use strict';
  let actx = null, muted = false, master = null;

  function ensure() {
    if (actx) return actx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    actx = new AC();
    master = actx.createGain();
    master.gain.value = 0.35;
    master.connect(actx.destination);
    return actx;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted) return;
    const a = ensure();
    if (!a) return;
    if (a.state === 'suspended') a.resume();
    const t0 = a.currentTime + (delay || 0);
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol) {
    if (muted) return;
    const a = ensure();
    if (!a) return;
    const n = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, n, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = a.createBufferSource();
    src.buffer = buf;
    const g = a.createGain();
    g.gain.value = vol || 0.15;
    const f = a.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1600;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }

  const SFX = {
    click: () => tone(620, 0.07, 'square', 0.18, 420),
    hover: () => tone(880, 0.04, 'sine', 0.06),
    drop:  () => { tone(300, 0.10, 'sine', 0.22, 150); noise(0.09, 0.12); },
    land:  () => { tone(140, 0.14, 'triangle', 0.28, 70); noise(0.07, 0.10); },
    tick:  () => tone(1100, 0.05, 'square', 0.10),
    win:   () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.26, 'triangle', 0.26, null, i * 0.09)); },
    lose:  () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.30, 'sawtooth', 0.18, null, i * 0.11)); },
    draw:  () => { [440, 440].forEach((f, i) => tone(f, 0.22, 'sine', 0.18, 330, i * 0.18)); },
    match: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.34, 'triangle', 0.28, null, i * 0.10)); },
    join:  () => { tone(660, 0.12, 'sine', 0.22, 990); tone(990, 0.16, 'sine', 0.20, null, 0.12); }
  };

  root.Sfx = {
    play(name) { const f = SFX[name]; if (f) try { f(); } catch (e) { /* ses kritik degil */ } },
    setMuted(v) { muted = !!v; if (master) master.gain.value = muted ? 0 : 0.35; },
    isMuted() { return muted; },
    unlock() { const a = ensure(); if (a && a.state === 'suspended') a.resume(); }
  };
})(typeof self !== 'undefined' ? self : this);
