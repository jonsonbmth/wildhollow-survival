/* WILDHOLLOW — wolves. Grey, lean, glowing eyes at night. They den in the
   forest by day and hunt after dusk: they chase the player, circle a campfire
   instead of crossing it, and drop meat when beaten. */
(function () {
  'use strict';
  var THREE = window.THREE;
  var CFG = window.WH.CONFIG;

  function makeWolfMesh() {
    var g = new THREE.Group();
    var fur = new THREE.MeshStandardMaterial({ color: 0x6e7680, roughness: 0.95 });
    var dark = new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.95 });
    var eyeMat = new THREE.MeshStandardMaterial({ color: 0xffd23b, emissive: 0xffb300, emissiveIntensity: 2.5 });
    var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.85, 6, 10), fur);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.72;
    var head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.5), fur);
    head.position.set(0.72, 0.95, 0);
    var snout = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.24), dark);
    snout.position.set(0.98, 0.88, 0);
    var earL = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 4), dark);
    earL.position.set(0.6, 1.2, 0.14);
    var earR = earL.clone(); earR.position.z = -0.14;
    var eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), eyeMat);
    eyeL.position.set(0.9, 1.0, 0.14);
    var eyeR = eyeL.clone(); eyeR.position.z = -0.14;
    var tail = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.55, 6), dark);
    tail.position.set(-0.72, 0.85, 0);
    tail.rotation.z = 0.9;
    var legs = [];
    [[0.42, 0.16], [0.42, -0.16], [-0.42, 0.16], [-0.42, -0.16]].forEach(function (off) {
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.55, 6), dark);
      leg.position.set(off[0], 0.28, off[1]);
      legs.push(leg);
      g.add(leg);
    });
    g.add(body); g.add(head); g.add(snout); g.add(earL); g.add(earR);
    g.add(eyeL); g.add(eyeR); g.add(tail);
    g.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
    return { group: g, legs: legs, head: head };
  }

  function spawnWolf(scene, world, x, z) {
    var mesh = makeWolfMesh();
    mesh.group.position.set(x, world.terrainHeight(x, z), z);
    scene.add(mesh.group);
    return {
      mesh: mesh, pos: mesh.group.position, alive: true, hp: CFG.WOLF_HP,
      state: 'hunt', attackCd: 0, phase: Math.random() * 6.28, circleDir: Math.random() < 0.5 ? 1 : -1,
      update: function (dt, playerPos, world, game) {
        if (!this.alive) return;
        this.attackCd -= dt;
        var dx = playerPos.x - this.pos.x, dz = playerPos.z - this.pos.z;
        var d = Math.sqrt(dx * dx + dz * dz);
        // Afraid of fire: if a lit campfire stands between wolf and player, circle it.
        var nearFire = null;
        for (var i = 0; i < world.fires.length; i++) {
          var f = world.fires[i];
          var fdx = this.pos.x - f.x, fdz = this.pos.z - f.z;
          if (Math.sqrt(fdx * fdx + fdz * fdz) < CFG.WOLF_FEAR_FIRE_RADIUS) { nearFire = f; break; }
        }
        var vx = 0, vz = 0;
        if (nearFire && d > 3.2) {
          // Circle the fire, snarling, looking for an opening.
          var ang = Math.atan2(this.pos.z - nearFire.z, this.pos.x - nearFire.x) + this.circleDir * dt * 0.55;
          var tx = nearFire.x + Math.cos(ang) * 6.2, tz = nearFire.z + Math.sin(ang) * 6.2;
          vx = tx - this.pos.x; vz = tz - this.pos.z;
          var vl = Math.sqrt(vx * vx + vz * vz) || 1;
          vx = vx / vl * CFG.WOLF_SPEED * 0.7; vz = vz / vl * CFG.WOLF_SPEED * 0.7;
          this.state = 'circle';
        } else if (d > CFG.WOLF_ATTACK_RANGE) {
          vx = dx / d * CFG.WOLF_SPEED; vz = dz / d * CFG.WOLF_SPEED;
          this.state = 'hunt';
        } else {
          this.state = 'attack';
          if (this.attackCd <= 0) {
            this.attackCd = CFG.WOLF_ATTACK_COOLDOWN;
            game.onWolfBite(this, CFG.WOLF_DAMAGE);
          }
        }
        this.pos.x += vx * dt;
        this.pos.z += vz * dt;
        this.pos.y = world.terrainHeight(this.pos.x, this.pos.z);
        if (vx !== 0 || vz !== 0) {
          var targetYaw = Math.atan2(vx, vz) - Math.PI / 2;
          var dy = targetYaw - this.mesh.group.rotation.y;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          this.mesh.group.rotation.y += dy * Math.min(1, dt * 8);
          this.phase += dt * 11;
          var s = Math.sin(this.phase) * 0.5;
          this.mesh.legs[0].rotation.x = s; this.mesh.legs[3].rotation.x = s;
          this.mesh.legs[1].rotation.x = -s; this.mesh.legs[2].rotation.x = -s;
        }
        // Bob the head while hunting.
        this.mesh.head.position.y = 0.95 + Math.sin(this.phase * 0.5) * 0.03;
      },
      hurt: function (dmg, game) {
        this.hp -= dmg;
        if (this.hp <= 0) {
          this.alive = false;
          this.mesh.group.visible = false;
          game.onWolfKilled(this);
          return true;
        }
        return false;
      },
      remove: function (scene) { scene.remove(this.mesh.group); },
    };
  }

  /* Spawn the night's pack at the forest edge, away from the player. */
  function spawnPack(scene, world, rng, count, playerPos) {
    var pack = [];
    var placed = 0, tries = 0;
    while (placed < count && tries < 60) {
      tries++;
      var a = rng() * Math.PI * 2;
      var r = 34 + rng() * 16;
      var x = Math.cos(a) * r, z = Math.sin(a) * r;
      var dx = x - playerPos.x, dz = z - playerPos.z;
      if (Math.sqrt(dx * dx + dz * dz) < 24) continue;
      if (Math.sqrt((x - 34) * (x - 34) + (z + 30) * (z + 30)) < 18) continue;
      pack.push(spawnWolf(scene, world, x, z));
      placed++;
    }
    return pack;
  }

  var W = { spawnWolf: spawnWolf, spawnPack: spawnPack };
  window.WH = window.WH || {};
  window.WH.WOLVES = W;
})();
