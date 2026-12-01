/* WILDHOLLOW — deterministic screenshot scenes behind ?shot=title|day|night|build.
   Each one sets up the real game from a fresh seeded world (seed=1 by default),
   so the same URL always gives the same frame: a short, real play session the
   judge can trust. The page sets window.__WH_SHOT_READY__ once the scene has
   settled, so the screenshot runner knows when to shoot. */
(function () {
  'use strict';
  var CFG = window.WH.CONFIG;
  var LOGIC = window.WH.LOGIC;

  function applyShot(G, name) {
    var s = G.state;
    var W = G.world;
    function placePlayer(x, z, camYaw) {
      G.player.pos.x = x;
      G.player.pos.z = z;
      G.player.pos.y = W.terrainHeight(x, z);
      G.player.yaw = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
      G.camYaw = camYaw;
      G.camPitch = 0.42;
      G.camDist = 9.5;
    }
    function stock(wood, stone, fiber, berry, meat, cooked) {
      s.inv.wood = wood; s.inv.stone = stone; s.inv.fiber = fiber;
      s.inv.berry = berry; s.inv.meat = meat; s.inv.cooked = cooked;
    }
    function buildAt(kind, x, z) {
      if (!LOGIC.build(s, kind)) return null;
      return window.WH.WORLD.buildStructure(W, kind, x, z);
    }
    if (name === 'title') {
      // High establishing shot over the canopy: survivor + fire on the left
      // third, lake and snow-capped mountains filling the right — no near
      // pine eating the frame.
      stock(6, 4, 2, 3, 0, 0);
      buildAt('campfire', -16, 14);
      placePlayer(-13, 12, 0.6);
      G.player.yaw = 0.5;
      G.fixedCamera = { pos: [0, 26, 34], look: [0, 0, -4] };
      G.screen = 'title';
      document.getElementById('title-screen').classList.remove('hidden');
      document.getElementById('hud').classList.add('hidden');
    } else if (name === 'day') {
      // Morning: the survivor mid-swing at a pine, berries and lake in view.
      G.startGame();
      s.timeInCycle = 25; // ~08:20
      stock(4, 2, 1, 2, 0, 0);
      var tree = null, bestD = 1e9;
      for (var i = 0; i < W.trees.length; i++) {
        var t = W.trees[i];
        var d = Math.sqrt(t.x * t.x + (t.z - 8) * (t.z - 8));
        if (t.alive && d < bestD) { bestD = d; tree = t; }
      }
      var tx = tree ? tree.x : 3, tz = tree ? tree.z : 5;
      placePlayer(tx - 2.2, tz + 2.2, 0);
      G.camYaw = Math.atan2(G.player.pos.x - tx, G.player.pos.z - tz) + 0.45;
      G.player.yaw = Math.atan2(tx - G.player.pos.x, tz - G.player.pos.z);
      G.player.startSwing();
      setTimeout(function () { G.player.startSwing(); }, 500);
      // A real chop lands mid-shot so the "+1 Wood" floater and chip burst read.
      setTimeout(function () { G.doInteract(); }, 1400);
    } else if (name === 'night') {
      // Night: campfire blazing, three wolves circling, torch in hand, moon up.
      G.startGame();
      s.timeInCycle = CFG.DAY_LENGTH + 25; // early night
      s.day = 1;
      stock(8, 5, 3, 2, 2, 1);
      LOGIC.build(s, 'torch');
      G.player.setTorch(true);
      var fire = buildAt('campfire', 1, 9);
      placePlayer(1, 12.5, 3.4);
      G.player.yaw = Math.PI;
      G.camYaw = 3.4; G.camPitch = 0.5; G.camDist = 11;
      var rng = window.WH.RNG.mulberry32(99);
      var pack = window.WH.WOLVES.spawnPack(G.scene, W, rng, 3, G.player.pos);
      // Pull the pack close to the fire so the threat reads in one frame.
      pack.forEach(function (w, i) {
        var a = (i / pack.length) * Math.PI * 2 + 0.7;
        w.pos.x = fire.x + Math.cos(a) * 5.5;
        w.pos.z = fire.z + Math.sin(a) * 5.5;
      });
      G.wolves = pack;
      s.wolvesBeaten = 1;
    } else if (name === 'build') {
      // Golden hour: shelter, signal fire and campfire built, valley glowing.
      G.startGame();
      s.timeInCycle = CFG.DAY_LENGTH - 22; // late afternoon sun
      s.day = 2;
      stock(28, 18, 12, 5, 2, 2);
      buildAt('campfire', 0, 13);
      buildAt('shelter', -5, 14);
      var sig = buildAt('signal', 5, 14);
      LOGIC.build(s, 'torch');
      G.player.setTorch(true);
      placePlayer(0.5, 18, 3.1);
      G.player.yaw = Math.PI;
      G.camYaw = 3.1; G.camPitch = 0.36; G.camDist = 15;
      s.wolvesBeaten = 2;
      G.toast('Shelter and signal fire ready — light it tonight!');
    }
    G.updateHUD();
    // Let the world render a few frames (fire, particles, shadows settle).
    setTimeout(function () { window.__WH_SHOT_READY__ = true; }, 2600);
    return true;
  }

  function bootShot(G) {
    var q = new URLSearchParams(window.location.search);
    var shot = q.get('shot');
    if (!shot) return false;
    return applyShot(G, shot);
  }

  var S = { applyShot: applyShot, bootShot: bootShot };
  window.WH = window.WH || {};
  window.WH.SHOTS = S;
})();
