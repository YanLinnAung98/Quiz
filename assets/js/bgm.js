"use strict";
/* ရွှေဉာဏ်စမ်း Live Show — TV game-show BGM/SFX player (audio pack edition)
   တီးလုံး/အသံ အားလုံး assets/js/audio-pack.js ထဲမှာ MP3 data URI အဖြစ် ပါပြီး
   (ကိုယ်ပိုင် synth၊ copyright မပါ — tools/make_audio_pack.py)။
   Pack ကို ပထမ user gesture မှ lazy load + decode လုပ်သည်။
   Cue အသစ်လာတိုင်း အရင် music ကို fade-out + stop လုပ်သည် (overlap မဖြစ်)။
   API: unlock/setMuted/opening/lobbyGroove/lightsOutFanfare/question/reveal/
        nextRound/champion/stop + sfx(name). Mute က SQ.state.sound နှင့် ချိတ်ထားသည်။ */
(function () {
  var ctx = null, master = null, musicGain = null, sfxGain = null;
  var buffers = {}, packPromise = null, decodePromise = null;
  var musicSources = [], timers = [], cueToken = 0, pendingCue = null;
  var mutedLocal = false;
  var musicMuted = false, sfxMuted = false; /* v14 settings: music/SFX separate */
  try { mutedLocal = localStorage.getItem("shwequiz-sound") === "off"; } catch (e) {}

  var packUrl = "assets/js/audio-pack.js?v=24";
  try {
    var cs = document.currentScript && document.currentScript.src;
    if (cs && /bgm\.js/.test(cs)) packUrl = cs.replace(/bgm\.js(\?.*)?$/, "audio-pack.js?v=24");
  } catch (e) {}

  function enabled() {
    if (window.SQ && SQ.state && typeof SQ.state.sound === "boolean") return SQ.state.sound;
    return !mutedLocal;
  }
  function ensureCtx() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume().catch(function () {});
      return true;
    }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { return false; }
    master = ctx.createGain();
    master.gain.value = enabled() ? 0.9 : 0;
    var comp = null;
    try {
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      master.connect(comp); comp.connect(ctx.destination);
    } catch (e) { master.connect(ctx.destination); }
    musicGain = ctx.createGain(); musicGain.gain.value = 0.85; musicGain.connect(master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 1.0; sfxGain.connect(master);
    return true;
  }
  function loadPack() {
    if (window.SQ_AUDIO) return Promise.resolve(true);
    if (packPromise) return packPromise;
    packPromise = new Promise(function (resolve) {
      var s = document.createElement("script");
      s.src = packUrl;
      s.onload = function () { resolve(!!window.SQ_AUDIO); };
      s.onerror = function () { packPromise = null; resolve(false); };
      document.head.appendChild(s);
    });
    return packPromise;
  }
  function decodeOne(name, uri) {
    return fetch(uri).then(function (r) { return r.arrayBuffer(); }).then(function (ab) {
      return new Promise(function (resolve) {
        var p = ctx.decodeAudioData(ab, function (buf) { resolve(buf); }, function () { resolve(null); });
        if (p && p.then) p.then(resolve, function () { resolve(null); });
      });
    }).then(function (buf) { if (buf) buffers[name] = buf; return buf; })
      .catch(function () { return null; });
  }
  function ensureAudio() {
    if (!ensureCtx()) return Promise.resolve(false);
    if (decodePromise) return decodePromise;
    decodePromise = loadPack().then(function (ok) {
      if (!ok) { decodePromise = null; return false; }
      var names = Object.keys(window.SQ_AUDIO);
      return Promise.all(names.map(function (n) { return decodeOne(n, window.SQ_AUDIO[n]); }))
        .then(function () { return Object.keys(buffers).length > 0; });
    }).catch(function () { decodePromise = null; return false; });
    return decodePromise;
  }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function later(ms, fn, token) {
    timers.push(setTimeout(function () { if (token === cueToken) fn(); }, ms));
  }
  function stopMusic(fadeMs) {
    var srcs = musicSources; musicSources = [];
    if (!ctx || !srcs.length) return;
    var t = ctx.currentTime, fade = (fadeMs == null ? 90 : fadeMs) / 1000;
    srcs.forEach(function (s) {
      try {
        s.gain.gain.cancelScheduledValues(t);
        s.gain.gain.setValueAtTime(s.gain.gain.value, t);
        s.gain.gain.linearRampToValueAtTime(0.0001, t + fade);
        s.src.stop(t + fade + 0.05);
      } catch (e) {}
    });
  }
  function playBuf(name, opts) {
    opts = opts || {};
    if (opts.sfx ? sfxMuted : musicMuted) return null;
    var buf = buffers[name];
    if (!buf || !ctx) return null;
    var src = ctx.createBufferSource(); src.buffer = buf;
    var g = ctx.createGain();
    g.gain.value = opts.gain == null ? 1 : opts.gain;
    src.connect(g); g.connect(opts.sfx ? sfxGain : musicGain);
    var entry = { src: src, gain: g, name: name };
    if (!opts.sfx) musicSources.push(entry);
    src.onended = function () {
      var i = musicSources.indexOf(entry);
      if (i >= 0) musicSources.splice(i, 1);
    };
    try { src.start(ctx.currentTime + (opts.delay || 0)); } catch (e) { return null; }
    return entry;
  }
  /* seamless-ish loop: restart with short crossfade before buffer end
     (MP3 encoder padding ကြောင့် native loop မှာ gap ဖြစ်တတ်သည်) */
  function playLoop(name, gain, token) {
    var buf = buffers[name];
    if (!buf) return;
    var entry = playBuf(name, { gain: gain });
    if (!entry) return;
    var ms = Math.max(500, (buf.duration - 0.09) * 1000);
    later(ms, function () {
      // fade out current, start next
      try {
        var t = ctx.currentTime;
        entry.gain.gain.setValueAtTime(entry.gain.gain.value, t);
        entry.gain.gain.linearRampToValueAtTime(0.0001, t + 0.09);
        entry.src.stop(t + 0.14);
      } catch (e) {}
      playLoop(name, gain, token);
    }, token);
  }
  function cue(fn) {
    return function () {
      var args = arguments;
      if (!enabled()) { cueToken++; clearTimers(); stopMusic(60); return; }
      var token = ++cueToken;
      clearTimers();
      ensureAudio().then(function (ok) {
        if (!ok || token !== cueToken || !enabled()) return;
        if (ctx.state === "suspended") {
          pendingCue = function () { if (token === cueToken) fn.apply(null, args); };
          ctx.resume().catch(function () {});
          return;
        }
        fn.apply(null, args);
      }).catch(function () {});
    };
  }
  // first gesture anywhere: resume context + run pending cue
  ["pointerdown", "touchend", "keydown"].forEach(function (ev) {
    document.addEventListener(ev, function () {
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume().catch(function () {});
      if (pendingCue) { var p = pendingCue; pendingCue = null; setTimeout(p, 60); }
    }, { passive: true });
  });

  window.SQBgm = {
    unlock: function () { if (enabled()) ensureAudio(); },
    setMuted: function (muted) {
      mutedLocal = !!muted;
      try { localStorage.setItem("shwequiz-sound", muted ? "off" : "on"); } catch (e) {}
      if (master) master.gain.value = muted ? 0 : 0.9;
      if (muted) { cueToken++; clearTimers(); stopMusic(60); }
    },
    /* v14: music and SFX can be muted independently (master setMuted still applies) */
    setMusicMuted: function (muted) {
      musicMuted = !!muted;
      if (musicGain) musicGain.gain.value = musicMuted ? 0 : 0.85;
      if (musicMuted) stopMusic(60);
    },
    setSfxMuted: function (muted) {
      sfxMuted = !!muted;
      if (sfxGain) sfxGain.gain.value = sfxMuted ? 0 : 1.0;
    },
    musicMuted: function () { return musicMuted; },
    sfxMuted: function () { return sfxMuted; },
    opening: cue(function () {
      stopMusic(60);
      var token = cueToken;
      playBuf("opening", { gain: 1 });
      var dur = buffers.opening ? buffers.opening.duration : 8.6;
      later(dur * 1000 - 120, function () { playLoop("lobby", 0.8, token); }, token);
    }),
    lobbyGroove: cue(function () {
      if (musicSources.some(function (s) { return s.name === "lobby"; })) return;
      stopMusic(120);
      playLoop("lobby", 0.8, cueToken);
    }),
    lightsOutFanfare: cue(function () {
      stopMusic(60);
      playBuf("fanfare", { gain: 1 });
    }),
    question: cue(function (durationMs) {
      stopMusic(80);
      var token = cueToken;
      var dur = Math.max(3, (durationMs || 10000) / 1000);
      playLoop("tension", 0.9, token);
      var tt = 0.5;
      while (tt < dur - 0.55) {
        (function (at) {
          later(at * 1000, function () { playBuf("tick", { sfx: true, gain: 0.8 }); }, token);
        })(tt);
        tt += tt > dur - 3.2 ? 0.5 : 1.0;
      }
      later(Math.max(400, (dur - 0.72) * 1000), function () {
        playBuf("drumroll", { sfx: true, gain: 0.9 });
      }, token);
    }),
    reveal: cue(function (opts) {
      opts = opts || {};
      stopMusic(50);
      var token = cueToken;
      playBuf("reveal", { gain: 1 });
      if (opts.wrongSide) later(180, function () { playBuf("wrong", { sfx: true, gain: 0.55 }); }, token);
      if (opts.eliminated) later(1400, function () { playBuf("sad", { sfx: true, gain: 0.9 }); }, token);
      later(3000, function () { playBuf("regroup", { gain: 0.9 }); }, token);
    }),
    nextRound: cue(function () {
      stopMusic(60);
      playBuf("nextround", { gain: 1 });
    }),
    champion: cue(function () {
      stopMusic(50);
      var token = cueToken;
      playBuf("champion", { gain: 1 });
      later(150, function () { playBuf("confetti", { sfx: true, gain: 0.9 }); }, token);
      later(900, function () { playBuf("applause", { sfx: true, gain: 0.7 }); }, token);
    }),
    sfx: function (name) {
      if (!enabled()) return;
      ensureAudio().then(function (ok) {
        if (ok && ctx.state !== "suspended") playBuf(name, { sfx: true, gain: 0.9 });
      }).catch(function () {});
    },
    stop: function () { cueToken++; clearTimers(); stopMusic(90); },
    _state: function () {
      return {
        ctx: ctx ? ctx.state : null,
        decoded: Object.keys(buffers).length,
        durations: Object.keys(buffers).reduce(function (o, k) { o[k] = +buffers[k].duration.toFixed(2); return o; }, {}),
        playing: musicSources.map(function (s) { return s.name; }),
        packLoaded: !!window.SQ_AUDIO
      };
    }
  };
})();
