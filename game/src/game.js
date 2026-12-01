/* WILDHOLLOW — the game itself. State machine (title / playing / paused /
   dead / won), day/night clock, inventory, building, wolves, HUD, camera,
   objectives, toasts, and the win/lose flow. */
(function () {
  'use strict';
  var THREE = window.THREE;
  var CFG = window.WH.CONFIG;
  var LOGIC = window.WH.LOGIC;
  var AUDIO = window.WH.AUDIO;

  var ITEMS = [
    { key: 'wood', icon: '🪵', name: 'Wood' },
    { key: 'stone', icon: '🪨', name: 'Stone' },
    { key: 'fiber', icon: '🌿', name: 'Fiber' },
    { key: 'berry', icon: '🫐', name: 'Berry' },
    { key: 'meat', icon: '🍖', name: 'Meat' },
    { key: 'cooked', icon: '🍗', name: 'Cooked' },
  ];
  var BUILD_DEFS = {
    campfire: { label: 'Campfire', cost: '5 wood + 3 stone' },
    torch: { label: 'Torch', cost: '2 wood + 1 fiber' },
    shelter: { label: 'Shelter', cost: '8 wood + 4 fiber' },
    signal: { label: 'Signal Fire', cost: '10 wood + 6 stone' },
  };

  function el(id) { return document.getElementById(id); }

  function createGame(canvas, opts) {
    opts = opts || {};
    var seed = opts.seed || 1;
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xcfe8f5, 60, 190);
    var camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);

    var G = {
      renderer: renderer, scene: scene, camera: camera, seed: seed,
      screen: 'title', state: LOGIC.freshState(), world: null, player: null,
      wolves: [], camYaw: 0.6, camPitch: 0.42, camDist: 9.5,
      keys: {}, ghost: null, ghostKind: null, time: 0, birdTimer: 4, cricketTimer: 2,
      shot: null, autopilot: false, floaters: [],
    };
    window.__WH_GAME__ = G;

    function buildWorld() {
      G.world = window.WH.WORLD.buildWorld(scene, seed);
      G.player = window.WH.PLAYER.createPlayer(scene, G.world, 0, 8);
      G.wolves = [];
    }
    buildWorld();

    // ---------- Floating pickup text ("+1 Wood") ----------
    var floatLayer = document.createElement('div');
    floatLayer.id = 'floaters';
    document.body.appendChild(floatLayer);
    function projectToScreen(x, y, z) {
      var v = new THREE.Vector3(x, y, z).project(camera);
      if (v.z > 1) return null;
      return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
    }
    function addFloater(x, y, z, text, color) {
      var f = { x: x, y: y, z: z, text: text, color: color || '#ffe08a', t: 0 };
      var div = document.createElement('div');
      div.className = 'floater';
      div.textContent = text;
      div.style.color = f.color;
      floatLayer.appendChild(div);
      f.div = div;
      G.floaters.push(f);
      if (G.floaters.length > 6) {
        var old = G.floaters.shift();
        if (old.div.parentNode) old.div.parentNode.removeChild(old.div);
      }
    }
    function updateFloaters() {
      G.floaters.forEach(function (f) {
        var p = projectToScreen(f.x, f.y + f.t * 1.6, f.z);
        if (!p) { f.div.style.display = 'none'; return; }
        f.div.style.display = 'block';
        f.div.style.left = p.x + 'px';
        f.div.style.top = p.y + 'px';
        f.div.style.opacity = String(Math.max(0, 1 - Math.max(0, f.t - 0.9) / 0.6));
      });
    }
    G.addFloater = addFloater;

    // ---------- HUD ----------
    var invEls = {};
    (function buildInventory() {
      var inv = el('inventory');
      inv.innerHTML = '';
      ITEMS.forEach(function (it) {
        var d = document.createElement('div');
        d.className = 'inv-slot';
        d.innerHTML = '<div class="inv-icon">' + it.icon + '</div><div class="inv-count">0</div><div class="inv-name">' + it.name + '</div>';
        inv.appendChild(d);
        invEls[it.key] = d;
      });
    })();
    function toast(msg, ms) {
      var box = el('toasts');
      var t = document.createElement('div');
      t.className = 'toast';
      t.textContent = msg;
      box.appendChild(t);
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, ms || 3200);
      while (box.children.length > 3) box.removeChild(box.firstChild);
    }
    function flashInventory(key) {
      var d = invEls[key];
      if (!d) return;
      d.classList.add('flash');
      setTimeout(function () { d.classList.remove('flash'); }, 450);
    }
    function setBar(id, numId, v) {
      el(id).style.width = Math.max(0, Math.min(100, v)) + '%';
      el(numId).textContent = String(Math.round(v));
    }
    function updateHUD() {
      var s = G.state;
      setBar('hp-fill', 'hp-num', s.hp);
      setBar('hunger-fill', 'hunger-num', s.hunger);
      setBar('stamina-fill', 'stamina-num', s.stamina);
      el('day-label').textContent = 'Day ' + s.day + ' of ' + CFG.NIGHTS_TO_SURVIVE + ' nights';
      el('time-label').textContent = LOGIC.clockLabel(s) + (LOGIC.isNight(s) ? ' 🌙' : ' ☀️');
      var frac = LOGIC.isNight(s)
        ? (s.timeInCycle - CFG.DAY_LENGTH) / CFG.NIGHT_LENGTH
        : s.timeInCycle / CFG.DAY_LENGTH;
      el('sun-dot').style.left = (LOGIC.isNight(s) ? -30 : 6 + frac * 118) + 'px';
      el('moon-dot').style.left = (LOGIC.isNight(s) ? 6 + frac * 118 : 160) + 'px';
      el('wolves-line').textContent = '🐺 Wolves beaten: ' + s.wolvesBeaten;
      ITEMS.forEach(function (it) {
        invEls[it.key].querySelector('.inv-count').textContent = String(s.inv[it.key] || 0);
      });
      el('objective-title').textContent = objectiveTitle();
      el('objective-text').textContent = objectiveText();
      updateFloaters();
    }
    function objectiveTitle() {
      var s = G.state;
      if (s.signalLit) return 'Rescue is coming!';
      if (s.day > CFG.NIGHTS_TO_SURVIVE) return 'Light the signal fire!';
      if (LOGIC.isNight(s)) return 'Night ' + s.day + ' of ' + CFG.NIGHTS_TO_SURVIVE + ' — survive!';
      return 'Day ' + s.day + ' — gather & build';
    }
    function objectiveText() {
      var s = G.state;
      if (s.signalLit) return 'Hold out until dawn — the rescue boat is on its way.';
      var hasFire = s.built.indexOf('campfire') >= 0;
      var hasSignal = s.built.indexOf('signal') >= 0;
      if (LOGIC.isNight(s)) return hasFire ? 'Stay near the fire — wolves fear its light.' : 'Wolves hunt in the dark. Fight or run!';
      if (s.day > CFG.NIGHTS_TO_SURVIVE) return hasSignal ? 'Press F at the signal fire to light it.' : 'Build the signal fire (key 4), then light it.';
      if (!hasFire) return 'Gather wood & stone — build a campfire (key 1) before dark.';
      if (!hasSignal) return 'Build a shelter (3) and the signal fire (4) when you can.';
      return 'Press F at the signal fire to light it tonight.';
    }

    // ---------- Actions ----------
    function nearestCampfire(maxD) {
      var best = null, bestD = maxD || 4.5;
      G.world.structures.forEach(function (st) {
        if (st.kind !== 'campfire') return;
        var dx = st.x - G.player.pos.x, dz = st.z - G.player.pos.z;
        var d = Math.sqrt(dx * dx + dz * dz);
        if (d < bestD) { bestD = d; best = st; }
      });
      return best;
    }
    function nearestSignal(maxD) {
      var best = null, bestD = maxD || 4.5;
      G.world.structures.forEach(function (st) {
        if (st.kind !== 'signal') return;
        var dx = st.x - G.player.pos.x, dz = st.z - G.player.pos.z;
        var d = Math.sqrt(dx * dx + dz * dz);
        if (d < bestD) { bestD = d; best = st; }
      });
      return best;
    }
    function doInteract() {
      var s = G.state;
      if (G.screen !== 'playing') return;
      // Light the signal fire.
      var sig = nearestSignal();
      if (sig && !s.signalLit) {
        s.signalLit = true;
        sig.lit = true;
        var fire = window.WH.WORLD.buildStructure(G.world, 'campfire', sig.x, sig.z);
        fire.group.position.y = sig.y + 0.1;
        AUDIO.sfx.build();
        toast('🔥 Signal fire lit! Survive until dawn!');
        updateHUD();
        return;
      }
      var target = window.WH.PLAYER.nearestTarget(G.player, G.world, G.wolves);
      if (!target) { G.player.startSwing(); AUDIO.sfx.chop(); return; }
      G.player.startSwing();
      setTimeout(function () { applyHit(target); }, 180);
    }
    function applyHit(target) {
      var s = G.state;
      if (target.kind === 'tree') {
        var t = target.ref;
        t.hits -= 1;
        AUDIO.sfx.chop();
        G.world.spawnBurst(t.x, t.y + 2, t.z, 0x7fae62, 12);
        if (t.hits <= 0) {
          G.world.fellTree(t);
          LOGIC.addItem(s, 'wood', 3);
          s.treesChopped += 1;
          flashInventory('wood');
          AUDIO.sfx.chopTree();
          addFloater(t.x, t.y + 3.4, t.z, '+3 Wood', '#9fe870');
          G.world.spawnBurst(t.x, t.y + 2.5, t.z, 0xb07a3f, 16);
          toast('🌲 Pine felled! +3 wood');
        } else {
          LOGIC.addItem(s, 'wood', CFG.WOOD_PER_HIT);
          flashInventory('wood');
          addFloater(t.x, t.y + 3.2, t.z, '+1 Wood', '#9fe870');
        }
      } else if (target.kind === 'rock') {
        var r = target.ref;
        r.hits -= 1;
        AUDIO.sfx.rock();
        G.world.spawnBurst(r.x, r.y + 1, r.z, 0x9aa3ad, 10);
        if (r.hits <= 0) {
          G.world.shrinkRock(r);
          LOGIC.addItem(s, 'stone', 4);
          flashInventory('stone');
          addFloater(r.x, r.y + 1.8, r.z, '+4 Stone', '#cfd8dc');
          toast('🪨 Boulder mined! +4 stone');
        } else {
          LOGIC.addItem(s, 'stone', CFG.STONE_PER_HIT);
          flashInventory('stone');
          addFloater(r.x, r.y + 1.6, r.z, '+2 Stone', '#cfd8dc');
        }
      } else if (target.kind === 'bush') {
        var b = target.ref;
        var gotB = Math.min(b.berries, CFG.BERRY_PER_BUSH);
        var gotF = Math.min(b.fiber, CFG.FIBER_PER_BUSH);
        b.berries -= gotB; b.fiber -= gotF;
        if (b.berries <= 0 && b.fiber <= 0) G.world.hideBerries(b);
        LOGIC.addItem(s, 'berry', gotB);
        LOGIC.addItem(s, 'fiber', gotF);
        flashInventory('berry'); flashInventory('fiber');
        AUDIO.sfx.berry();
        addFloater(b.x, b.y + 1.6, b.z, '+' + gotB + ' Berry  +' + gotF + ' Fiber', '#ff8fb3');
        G.world.spawnBurst(b.x, b.y + 1, b.z, 0xc94f6d, 10);
        toast('🫐 Picked +' + gotB + ' berries, +' + gotF + ' fiber');
      } else if (target.kind === 'wolf') {
        var w = target.ref;
        AUDIO.sfx.wolfHit();
        G.world.spawnBurst(w.pos.x, w.pos.y + 1, w.pos.z, 0xff5d5d, 10);
        w.hurt(CFG.AXE_DAMAGE, G);
      }
      updateHUD();
    }
    function tryBuild(kind) {
      var s = G.state;
      if (G.screen !== 'playing') return;
      if (!LOGIC.canAfford(s.inv, kind)) {
        var cost = LOGIC.COSTS[kind];
        var need = Object.keys(cost).map(function (k) { return cost[k] + ' ' + k; }).join(' + ');
        toast('Need ' + need + ' to build a ' + BUILD_DEFS[kind].label);
        AUDIO.sfx.denied();
        return;
      }
      G.ghostKind = G.ghostKind === kind ? null : kind;
      refreshGhost();
    }
    function ghostPos() {
      var yaw = G.camYaw;
      return {
        x: G.player.pos.x + -Math.sin(yaw) * 3.6,
        z: G.player.pos.z + -Math.cos(yaw) * 3.6,
      };
    }
    function refreshGhost() {
      if (G.ghost) { G.scene.remove(G.ghost); G.ghost = null; }
      if (!G.ghostKind) return;
      var p = ghostPos();
      var ok = LOGIC.canAfford(G.state.inv, G.ghostKind);
      var mat = new THREE.MeshStandardMaterial({ color: ok ? 0x51ff7a : 0xff5148, transparent: true, opacity: 0.55 });
      var g = new THREE.Group();
      var base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.3, 12), mat);
      base.position.y = 0.15;
      g.add(base);
      g.position.set(p.x, G.world.terrainHeight(p.x, p.z), p.z);
      G.scene.add(g);
      G.ghost = g;
    }
    function confirmBuild() {
      if (!G.ghostKind || !G.ghost) return;
      var kind = G.ghostKind;
      var p = ghostPos();
      if (!LOGIC.build(G.state, kind)) { AUDIO.sfx.denied(); return; }
      window.WH.WORLD.buildStructure(G.world, kind, p.x, p.z);
      if (kind === 'torch') G.player.setTorch(true);
      AUDIO.sfx.build();
      toast('Built a ' + BUILD_DEFS[kind].label + '! ' + (kind === 'campfire' ? 'Warmth, light and cooking.' : kind === 'signal' ? 'Light it with F when night falls.' : kind === 'shelter' ? 'Rest here to heal faster.' : 'The dark holds no fear now.'));
      G.ghostKind = null;
      refreshGhost();
      updateHUD();
    }
    function onWolfBite(wolf, dmg) {
      var s = G.state;
      if (G.screen !== 'playing') return;
      LOGIC.hurt(s, dmg);
      AUDIO.sfx.hurt();
      var v = el('vignette');
      v.style.opacity = '1';
      setTimeout(function () { v.style.opacity = '0'; }, 260);
      toast('🐺 A wolf bit you! -' + dmg + ' HP');
      updateHUD();
      if (s.dead) endGame(false);
    }
    function onWolfKilled(wolf) {
      LOGIC.wolfKilled(G.state);
      AUDIO.sfx.wolfDie();
      addFloater(wolf.pos.x, wolf.pos.y + 1.8, wolf.pos.z, '+2 Meat', '#ffb27a');
      toast('🐺 Wolf beaten! +2 meat');
      updateHUD();
    }
    G.onWolfBite = onWolfBite;
    G.onWolfKilled = onWolfKilled;

    function spawnNightPack() {
      var n = 1 + G.state.day;
      var rng = window.WH.RNG.mulberry32(G.seed * 1000 + G.state.day * 77);
      var pack = window.WH.WOLVES.spawnPack(G.scene, G.world, rng, n, G.player.pos);
      G.wolves = G.wolves.concat(pack);
      AUDIO.sfx.growl();
      toast('🌙 Night ' + G.state.day + ' — ' + n + ' wolves are hunting!');
    }
    function clearWolves() {
      G.wolves.forEach(function (w) { w.remove(G.scene); });
      G.wolves = [];
    }
    function endGame(won) {
      var s = G.state;
      G.screen = won ? 'won' : 'dead';
      el('hud').classList.add('hidden');
      var end = el('end-screen');
      end.classList.remove('hidden');
      el('end-title').textContent = won ? '🎉 RESCUED!' : '💀 You did not survive';
      el('end-text').textContent = won
        ? 'The signal fire blazed through the night — a rescue boat saw it at dawn. You lived to tell the tale of Wildhollow.'
        : 'The valley keeps its secrets. The wolves feast, and the signal fire stays dark.';
      el('end-stats').innerHTML =
        'Days survived: <b>' + s.day + '</b> · Wolves beaten: <b>' + s.wolvesBeaten + '</b> · Trees chopped: <b>' + s.treesChopped + '</b><br>' +
        'Built: <b>' + (s.built.join(', ') || 'nothing') + '</b> · Score: <b>' + LOGIC.score(s) + '</b>';
      if (won) AUDIO.sfx.win(); else AUDIO.sfx.lose();
      try {
        var best = JSON.parse(localStorage.getItem('wildhollow-best') || '{"days":0,"wins":0}');
        best.days = Math.max(best.days, s.day);
        if (won) best.wins += 1;
        localStorage.setItem('wildhollow-best', JSON.stringify(best));
      } catch (e) { /* private mode */ }
    }
    function startGame() {
      AUDIO.ensure();
      AUDIO.startCrackle();
      el('title-screen').classList.add('hidden');
      el('end-screen').classList.add('hidden');
      el('hud').classList.remove('hidden');
      G.screen = 'playing';
      toast('🌲 Gather wood & stone — build a campfire before dark!');
      updateHUD();
    }
    function resetGame() {
      // Rebuild the whole valley fresh (same seed, same valley).
      var old = G.scene;
      while (old.children.length) old.remove(old.children[0]);
      G.state = LOGIC.freshState();
      G.camYaw = 0.6; G.camPitch = 0.42;
      G.ghostKind = null; G.ghost = null;
      buildWorld();
      el('end-screen').classList.add('hidden');
      el('title-screen').classList.add('hidden');
      el('hud').classList.remove('hidden');
      G.screen = 'playing';
      updateHUD();
    }
    G.startGame = startGame;
    G.resetGame = resetGame;
    G.doInteract = doInteract;
    G.tryBuild = tryBuild;
    G.confirmBuild = confirmBuild;
    G.toast = toast;
    G.updateHUD = updateHUD;
    G.spawnNightPack = spawnNightPack;
    G.clearWolves = clearWolves;
    G.nearestCampfire = nearestCampfire;
    G.nearestSignal = nearestSignal;

    // ---------- Prompt ----------
    function updatePrompt() {
      var p = el('prompt');
      if (G.screen !== 'playing') { p.classList.remove('show'); return; }
      var s = G.state;
      if (G.ghostKind) {
        var cost = LOGIC.COSTS[G.ghostKind];
        var need = Object.keys(cost).map(function (k) { return cost[k] + ' ' + k; }).join(' + ');
        p.textContent = 'Click to place ' + BUILD_DEFS[G.ghostKind].label + ' (' + need + ') — Esc to cancel';
        p.classList.add('show');
        return;
      }
      var sig = nearestSignal();
      if (sig && !s.signalLit) { p.textContent = 'Press E — Light the signal fire 🔥'; p.classList.add('show'); return; }
      var fire = nearestCampfire();
      if (fire && s.inv.meat > 0) { p.textContent = 'Press C — Cook meat at the campfire'; p.classList.add('show'); return; }
      var target = window.WH.PLAYER.nearestTarget(G.player, G.world, G.wolves);
      if (!target) { p.classList.remove('show'); return; }
      var label = { tree: 'Chop Pine', rock: 'Mine Boulder', bush: 'Pick Berries & Fiber', wolf: 'Fight Wolf' }[target.kind];
      var extra = target.kind === 'tree' ? ' (' + target.ref.hits + ' hits left)'
        : target.kind === 'rock' ? ' (' + target.ref.hits + ' hits left)' : '';
      p.textContent = 'Click / E — ' + label + extra;
      p.classList.add('show');
    }

    // ---------- Main update ----------
    function update(dt) {
      G.time += dt;
      if (G.screen === 'title') {
        // Slow cinematic orbit behind the title screen (or a fixed frame for shots).
        if (G.fixedCamera) {
          camera.position.set(G.fixedCamera.pos[0], G.fixedCamera.pos[1], G.fixedCamera.pos[2]);
          camera.lookAt(G.fixedCamera.look[0], G.fixedCamera.look[1], G.fixedCamera.look[2]);
        } else {
          var t = G.time * 0.05;
          camera.position.set(Math.sin(t) * 26, 14, Math.cos(t) * 26 + 8);
          camera.lookAt(0, 2, 0);
        }
        window.WH.WORLD.updateDayNight(G.world, 0.25, LOGIC.dayFraction(G.state));
        window.WH.WORLD.animateParticles(G.world, G.time, dt, G.player.pos, false);
        return;
      }
      if (G.screen !== 'playing') return;
      var s = G.state;
      // Age the floating pickup text.
      G.floaters.forEach(function (f) { f.t += dt; });
      G.floaters = G.floaters.filter(function (f) {
        if (f.t > 1.5) { if (f.div.parentNode) f.div.parentNode.removeChild(f.div); return false; }
        return true;
      });
      // Clock.
      var ev = LOGIC.advanceTime(s, dt);
      if (ev === 'dusk') {
        toast('🌙 Dusk falls — the wolves are coming!');
        AUDIO.sfx.dusk();
        spawnNightPack();
      } else if (ev === 'dawn') {
        if (s.won) { endGame(true); return; }
        toast('🌅 Dawn of day ' + s.day + ' — you survived the night!');
        AUDIO.sfx.dawn();
        clearWolves();
      }
      // Vitals.
      var nearFire = !!nearestCampfire(CFG.CAMPFIRE_WARM_RADIUS);
      var nearShelter = false;
      G.world.structures.forEach(function (st) {
        if (st.kind !== 'shelter') return;
        var dx = st.x - G.player.pos.x, dz = st.z - G.player.pos.z;
        if (Math.sqrt(dx * dx + dz * dz) < CFG.SHELTER_RADIUS) nearShelter = true;
      });
      var vit = LOGIC.tickVitals(s, dt, nearFire || nearShelter);
      if (vit === 'dead') { endGame(false); return; }
      // Stamina.
      if (G.player.sprinting) s.stamina = Math.max(0, s.stamina - CFG.STAMINA_DRAIN_SPRINT * dt);
      else s.stamina = Math.min(CFG.STAMINA_MAX, s.stamina + CFG.STAMINA_REGEN * dt);
      // Player + wolves.
      G.player.update(dt, { keys: G.keys, camYaw: G.camYaw }, G.world, s);
      G.wolves = G.wolves.filter(function (w) { return w.alive; });
      G.wolves.forEach(function (w) { w.update(dt, G.player.pos, G.world, G); });
      // Ghost follows the player.
      if (G.ghostKind) refreshGhost();
      // Lighting + particles.
      var dayFrac = LOGIC.dayFraction(s);
      var t01 = s.timeInCycle / (CFG.DAY_LENGTH + CFG.NIGHT_LENGTH);
      var night = window.WH.WORLD.updateDayNight(G.world, t01, dayFrac);
      window.WH.WORLD.animateParticles(G.world, G.time, dt, G.player.pos, night);
      // Fog color follows the sky.
      G.scene.fog.color.copy(G.world.sky.uniforms.horizonColor.value);
      // Fire crackle volume by distance.
      var nearest = 1e9;
      G.world.fires.forEach(function (f) {
        var dx = f.x - G.player.pos.x, dz = f.z - G.player.pos.z;
        nearest = Math.min(nearest, Math.sqrt(dx * dx + dz * dz));
      });
      AUDIO.setCrackle(nearest < 30 ? (1 - nearest / 30) * 0.3 : 0);
      // Ambience.
      if (!night) {
        G.birdTimer -= dt;
        if (G.birdTimer <= 0) { G.birdTimer = 6 + Math.random() * 10; AUDIO.sfx.bird(); }
      } else {
        G.cricketTimer -= dt;
        if (G.cricketTimer <= 0) { G.cricketTimer = 1.5 + Math.random() * 2; AUDIO.sfx.cricket(); }
      }
      // Camera: third-person orbit behind the player.
      var cx = G.player.pos.x + Math.sin(G.camYaw) * Math.cos(G.camPitch) * G.camDist;
      var cz = G.player.pos.z + Math.cos(G.camYaw) * Math.cos(G.camPitch) * G.camDist;
      var cy = G.player.pos.y + Math.sin(G.camPitch) * G.camDist + 1.2;
      var minY = G.world.terrainHeight(cx, cz) + 0.9;
      if (cy < minY) cy = minY;
      camera.position.set(cx, cy, cz);
      camera.lookAt(G.player.pos.x, G.player.pos.y + 1.6, G.player.pos.z);
      updatePrompt();
      updateHUD();
    }
    G.update = update;

    // ---------- Input ----------
    window.addEventListener('keydown', function (e) {
      if (e.code === 'Space') e.preventDefault();
      G.keys[e.code] = true;
      if (G.screen === 'title' && (e.code === 'Space' || e.code === 'Enter')) { startGame(); return; }
      if ((G.screen === 'dead' || G.screen === 'won') && e.code === 'KeyR') { resetGame(); return; }
      if (G.screen !== 'playing') return;
      if (e.code === 'KeyE') doInteract();
      if (e.code === 'Digit1') tryBuild('campfire');
      if (e.code === 'Digit2') tryBuild('torch');
      if (e.code === 'Digit3') tryBuild('shelter');
      if (e.code === 'Digit4') tryBuild('signal');
      if (e.code === 'KeyF') {
        var gained = LOGIC.eat(G.state, 'berry');
        if (gained > 0) { AUDIO.sfx.eat(); toast('🫐 Ate a berry (+' + gained + ' hunger)'); updateHUD(); }
        else if (nearestSignal() && !G.state.signalLit) doInteract();
        else { toast('No berries — pick some from a bush!'); AUDIO.sfx.denied(); }
      }
      if (e.code === 'KeyG') {
        var g2 = LOGIC.eat(G.state, 'cooked');
        if (g2 > 0) { AUDIO.sfx.eat(); toast('🍗 Ate cooked meat (+' + g2 + ' hunger)'); updateHUD(); }
        else { toast('No cooked meat — cook raw meat at a campfire (C).'); AUDIO.sfx.denied(); }
      }
      if (e.code === 'KeyC') {
        if (LOGIC.cook(G.state, !!nearestCampfire())) { AUDIO.sfx.cook(); toast('🍖 Cooked meat! (+1 cooked)'); updateHUD(); }
        else { toast('Need raw meat + a campfire nearby.'); AUDIO.sfx.denied(); }
      }
      if (e.code === 'KeyM') toggleMute();
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (G.ghostKind) { G.ghostKind = null; refreshGhost(); }
        else togglePause();
      }
    });
    window.addEventListener('keyup', function (e) { G.keys[e.code] = false; });
    window.addEventListener('blur', function () { G.keys = {}; });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G.screen === 'playing') togglePause();
    });
    function togglePause() {
      if (G.screen === 'playing') {
        G.screen = 'paused';
        el('prompt').textContent = '⏸ Paused — press P to resume';
        el('prompt').classList.add('show');
      } else if (G.screen === 'paused') {
        G.screen = 'playing';
        el('prompt').classList.remove('show');
      }
    }
    function toggleMute() {
      var m = AUDIO.setMuted(!AUDIO.isMuted());
      el('mute-btn').textContent = m ? '🔇' : '🔊';
    }
    el('mute-btn').addEventListener('click', function () { AUDIO.ensure(); toggleMute(); });
    el('start-btn').addEventListener('click', function () { AUDIO.ensure(); AUDIO.sfx.click(); startGame(); });
    el('restart-btn').addEventListener('click', function () { AUDIO.sfx.click(); resetGame(); });
    // Mouse: drag to orbit, click to interact / place ghost.
    var dragging = false, downX = 0, downY = 0, downT = 0, moved = 0;
    canvas.addEventListener('pointerdown', function (e) {
      dragging = true; moved = 0; downX = e.clientX; downY = e.clientY; downT = performance.now();
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.movementX || 0, dy = e.movementY || 0;
      moved += Math.abs(dx) + Math.abs(dy);
      G.camYaw -= dx * 0.005;
      G.camPitch = Math.max(0.08, Math.min(1.2, G.camPitch + dy * 0.004));
    });
    canvas.addEventListener('pointerup', function (e) {
      dragging = false;
      if (moved < 6 && performance.now() - downT < 400) {
        if (G.screen === 'playing') {
          if (G.ghostKind) confirmBuild();
          else doInteract();
        }
      }
    });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      G.camDist = Math.max(6, Math.min(14, G.camDist + (e.deltaY > 0 ? 1 : -1)));
    }, { passive: false });
    // Best line on the title screen.
    try {
      var best = JSON.parse(localStorage.getItem('wildhollow-best') || '{"days":0,"wins":0}');
      if (best.days > 0 || best.wins > 0) {
        el('best-line').textContent = 'Best so far: survived ' + best.days + ' day' + (best.days === 1 ? '' : 's') + ' · ' + best.wins + ' rescue' + (best.wins === 1 ? '' : 's');
      }
    } catch (e) { /* private mode */ }

    function resize(w, h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    G.resize = resize;
    updateHUD();
    return G;
  }

  var GM = { createGame: createGame };
  window.WH = window.WH || {};
  window.WH.GAME = GM;
})();
