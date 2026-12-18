"use strict";
/* ရွှေဉာဏ်စမ်း Live Show — TV game-show BGM (WebAudio synthesis, no audio file)
   Cue များ: opening/lobby theme · lights-out hit+suspense · host fanfare+cheer ·
   zoom-out theme · question suspense+ticks+drumroll · reveal sting+cheer /
   wrong buzzer · sad-wah exit · regroup/next-round theme.
   User gesture (join tap) ပြီးမှသာ စသည်။ Mute ကို SQ.state.sound နှင့် ချိတ်ထားသည်။ */
(function () {
  let ctx = null, master = null, verb = null, noiseBuf = null;
  let lobbyTimer = null, tickTimers = [];
  const enabled = () => !(window.SQ && SQ.state && SQ.state.sound === false);

  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume().catch(() => {}); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { return false; }
    master = ctx.createGain(); master.gain.value = 0.5;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5;
    master.connect(comp); comp.connect(ctx.destination);
    // hall reverb (generated impulse)
    verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.9);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
        last = last * 0.72 + w * 0.28; // lowpass-ish decay
        d[i] = last * 1.6;
      }
    }
    verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.32;
    verb.connect(wet); wet.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    return true;
  }
  const now = () => ctx.currentTime;
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);

  function out(node, pan, send) {
    let dest = master;
    if (ctx.createStereoPanner && pan) {
      const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p); dest = p;
    }
    dest.connect(master);
    if (send) { const g = ctx.createGain(); g.gain.value = send; dest.connect(g); g.connect(verb); }
  }
  function env(g, t, peak, a, d, sustain) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    if (sustain != null) g.gain.exponentialRampToValueAtTime(Math.max(peak * sustain, 0.0002), t + a + d);
    else g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  /* ensemble brass: 3 detuned saws + lowpass + vibrato */
  function brass(m, t, dur, amp, pan) {
    const g = ctx.createGain(); const f = ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = 3400; f.Q.value = 0.4;
    f.connect(g); out(g, pan || 0, 0.5);
    env(g, t, amp || 0.10, 0.045, dur, 0.55);
    g.gain.setTargetAtTime(0.0001, t + dur - 0.07, 0.03);
    [-6, 0, 6].forEach(det => {
      const o = ctx.createOscillator(); o.type = "sawtooth";
      o.frequency.value = mf(m); o.detune.value = det;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5.4;
      const lg = ctx.createGain(); lg.gain.value = 0;
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(7, t + Math.min(dur, 0.5));
      lfo.connect(lg); lg.connect(o.detune);
      o.connect(f); o.start(t); o.stop(t + dur + 0.1);
      lfo.start(t); lfo.stop(t + dur + 0.1);
    });
  }
  function strings(m, t, dur, amp, pan) {
    const g = ctx.createGain(); const f = ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = 4200;
    f.connect(g); out(g, pan || 0, 0.65);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp || 0.035, t + Math.min(0.25, dur / 3));
    g.gain.setTargetAtTime(0.0001, t + dur - 0.12, 0.06);
    [-9, -3, 3, 9].forEach(det => {
      const o = ctx.createOscillator(); o.type = "sawtooth";
      o.frequency.value = mf(m); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.15);
    });
  }
  function epiano(m, t, dur, amp, pan) {
    const car = ctx.createOscillator(); car.frequency.value = mf(m);
    const mod = ctx.createOscillator(); mod.frequency.value = mf(m) * 2;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(mf(m) * 1.6, t);
    mg.gain.exponentialRampToValueAtTime(1, t + 0.28);
    mod.connect(mg); mg.connect(car.frequency);
    const g = ctx.createGain(); car.connect(g); out(g, pan || 0, 0.35);
    env(g, t, amp || 0.09, 0.006, dur || 0.45);
    car.start(t); mod.start(t); car.stop(t + (dur || 0.45) + 0.05); mod.stop(t + 0.35);
  }
  function bell(m, t, dur, amp, pan) {
    [[1, 1], [2.76, 0.5], [5.4, 0.22]].forEach(([mult, g0]) => {
      const o = ctx.createOscillator(); o.frequency.value = mf(m) * mult;
      const g = ctx.createGain(); o.connect(g); out(g, pan || 0, 0.55);
      env(g, t, (amp || 0.08) * g0, 0.004, dur || 0.8);
      o.start(t); o.stop(t + (dur || 0.8) + 0.05);
    });
  }
  function piano(m, t, dur, amp) {
    [1, 2, 3, 4].forEach(k => {
      const o = ctx.createOscillator(); o.frequency.value = mf(m) * k;
      const g = ctx.createGain(); o.connect(g); out(g, 0.15, 0.5);
      env(g, t, (amp || 0.11) / k, 0.004, (dur || 0.9) / (0.7 + k * 0.45));
      o.start(t); o.stop(t + (dur || 0.9) + 0.05);
    });
  }
  function bass(m, t, dur, amp) {
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = mf(m);
    const o2 = ctx.createOscillator(); o2.type = "triangle"; o2.frequency.value = mf(m) * 2;
    const g = ctx.createGain(); const g2 = ctx.createGain(); g2.gain.value = 0.35;
    o.connect(g); o2.connect(g2); g2.connect(g); out(g, 0, 0.05);
    env(g, t, amp || 0.26, 0.006, dur || 0.24);
    o.start(t); o2.start(t); o.stop(t + (dur || 0.24) + 0.05); o2.stop(t + (dur || 0.24) + 0.05);
  }
  function noise(t, dur, amp, type, freq, q, pan, send) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    src.loop = true; src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
    const g = ctx.createGain();
    src.connect(f); f.connect(g); out(g, pan || 0, send || 0.25);
    env(g, t, amp, 0.004, dur);
    src.start(t, Math.random() * 1.2); src.stop(t + dur + 0.05);
  }
  function kick(t, amp) {
    const o = ctx.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.16);
    const g = ctx.createGain(); o.connect(g); out(g, 0, 0.04);
    env(g, t, amp || 0.55, 0.003, 0.24);
    o.start(t); o.stop(t + 0.3);
    noise(t, 0.03, 0.10, "bandpass", 3800, 0.8, 0, 0.05);
  }
  function snare(t, amp, pan) {
    noise(t, 0.18, amp || 0.26, "bandpass", 3200, 0.55, pan || 0, 0.35);
    const o = ctx.createOscillator(); o.frequency.value = 196;
    const g = ctx.createGain(); o.connect(g); out(g, pan || 0, 0.2);
    env(g, t, (amp || 0.26) * 0.55, 0.003, 0.09);
    o.start(t); o.stop(t + 0.14);
  }
  function hat(t, amp, open_) { noise(t, open_ ? 0.3 : 0.055, amp || 0.07, "highpass", 7200, 0.7, Math.random() * 0.5 - 0.25, 0.12); }
  function crash(t, amp) { noise(t, 1.5, amp || 0.18, "highpass", 4600, 0.5, 0, 0.4); }
  function timpani(t, amp, m) {
    [1, 1.5, 2.02].forEach((mult, i) => {
      const o = ctx.createOscillator(); o.frequency.value = mf(m || 38) * mult;
      const g = ctx.createGain(); o.connect(g); out(g, 0, 0.55);
      env(g, t, (amp || 0.42) * [1, 0.45, 0.2][i], 0.005, 0.85);
      o.start(t); o.stop(t + 0.95);
    });
  }
  function clap(t, amp, pan) {
    for (let k = 0; k < 4; k++) noise(t + k * 0.016, 0.16, (amp || 0.14) * (0.55 + 0.2 * k), "bandpass", 1700, 0.9, pan || 0, 0.45);
  }
  function cheer(t, dur, amp) {
    // crowd bed with voice-like wobble + claps + whistles
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1100; f.Q.value = 0.45;
    const g = ctx.createGain();
    const lfo = ctx.createOscillator(); lfo.frequency.value = 3.1;
    const lg = ctx.createGain(); lg.gain.value = (amp || 0.10) * 0.35;
    lfo.connect(lg); lg.connect(g.gain);
    src.connect(f); f.connect(g); out(g, 0, 0.55);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp || 0.10, t + 0.3);
    g.gain.setTargetAtTime(0.0001, t + dur - 0.35, 0.16);
    src.start(t, Math.random()); src.stop(t + dur + 0.1);
    lfo.start(t); lfo.stop(t + dur + 0.1);
    let tt = t + 0.05;
    while (tt < t + dur - 0.12) { clap(tt, (amp || 0.10) * (0.8 + Math.random() * 0.9), Math.random() * 1.7 - 0.85); tt += 0.04 + Math.random() * 0.07; }
    for (let i = 0; i < Math.floor(dur * 3); i++) {
      const ws = t + 0.15 + Math.random() * Math.max(0.2, dur - 0.5);
      const o = ctx.createOscillator(); const f0 = 1900 + Math.random() * 700;
      o.frequency.setValueAtTime(f0, ws);
      o.frequency.linearRampToValueAtTime(f0 + 320, ws + 0.14);
      o.frequency.linearRampToValueAtTime(f0 - 120, ws + 0.3);
      const wg = ctx.createGain(); o.connect(wg); out(wg, Math.random() * 1.4 - 0.7, 0.55);
      wg.gain.setValueAtTime(0.0001, ws);
      wg.gain.exponentialRampToValueAtTime(0.026, ws + 0.06);
      wg.gain.exponentialRampToValueAtTime(0.0001, ws + 0.32);
      o.start(ws); o.stop(ws + 0.36);
    }
  }
  function whoosh(t, dur, amp) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 1.1;
    f.frequency.setValueAtTime(320, t);
    f.frequency.exponentialRampToValueAtTime(6500, t + dur);
    const g = ctx.createGain(); src.connect(f); f.connect(g); out(g, 0, 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp || 0.14, t + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  function harpGliss(t, m0, m1, amp) {
    const ms = [];
    for (let m = m0; m <= m1; m += 2) ms.push(m);
    ms.forEach((m, i) => bell(m, t + i * 0.042, 0.75, amp || 0.065, -0.55 + i / ms.length * 1.1));
  }
  function buzzer(t, amp) {
    const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = 138;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1300;
    const g = ctx.createGain(); o.connect(f); f.connect(g); out(g, 0.35, 0.2);
    env(g, t, amp || 0.11, 0.006, 0.55, 0.7);
    g.gain.setTargetAtTime(0.0001, t + 0.5, 0.04);
    o.start(t); o.stop(t + 0.65);
  }
  function wah(m, t, dur, amp) {
    const o = ctx.createOscillator(); o.type = "sawtooth";
    o.frequency.setValueAtTime(mf(m), t);
    o.frequency.exponentialRampToValueAtTime(mf(m) * 0.915, t + (dur || 0.46) * 0.8);
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1700;
    const g = ctx.createGain(); o.connect(f); f.connect(g); out(g, 0.3, 0.4);
    env(g, t, amp || 0.13, 0.05, dur || 0.46, 0.6);
    g.gain.setTargetAtTime(0.0001, t + (dur || 0.46) - 0.06, 0.03);
    o.start(t); o.stop(t + (dur || 0.46) + 0.08);
  }

  /* D major TV theme band — 120bpm, bar = 2s */
  const CH = [[50, [62, 66, 69]], [47, [59, 62, 66]], [43, [55, 59, 62]], [45, [57, 61, 64]]];
  const THEME = [74, 0, 78, 81, 83, 0, 81, 78, 76, 0, 78, 81, 86, 0, 83, 81];
  function band(t0, bars, energy, theme, chordOff) {
    energy = energy || 1;
    for (let bar = 0; bar < bars; bar++) {
      const [root, chord] = CH[(bar + (chordOff || 0)) % 4];
      const bt = t0 + bar * 2;
      for (let beat = 0; beat < 4; beat++) {
        kick(bt + beat * 0.5, 0.5 * energy);
        if (beat === 1 || beat === 3) {
          snare(bt + beat * 0.5, 0.28 * energy);
          clap(bt + beat * 0.5, 0.09 * energy, -0.4);
          clap(bt + beat * 0.5, 0.09 * energy, 0.4);
        }
      }
      for (let s = 0; s < 16; s++) hat(bt + s * 0.125, (s % 2 ? 0.04 : 0.068) * energy, s === 14);
      [[0, 0], [3, 0], [6, 12], [8, 0], [11, 7], [14, 12]].forEach(([step, off]) =>
        bass(root - 12 + off, bt + step * 0.125, 0.22, 0.28 * energy));
      for (let e = 0; e < 8; e += 2) chord.forEach(m =>
        epiano(m + 12, bt + e * 0.25, 0.42, 0.05 * energy, -0.3 + (m - chord[0]) / 30));
      chord.forEach(m => strings(m + 12, bt, 2.0, 0.03 * energy, (m - 62) / 35));
    }
    if (theme) theme.forEach((m, i) => {
      if (!m) return;
      brass(m, t0 + i * 0.25, 0.46, 0.105 * energy, 0.05);
      brass(m - 12, t0 + i * 0.25, 0.46, 0.055 * energy, -0.12);
    });
  }
  function stopLoops() {
    if (lobbyTimer) { clearInterval(lobbyTimer); lobbyTimer = null; }
    tickTimers.forEach(clearTimeout); tickTimers = [];
  }
  const guard = fn => function () {
    if (!enabled()) { stopLoops(); return; }
    if (!ensure()) return;
    fn.apply(null, arguments);
  };

  window.SQBgm = {
    unlock: guard(function () {}),
    setMuted(muted) { if (muted) stopLoops(); if (master) master.gain.value = muted ? 0 : 0.5; },
    /* opening titles + lobby groove loop */
    opening: guard(function () {
      stopLoops();
      const t = now() + 0.05;
      whoosh(t, 0.6, 0.13); crash(t + 0.04, 0.14); timpani(t + 0.04, 0.38);
      band(t, 2, 0.98, THEME, 0);
      harpGliss(t + 3.3, 78, 98, 0.055);
      let bar = 0;
      const loop = () => {
        if (!enabled()) { stopLoops(); return; }
        band(now() + 0.06, 1, 0.62, bar % 4 === 0 ? THEME.slice(0, 8) : null, bar % 4);
        bar++;
      };
      lobbyTimer = setInterval(loop, 2000);
      tickTimers.push(setTimeout(loop, 4050));
    }),
    lobbyGroove: guard(function () {
      if (lobbyTimer) return;
      let bar = 0;
      const loop = () => {
        if (!enabled()) { stopLoops(); return; }
        band(now() + 0.06, 1, 0.58, null, bar % 4); bar++;
      };
      loop(); lobbyTimer = setInterval(loop, 2000);
    }),
    /* lights out -> host fanfare + cheer (match start) */
    lightsOutFanfare: guard(function () {
      stopLoops();
      const t = now() + 0.05;
      timpani(t, 0.58, 36); crash(t, 0.16);
      [45, 52, 57].forEach(m => brass(m, t, 0.95, 0.085));
      bass(33, t + 0.05, 1.1, 0.32);
      for (let i = 0; i < 16; i++) strings(i % 2 ? 71 : 70, t + 0.15 + i * 0.065, 0.1, 0.028, -0.35 + (i % 4) * 0.23);
      [0.42, 0.82, 1.06].forEach((s, i) => kick(t + s, 0.36 + i * 0.1));
      whoosh(t + 0.55, 0.65, 0.12);
      const h = t + 1.25; // host reveal
      crash(h, 0.26); timpani(h, 0.53);
      [62, 66, 69, 74, 78].forEach(m => brass(m, h, 1.7, 0.12, (m - 70) / 45));
      harpGliss(h + 0.05, 74, 100, 0.075);
      cheer(h + 0.1, 2.3, 0.10);
      [74, 78, 81, 86, 90, 86].forEach((m, i) => brass(m, h + 0.35 + i * 0.2, 0.62, 0.105, -0.3 + i * 0.12));
      band(h + 1.6, 1, 0.9, [78, 0, 81, 0, 83, 81, 78, 76], 2); // zoom-out theme
      cheer(h + 1.7, 2.0, 0.09);
    }),
    /* question suspense bed + accelerating ticks + drumroll before lock */
    question: guard(function (durationMs) {
      stopLoops();
      const t = now() + 0.05;
      const dur = Math.max(3, (durationMs || 10000) / 1000);
      [45, 52, 57, 61].forEach(m => strings(m, t, dur, 0.036, (m - 54) / 42));
      const steps = Math.floor(dur / 0.25);
      for (let i = 0; i < steps; i++) {
        bass(i % 2 ? 44 : 45, t + i * 0.25, 0.2, 0.24);
        if (i % 2 === 0) kick(t + i * 0.25, 0.27);
      }
      [69, 0, 73, 0, 71, 0, 68, 0, 69, 0, 76, 0].forEach((m, i) => {
        if (m && i * 0.25 < dur - 0.6) piano(m, t + i * 0.25, 0.95, 0.11);
      });
      // ticks: every 1s, faster in last 3s
      let tt = 0.5, k = 0;
      while (tt < dur - 0.55) {
        const at = tt, kk = k;
        tickTimers.push(setTimeout(() => { if (enabled() && ensure()) bell(92 + Math.min(kk, 8), now(), 0.16, 0.065, 0.2); }, at * 1000));
        tt += tt > dur - 3.2 ? 0.5 : 1.0; k++;
      }
      // drumroll into lock
      const rollAt = Math.max(0.4, dur - 0.62);
      tickTimers.push(setTimeout(() => {
        if (!enabled() || !ensure()) return;
        for (let i = 0; i < 15; i++) snare(now() + i * 0.04, 0.05 + i * 0.016);
      }, rollAt * 1000));
    }),
    reveal: guard(function (opts) {
      stopLoops();
      opts = opts || {};
      const t = now() + 0.04;
      crash(t, 0.27); timpani(t, 0.57);
      [62, 66, 69, 74, 78, 81].forEach(m => brass(m, t, 1.45, 0.12, (m - 72) / 45));
      harpGliss(t + 0.05, 74, 102, 0.075);
      cheer(t + 0.1, 1.5, 0.12);
      if (opts.wrongSide) buzzer(t + 0.16, 0.10);
      [86, 90, 93, 98].forEach((m, i) => bell(m, t + 0.22 + i * 0.16, 0.85, 0.095, -0.4 + i * 0.27));
      if (opts.eliminated) { // sad wah exit
        [64, 63, 62, 61].forEach((m, i) => wah(m, t + 1.15 + i * 0.46, 0.46, 0.12));
      }
      // regroup motif
      [66, 69, 74, 78, 81].forEach((m, i) => {
        bell(m, t + 2.5 + i * 0.24, 0.8, 0.085, -0.35 + i * 0.18);
        strings(m - 12, t + 2.5 + i * 0.24, 0.85, 0.036, 0);
      });
    }),
    nextRound: guard(function () {
      const t = now() + 0.04;
      whoosh(t, 0.45, 0.10); crash(t + 0.08, 0.13);
      band(t + 0.05, 1, 0.95, THEME.slice(0, 6), 0);
    }),
    champion: guard(function () {
      stopLoops();
      const t = now() + 0.05;
      crash(t, 0.28); timpani(t, 0.58);
      [62, 66, 69, 74, 78, 81, 86].forEach(m => brass(m, t, 2.0, 0.125, (m - 74) / 45));
      harpGliss(t + 0.05, 74, 104, 0.085);
      cheer(t + 0.1, 3.2, 0.13);
      band(t + 0.9, 2, 1.0, THEME, 0);
      [86, 90, 93, 98].forEach((m, i) => bell(m, t + 1.0 + i * 0.18, 0.9, 0.10, -0.4 + i * 0.27));
    }),
    stop: function () { stopLoops(); }
  };
})();
