/* WILDHOLLOW — procedural sound. Every effect is synthesized with WebAudio:
   no audio files, no network. Starts on the first user gesture. */
(function () {
  'use strict';
  var ctx = null, master = null, muted = false, crackleGain = null, crackleSrc = null;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch (e) { return false; }
  }
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ensure() || muted) return;
    var t0 = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.25, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noiseBurst(dur, vol, filterFreq, type) {
    if (!ensure() || muted) return;
    var t0 = ctx.currentTime;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var f = ctx.createBiquadFilter();
    f.type = type || 'lowpass'; f.frequency.value = filterFreq || 1200;
    var g = ctx.createGain(); g.gain.value = vol || 0.3;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }
  var SFX = {
    chop: function () { noiseBurst(0.09, 0.5, 900); tone(140, 0.1, 'triangle', 0.3, 70); },
    chopTree: function () { noiseBurst(0.35, 0.5, 500); tone(90, 0.3, 'triangle', 0.35, 40); },
    rock: function () { noiseBurst(0.08, 0.4, 2500, 'highpass'); tone(220, 0.08, 'square', 0.12, 180); },
    pickup: function () { tone(660, 0.09, 'sine', 0.22, 990); },
    berry: function () { tone(520, 0.1, 'sine', 0.22, 780); tone(780, 0.12, 'sine', 0.18, 1040, 0.08); },
    eat: function () { tone(300, 0.08, 'sine', 0.25, 240); tone(340, 0.08, 'sine', 0.22, 260, 0.1); },
    cook: function () { noiseBurst(0.25, 0.25, 3000, 'bandpass'); tone(440, 0.2, 'sine', 0.15, 660); },
    build: function () { tone(180, 0.12, 'triangle', 0.35, 120); noiseBurst(0.12, 0.35, 700); tone(240, 0.15, 'triangle', 0.3, 160, 0.1); },
    denied: function () { tone(160, 0.18, 'square', 0.14, 110); },
    hurt: function () { tone(220, 0.2, 'sawtooth', 0.28, 90); noiseBurst(0.15, 0.3, 800); },
    wolfHit: function () { tone(500, 0.12, 'sawtooth', 0.22, 900); },
    wolfDie: function () { tone(600, 0.4, 'sawtooth', 0.25, 120); },
    growl: function () { tone(65, 0.9, 'sawtooth', 0.3, 55); tone(98, 0.9, 'sawtooth', 0.18, 82, 0.05); },
    dusk: function () { tone(196, 0.5, 'triangle', 0.2, 147); tone(147, 0.7, 'triangle', 0.18, 98, 0.3); },
    dawn: function () { tone(262, 0.25, 'sine', 0.2); tone(330, 0.25, 'sine', 0.2, null, 0.18); tone(392, 0.4, 'sine', 0.22, null, 0.36); },
    win: function () { var n = [523, 659, 784, 1047]; for (var i = 0; i < n.length; i++) tone(n[i], 0.35, 'triangle', 0.25, null, i * 0.16); },
    lose: function () { tone(220, 0.8, 'triangle', 0.25, 110); tone(165, 1.2, 'triangle', 0.22, 82, 0.4); },
    click: function () { tone(880, 0.05, 'sine', 0.15); },
    bird: function () { var f = 1800 + Math.random() * 1200; tone(f, 0.09, 'sine', 0.06, f * 1.3); tone(f * 1.1, 0.07, 'sine', 0.05, f * 0.9, 0.12); },
    cricket: function () { tone(4200, 0.05, 'sine', 0.03); tone(4200, 0.05, 'sine', 0.03, null, 0.09); tone(4200, 0.05, 'sine', 0.03, null, 0.18); },
  };
  function startCrackle() {
    if (!ensure() || crackleSrc) return;
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    crackleSrc = ctx.createBufferSource();
    crackleSrc.buffer = buf; crackleSrc.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
    crackleGain = ctx.createGain(); crackleGain.gain.value = 0;
    crackleSrc.connect(f); f.connect(crackleGain); crackleGain.connect(master);
    crackleSrc.start();
  }
  function setCrackle(level) {
    if (crackleGain) crackleGain.gain.linearRampToValueAtTime(muted ? 0 : Math.max(0, Math.min(0.35, level)), ctx.currentTime + 0.4);
  }
  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  }
  function isMuted() { return muted; }
  var A = { ensure: ensure, sfx: SFX, startCrackle: startCrackle, setCrackle: setCrackle, setMuted: setMuted, isMuted: isMuted };
  window.WH = window.WH || {};
  window.WH.AUDIO = A;
})();
