/* WILDHOLLOW — 2D HUD renderer for screenshots.
   The DOM HUD is what real players see, but a canvas.toDataURL() capture only
   contains the WebGL canvas, so the screenshots would lose every readout.
   This module draws the same HUD onto an offscreen 2D canvas (bars, clock,
   objective, inventory, build bar, prompt, title/end panels) and the capture
   hook composites it over the 3D frame. It reads live game state, so what is
   captured is exactly what the player would see.
*/
(function () {
  'use strict';
  var CFG = window.WH.CONFIG;
  var W = 1280, H = 720;
  var cvs = document.createElement('canvas');
  cvs.width = W; cvs.height = H;
  var ctx = cvs.getContext('2d');

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function panel(x, y, w, h, fill, stroke) {
    rr(x, y, w, h, 10);
    ctx.fillStyle = fill || 'rgba(8,24,14,0.72)';
    ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
  function bar(x, y, w, h, frac, color, label, value) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    rr(x, y, w, h, 6); ctx.fill();
    ctx.fillStyle = color;
    if (frac > 0.004) { rr(x + 2, y + 2, (w - 4) * Math.min(1, frac), h - 4, 4); ctx.fill(); }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 8, y + h / 2 + 0.5);
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w - 8, y + h / 2 + 0.5);
  }
  function wrap(text, maxW) {
    var words = text.split(' '), lines = [], cur = '';
    words.forEach(function (w) {
      var test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
      else cur = test;
    });
    if (cur) lines.push(cur);
    return lines;
  }
  function fmtClock(total) {    var day = total < CFG.DAY_LENGTH;
    var frac = day ? (total / CFG.DAY_LENGTH) * 14 : ((total - CFG.DAY_LENGTH) / CFG.NIGHT_LENGTH) * 10;
    var h = (day ? 6 : 20) + Math.floor(frac);
    var m = Math.floor((frac % 1) * 60);
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }
  function objectiveLines(st) {
    var night = st.timeInCycle >= CFG.DAY_LENGTH;
    var hasFire = st.built.indexOf('campfire') >= 0;
    var hasSignal = st.built.indexOf('signal') >= 0;
    var title, text;
    if (st.signalLit) { title = 'Rescue is coming!'; text = 'Hold out until dawn — the rescue boat is on its way.'; }
    else if (st.day > CFG.NIGHTS_TO_SURVIVE) { title = 'Light the signal fire!'; text = hasSignal ? 'Press F at the signal fire to light it.' : 'Build the signal fire (key 4), then light it.'; }
    else if (night) { title = 'Night ' + st.day + ' of ' + CFG.NIGHTS_TO_SURVIVE + ' — Survive until dawn'; text = hasFire ? 'Stay near the fire — wolves fear its light.' : 'Wolves hunt in the dark. Fight or run!'; }
    else {
      title = 'Day ' + st.day + ' — gather & build';
      if (!hasFire) text = 'Gather wood & stone — build a campfire (key 1) before dark.';
      else if (!hasSignal) text = 'Build a shelter (3) and the signal fire (4) when you can.';
      else text = 'Press F at the signal fire to light it tonight.';
    }
    return [title, text];
  }

  function drawPlaying(G) {
    var st = G.state, inv = st.inv;
    // --- top-left: vitals ---
    panel(14, 14, 262, 118, 'rgba(8,24,14,0.72)', 'rgba(242,193,78,0.35)');
    ctx.fillStyle = '#f2c14e';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('WILDHOLLOW', 26, 32);
    bar(26, 46, 238, 18, st.hp / 100, '#ff5d5d', 'HP', Math.ceil(st.hp) + '');
    bar(26, 70, 238, 18, st.hunger / 100, '#ffb347', 'HUNGER', Math.ceil(st.hunger) + '');
    bar(26, 94, 238, 18, st.stamina / 100, '#7fd97f', 'STAMINA', Math.ceil(st.stamina) + '');
    // --- top-center: day + clock + dial ---
    var day = st.day, night = st.timeInCycle >= CFG.DAY_LENGTH;
    var label = (night ? 'NIGHT ' : 'DAY ') + day + ' of ' + CFG.NIGHTS_TO_SURVIVE + '  ·  ' + fmtClock(st.timeInCycle);
    ctx.font = 'bold 17px system-ui, sans-serif';
    var tw = ctx.measureText(label).width;
    panel(W / 2 - tw / 2 - 46, 14, tw + 92, 40, 'rgba(8,24,14,0.72)', 'rgba(242,193,78,0.35)');
    ctx.fillStyle = '#ffe9b0'; ctx.textAlign = 'center';
    ctx.fillText(label, W / 2 - 14, 35);
    // dial
    var cx = W / 2 + tw / 2 + 18, cy = 34, r = 13;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = night ? '#1b2b4a' : '#bfe3ff'; ctx.fill();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 1.5; ctx.stroke();
    var ang = (st.timeInCycle / (CFG.DAY_LENGTH + CFG.NIGHT_LENGTH)) * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = night ? '#e8ecf5' : '#ffcf3f';
    ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * 8, cy + Math.sin(ang) * 8, 4.5, 0, Math.PI * 2); ctx.fill();
    // --- top-right: objective + wolves (wrapped, never clipped) ---
    var obj = objectiveLines(st);
    obj[0] = obj[0] + '  ·  Wolves: ' + st.wolvesBeaten;
    ctx.font = 'bold 15px system-ui, sans-serif';
    var titleW = ctx.measureText(obj[0]).width;
    ctx.font = '13px system-ui, sans-serif';
    var lines = wrap(obj[1], 400);
    var textW = 0;
    lines.forEach(function (l) { textW = Math.max(textW, ctx.measureText(l).width); });
    var ow = Math.min(440, Math.max(titleW, textW) + 24);
    var oh = 30 + lines.length * 17 + 10;
    panel(W - 14 - ow, 14, ow, oh, 'rgba(8,24,14,0.72)', 'rgba(242,193,78,0.35)');
    ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(obj[0], W - 14 - ow + 12, 32);
    ctx.fillStyle = '#cfe8c9'; ctx.font = '13px system-ui, sans-serif';
    lines.forEach(function (ln, i) { ctx.fillText(ln, W - 14 - ow + 12, 32 + 20 + i * 17); });
    // --- bottom-center: inventory ---
    var items = [
      ['WOOD', inv.wood, '#b07a3f'], ['STONE', inv.stone, '#9aa3ad'],
      ['FIBER', inv.fiber, '#7fae62'], ['BERRY', inv.berry, '#c94f6d'],
      ['MEAT', inv.meat, '#d98a6b'], ['COOKED', inv.cooked, '#e8b04b'],
    ];
    var slot = 92, gap = 8, total = items.length * slot + (items.length - 1) * gap;
    var x0 = (W - total) / 2, y0 = H - 78;
    items.forEach(function (it, i) {
      var x = x0 + i * (slot + gap);
      panel(x, y0, slot, 64, 'rgba(8,24,14,0.78)', it[1] > 0 ? 'rgba(242,193,78,0.55)' : 'rgba(255,255,255,0.18)');
      ctx.fillStyle = it[2];
      ctx.beginPath(); ctx.arc(x + slot / 2, y0 + 22, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(it[1] + '', x + slot / 2, y0 + 23);
      ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = '#d8e6d2';
      ctx.fillText(it[0], x + slot / 2, y0 + 50);
    });
    // --- bottom-left: build bar ---
    var builds = [
      ['1', 'Campfire', '5 wood · 3 stone'], ['2', 'Torch', '2 wood · 1 fiber'],
      ['3', 'Shelter', '8 wood · 4 fiber'], ['4', 'Signal Fire', '10 wood · 6 stone'],
    ];
    var bw = 252;
    var by = H - 14 - 24 - builds.length * 30;
    panel(14, by, bw, 24 + builds.length * 30, 'rgba(8,24,14,0.72)', 'rgba(242,193,78,0.35)');
    ctx.fillStyle = '#f2c14e'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('BUILD  (press 1–4, click to place)', 26, by + 16);
    builds.forEach(function (b, i) {
      var y = by + 24 + i * 30;
      ctx.fillStyle = '#ffe9b0'; ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(b[0] + '  ' + b[1], 26, y + 8);
      ctx.fillStyle = '#a9c4a4'; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'right';
      ctx.fillText(b[2], 14 + bw - 12, y + 8);
      ctx.textAlign = 'left';
    });
    // --- bottom-right: controls hint (above the inventory row, clear of it) ---
    ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'right';
    ctx.fillText('WASD move · E gather / fight · F eat berry · C cook · G eat cooked · Shift sprint', W - 16, H - 92);
    ctx.textAlign = 'left';
    // --- prompt (mirrors the DOM prompt element, e.g. the pause message) ---
    var pr = document.getElementById('prompt');
    var promptText = (pr && pr.classList.contains('show')) ? pr.textContent.trim() : '';
    if (promptText) {
      ctx.font = 'bold 16px system-ui, sans-serif';
      var pw = ctx.measureText(promptText).width + 28;
      panel(W / 2 - pw / 2, H - 132, pw, 36, 'rgba(8,24,14,0.85)', 'rgba(242,193,78,0.6)');
      ctx.fillStyle = '#ffe9b0'; ctx.textAlign = 'center';
      ctx.fillText(promptText, W / 2, H - 113);
      ctx.textAlign = 'left';
    }
    // --- floating pickup text (projected from world space) ---
    if (G.floaters && G.floaters.length) {
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      G.floaters.forEach(function (f) {
        var vv = new window.THREE.Vector3(f.x, f.y + f.t * 1.6, f.z).project(G.camera);
        if (vv.z > 1) return;
        var sx = (vv.x * 0.5 + 0.5) * W, sy = (-vv.y * 0.5 + 0.5) * H;
        ctx.globalAlpha = Math.max(0, 1 - Math.max(0, f.t - 0.9) / 0.6);
        ctx.fillStyle = f.color || '#ffe08a';
        ctx.fillText(f.text, sx, sy);
        ctx.globalAlpha = 1;
      });
      ctx.textAlign = 'left';
    }
    // --- paused badge ---
    if (st.paused) {
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.textAlign = 'center';
      ctx.fillText('PAUSED — press P to resume', W / 2, H / 2 - 120);
      ctx.textAlign = 'left';
    }
  }

  function drawTitle(G) {
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(6,20,10,0.25)');
    grad.addColorStop(1, 'rgba(6,20,10,0.55)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    var pw = 560, ph = 440, px = (W - pw) / 2, py = (H - ph) / 2;
    panel(px, py, pw, ph, 'rgba(8,24,14,0.82)', '#f2c14e');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2c14e';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('WILDHOLLOW', W / 2, py + 92);
    ctx.fillStyle = '#ffe9b0';
    ctx.font = 'italic 20px Georgia, serif';
    ctx.fillText('Survive three nights in the valley', W / 2, py + 130);
    ctx.fillStyle = '#e8f0e2';
    ctx.font = '16px system-ui, sans-serif';
    var lines = [
      'Gather wood, stone and fiber by day.',
      'Build a campfire, a shelter — and a signal fire.',
      'Cook what you hunt. Wolves come out at dusk.',
      'Light the signal fire and live to see the third dawn.',
    ];
    lines.forEach(function (ln, i) { ctx.fillText(ln, W / 2, py + 178 + i * 28); });
    // Feature chips: the whole game in three beats.
    var chips = ['🌲  GATHER BY DAY', '🐺  WOLVES AT DUSK', '🔥  LIGHT THE SIGNAL'];
    ctx.font = 'bold 13px system-ui, sans-serif';
    var chipWs = chips.map(function (c) { return ctx.measureText(c).width + 26; });
    var chipsW = chipWs.reduce(function (a, b) { return a + b; }, 0) + 20;
    var cx0 = W / 2 - chipsW / 2;
    chips.forEach(function (c, i) {
      var cw = chipWs[i];
      rr(cx0, py + 288, cw, 30, 15);
      ctx.fillStyle = 'rgba(242,193,78,0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(242,193,78,0.8)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffe08a';
      ctx.fillText(c, cx0 + cw / 2, py + 304);
      cx0 += cw + 10;
    });
    // Start prompt as a bright gold pill — impossible to miss.
    var pillW = 330, pillH = 46, pillX = W / 2 - pillW / 2, pillY = py + 330;
    rr(pillX, pillY, pillW, pillH, 12);
    ctx.fillStyle = '#f2c14e';
    ctx.fill();
    ctx.fillStyle = '#2b1a00';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('▶  PRESS SPACE TO START', W / 2, pillY + 30);
    ctx.fillStyle = '#a9c4a4';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('WASD move · mouse drag to look · E gather / fight · 1–4 build · F eat · C cook', W / 2, py + 392);
    ctx.fillText('A free survival game — no sign-up, no downloads.', W / 2, py + 414);
    ctx.textAlign = 'left';
  }

  function drawEnd(G) {
    var st = G.state;
    var won = st.won;
    ctx.fillStyle = 'rgba(4,14,8,0.55)';
    ctx.fillRect(0, 0, W, H);
    var pw = 520, ph = 300, px = (W - pw) / 2, py = (H - ph) / 2;
    panel(px, py, pw, ph, 'rgba(8,24,14,0.85)', '#f2c14e');
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#f2c14e' : '#ff8a7a';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText(won ? 'YOU SURVIVED!' : "YOU DIDN'T MAKE IT", W / 2, py + 78);
    ctx.fillStyle = '#e8f0e2';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(won
      ? 'The signal fire burned bright — rescue found you at dawn.'
      : 'The valley keeps its secrets. Try again, survivor.', W / 2, py + 122);
    ctx.fillStyle = '#ffe9b0';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Days survived: ' + st.day + '   ·   Wolves beaten: ' + st.wolvesBeaten, W / 2, py + 168);
    ctx.fillText('Wood ' + st.inv.wood + ' · Stone ' + st.inv.stone + ' · Fiber ' + st.inv.fiber, W / 2, py + 196);
    ctx.fillStyle = '#f2c14e';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('Press R to play again', W / 2, py + 248);
    ctx.textAlign = 'left';
  }

  window.__WH_DRAW_HUD2D__ = function (G) {
    ctx.clearRect(0, 0, W, H);
    if (!G) return cvs;
    if (G.screen === 'title') drawTitle(G);
    else if (G.screen === 'dead' || G.screen === 'won') { drawPlaying(G); drawEnd(G); }
    else drawPlaying(G);
    return cvs;
  };
  window.__WH_HUD2D_CANVAS__ = cvs;
})();
