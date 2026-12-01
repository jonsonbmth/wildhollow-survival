/* WILDHOLLOW — the survivor. A hiker built from smooth primitives: jacket,
   backpack, cap, and an axe. Third-person movement, terrain following,
   circle collision, axe swing, and nearest-target search. */
(function () {
  'use strict';
  var THREE = window.THREE;
  var CFG = window.WH.CONFIG;

  function makePlayerMesh() {
    var g = new THREE.Group();
    var skin = new THREE.MeshStandardMaterial({ color: 0xf2c89b, roughness: 0.7 });
    var jacket = new THREE.MeshStandardMaterial({ color: 0xd94f30, roughness: 0.85 });
    var pants = new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: 0.9 });
    var packMat = new THREE.MeshStandardMaterial({ color: 0x6b7a3a, roughness: 0.95 });
    var capMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.9 });
    var steel = new THREE.MeshStandardMaterial({ color: 0xb9c0c7, roughness: 0.35, metalness: 0.7 });
    var wood = new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 1 });

    var legL = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.75, 8), pants);
    legL.position.set(-0.16, 0.38, 0);
    var legR = legL.clone(); legR.position.x = 0.16;
    var torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.55, 6, 12), jacket);
    torso.position.y = 1.12;
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), skin);
    head.position.y = 1.85;
    var cap = new THREE.Mesh(new THREE.SphereGeometry(0.29, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
    cap.position.y = 1.9;
    var brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 16), capMat);
    brim.position.set(0, 1.92, 0.16); brim.scale.set(1, 1, 0.7);
    var pack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.26), packMat);
    pack.position.set(0, 1.18, -0.36);
    var bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 8),
      new THREE.MeshStandardMaterial({ color: 0xc96f2e, roughness: 1 }));
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 1.52, -0.38);
    // Arms: left hangs, right holds the axe.
    var armL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.68, 8), jacket);
    armL.position.set(-0.48, 1.15, 0);
    armL.rotation.z = 0.15;
    var armR = new THREE.Group();
    armR.position.set(0.48, 1.42, 0);
    var armRMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.62, 8), jacket);
    armRMesh.position.y = -0.28;
    armR.add(armRMesh);
    var axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.85, 6), wood);
    axeHandle.position.set(0, -0.62, 0.12);
    axeHandle.rotation.x = 0.5;
    var axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.06), steel);
    axeHead.position.set(0, -0.3, 0.32);
    axeHead.rotation.x = 0.5;
    armR.add(axeHandle); armR.add(axeHead);
    // Torch in the left hand (hidden until built).
    var torch = new THREE.Group();
    var torchStick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.55, 6), wood);
    torchStick.position.y = -0.1;
    var torchFlame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 8),
      new THREE.MeshStandardMaterial({ color: 0xff8c1a, emissive: 0xff6a00, emissiveIntensity: 2.4 }));
    torchFlame.position.y = 0.28;
    torch.add(torchStick); torch.add(torchFlame);
    torch.position.set(-0.5, 0.75, 0.1);
    torch.visible = false;
    var torchLight = new THREE.PointLight(0xff9a3c, 0, 13, 1.8);
    torchLight.position.set(0, 0.4, 0);
    torch.add(torchLight);

    g.add(legL); g.add(legR); g.add(torso); g.add(head); g.add(cap); g.add(brim);
    g.add(pack); g.add(bedroll); g.add(armL); g.add(armR); g.add(torch);
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; } });
    return { group: g, legL: legL, legR: legR, armR: armR, armL: armL, torch: torch, torchLight: torchLight, torchFlame: torchFlame };
  }

  function createPlayer(scene, world, x, z) {
    var mesh = makePlayerMesh();
    var y = world.terrainHeight(x, z);
    mesh.group.position.set(x, y, z);
    scene.add(mesh.group);
    return {
      mesh: mesh, pos: mesh.group.position, yaw: 0, moving: false,
      swingT: -1, walkPhase: 0, sprinting: false,
      update: function (dt, input, world, state) {
        var sprint = (input.keys['ShiftLeft'] || input.keys['ShiftRight']) && state.stamina > 1;
        var speed = sprint && this.moving ? CFG.PLAYER_SPRINT : CFG.PLAYER_SPEED;
        var fwd = (input.keys['KeyW'] || input.keys['ArrowUp'] ? 1 : 0) - (input.keys['KeyS'] || input.keys['ArrowDown'] ? 1 : 0);
        var strafe = (input.keys['KeyD'] || input.keys['ArrowRight'] ? 1 : 0) - (input.keys['KeyA'] || input.keys['ArrowLeft'] ? 1 : 0);
        this.moving = (fwd !== 0 || strafe !== 0);
        this.sprinting = sprint && this.moving;
        if (this.moving) {
          var len = Math.sqrt(fwd * fwd + strafe * strafe);
          fwd /= len; strafe /= len;
          var camYaw = input.camYaw;
          var mx = (-Math.sin(camYaw) * fwd) + (Math.cos(camYaw) * strafe);
          var mz = (-Math.cos(camYaw) * fwd) + (-Math.sin(camYaw) * strafe);
          this.pos.x += mx * speed * dt;
          this.pos.z += mz * speed * dt;
          var targetYaw = Math.atan2(mx, mz);
          var dy = targetYaw - this.yaw;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          this.yaw += dy * Math.min(1, dt * 12);
          this.walkPhase += dt * (sprint ? 13 : 9);
        }
        // World bounds.
        var H = CFG.WORLD_SIZE / 2 - 2;
        this.pos.x = Math.max(-H, Math.min(H, this.pos.x));
        this.pos.z = Math.max(-H, Math.min(H, this.pos.z));
        // Circle collision with trees and rocks.
        for (var i = 0; i < world.colliders.length; i++) {
          var c = world.colliders[i];
          var dx = this.pos.x - c.x, dz = this.pos.z - c.z;
          var d2 = dx * dx + dz * dz;
          var rr = c.r + CFG.PLAYER_RADIUS;
          if (d2 < rr * rr && d2 > 0.0001) {
            var d = Math.sqrt(d2);
            this.pos.x = c.x + dx / d * rr;
            this.pos.z = c.z + dz / d * rr;
          }
        }
        this.pos.y = world.terrainHeight(this.pos.x, this.pos.z);
        this.mesh.group.rotation.y = this.yaw;
        // Walk cycle.
        var swing = this.moving ? Math.sin(this.walkPhase) * 0.55 : 0;
        this.mesh.legL.rotation.x = swing;
        this.mesh.legR.rotation.x = -swing;
        this.mesh.armL.rotation.x = -swing * 0.7;
        // Axe swing animation.
        if (this.swingT >= 0) {
          this.swingT += dt;
          var t = this.swingT / CFG.AXE_SWING_TIME;
          if (t >= 1) { this.swingT = -1; this.mesh.armR.rotation.x = 0; }
          else this.mesh.armR.rotation.x = -2.1 * Math.sin(t * Math.PI);
        }
        // Torch flame flicker.
        if (this.mesh.torch.visible) {
          var fl = 1 + Math.sin(performance.now() * 0.02) * 0.15;
          this.mesh.torchFlame.scale.set(fl, fl, fl);
          this.mesh.torchLight.intensity = 14 + Math.sin(performance.now() * 0.013) * 3;
        }
      },
      startSwing: function () { if (this.swingT < 0) this.swingT = 0; },
      setTorch: function (on) {
        this.mesh.torch.visible = on;
        this.mesh.torchLight.intensity = on ? 14 : 0;
      },
    };
  }

  /* Nearest interactable in front of the player: tree, rock, bush or wolf. */
  function nearestTarget(player, world, wolves) {
    var best = null, bestD = CFG.GATHER_RANGE + 1.6;
    function consider(x, z, kind, ref) {
      var dx = x - player.pos.x, dz = z - player.pos.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d < bestD) { bestD = d; best = { kind: kind, ref: ref, dist: d }; }
    }
    for (var i = 0; i < world.trees.length; i++) {
      var t = world.trees[i];
      if (t.alive) consider(t.x, t.z, 'tree', t);
    }
    for (var j = 0; j < world.rocks.length; j++) {
      var r = world.rocks[j];
      if (r.alive && r.mineable) consider(r.x, r.z, 'rock', r);
    }
    for (var k = 0; k < world.bushes.length; k++) {
      var b = world.bushes[k];
      if (b.alive && (b.berries > 0 || b.fiber > 0)) consider(b.x, b.z, 'bush', b);
    }
    if (wolves) {
      for (var w = 0; w < wolves.length; w++) {
        var wolf = wolves[w];
        if (wolf.alive) consider(wolf.pos.x, wolf.pos.z, 'wolf', wolf);
      }
    }
    return best;
  }

  var P = { createPlayer: createPlayer, nearestTarget: nearestTarget };
  window.WH = window.WH || {};
  window.WH.PLAYER = P;
})();
