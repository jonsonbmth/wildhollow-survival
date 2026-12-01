/* WILDHOLLOW — the valley. Terrain, lake, forest, rocks, bushes, sky, sun/moon,
   campfires and shelters, fire/smoke/firefly particles. Everything procedural:
   no textures, no images, no network. */
(function () {
  'use strict';
  var THREE = window.THREE;
  var RNG = window.WH.RNG;
  var CFG = window.WH.CONFIG;

  var SIZE = CFG.WORLD_SIZE, HALF = SIZE / 2;
  var LAKE = { x: 34, z: -30, r: 16 };

  function terrainHeight(x, z, seed) {
    var d = Math.sqrt(x * x + z * z);
    var edge = Math.max(0, (d - 52) / 14);            // rim hills bowl the valley in
    var h = RNG.fbm(x * 0.018 + 40, z * 0.018 + 40, seed, 4) * 7.5 - 2.2;
    h += RNG.fbm(x * 0.09 + 7, z * 0.09 + 3, seed + 7, 2) * 0.9;
    h += edge * edge * 9;
    // Flatten a lake basin in the north-east.
    var dl = Math.sqrt((x - LAKE.x) * (x - LAKE.x) + (z - LAKE.z) * (z - LAKE.z));
    if (dl < LAKE.r + 8) {
      var t = Math.max(0, (dl - LAKE.r) / 8);
      h = h * t + (-1.6) * (1 - t);
    }
    return h;
  }

  function makeTerrain(scene, seed) {
    var seg = 110;
    var geo = new THREE.PlaneGeometry(SIZE + 30, SIZE + 30, seg, seg);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var cGrass = new THREE.Color(0x5da244), cGrass2 = new THREE.Color(0x79b657),
        cDry = new THREE.Color(0xa8b45a), cSand = new THREE.Color(0xd9c489),
        cRock = new THREE.Color(0x8a8d90), tmp = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i);
      var h = terrainHeight(x, z, seed);
      pos.setY(i, h);
      var n = RNG.fbm(x * 0.06 + 11, z * 0.06 + 5, seed + 21, 3);
      tmp.copy(cGrass).lerp(cGrass2, n);
      if (n > 0.72) tmp.lerp(cDry, (n - 0.72) * 2.2);
      var dl = Math.sqrt((x - LAKE.x) * (x - LAKE.x) + (z - LAKE.z) * (z - LAKE.z));
      if (dl < LAKE.r + 4) tmp.lerp(cSand, Math.max(0, 1 - (dl - LAKE.r) / 4) * 0.85);
      if (h > 6.5) tmp.lerp(cRock, Math.min(1, (h - 6.5) / 3));
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    var mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  function makeLake(scene, seed) {
    var y = -1.15;
    var geo = new THREE.CircleGeometry(LAKE.r, 40);
    geo.rotateX(-Math.PI / 2);
    var mat = new THREE.MeshStandardMaterial({ color: 0x3f9fd8, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88 });
    var lake = new THREE.Mesh(geo, mat);
    lake.position.set(LAKE.x, y, LAKE.z);
    lake.receiveShadow = true;
    scene.add(lake);
    // Sandy shore ring.
    var ring = new THREE.Mesh(new THREE.RingGeometry(LAKE.r - 0.5, LAKE.r + 3.2, 40),
      new THREE.MeshStandardMaterial({ color: 0xdcc78e, roughness: 1 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(LAKE.x, -1.05, LAKE.z);
    ring.receiveShadow = true;
    scene.add(ring);
    return lake;
  }

  function scatterPositions(rng, count, minR, maxR, avoidLake) {
    var out = [];
    var tries = 0;
    while (out.length < count && tries < count * 30) {
      tries++;
      var x = (rng() * 2 - 1) * HALF * 0.96;
      var z = (rng() * 2 - 1) * HALF * 0.96;
      var d = Math.sqrt(x * x + z * z);
      if (d < minR || d > maxR) continue;
      if (avoidLake) {
        var dl = Math.sqrt((x - LAKE.x) * (x - LAKE.x) + (z - LAKE.z) * (z - LAKE.z));
        if (dl < LAKE.r + 4) continue;
      }
      var ok = true;
      for (var i = 0; i < out.length; i++) {
        var dx = out[i].x - x, dz = out[i].z - z;
        if (dx * dx + dz * dz < 3.2 * 3.2) { ok = false; break; }
      }
      if (ok) out.push({ x: x, z: z });
    }
    return out;
  }

  function buildWorld(scene, seed) {
    var rng = RNG.mulberry32(seed);
    var W = { seed: seed, trees: [], rocks: [], bushes: [], colliders: [], structures: [], fires: [] };
    // Distance haze: far rock hills melt into the pale horizon instead of
    // reading as a dark storm band across the top of the frame.
    scene.fog = new THREE.Fog(0xcfeef7, 35, 110);
    makeTerrain(scene, seed);
    var lakeMesh = makeLake(scene, seed);
    W._lakeMat = lakeMesh.material;

    // --- Snow-capped mountains ringing the valley (depth on the horizon). ---
    (function makeMountains() {
      var rockMat = new THREE.MeshStandardMaterial({ color: 0x6f7d8c, roughness: 1, flatShading: true });
      var snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.9, flatShading: true });
      for (var mi = 0; mi < 11; mi++) {
        var ang = (mi / 11) * Math.PI * 2 + rng() * 0.3;
        var mr = 70 + rng() * 12;
        var mx = Math.cos(ang) * mr, mz = Math.sin(ang) * mr;
        var baseY = terrainHeight(mx, mz, seed) - 2;
        var mh = 22 + rng() * 14, mw = 15 + rng() * 9;
        var peak = new THREE.Mesh(new THREE.ConeGeometry(mw, mh, 6), rockMat);
        peak.position.set(mx, baseY + mh / 2, mz);
        peak.rotation.y = rng() * Math.PI;
        scene.add(peak);
        var cap = new THREE.Mesh(new THREE.ConeGeometry(mw * 0.45, mh * 0.36, 6), snowMat);
        cap.position.set(mx, baseY + mh - mh * 0.18, mz);
        cap.rotation.y = peak.rotation.y;
        scene.add(cap);
      }
    })();

    // --- Pine forest: instanced trunks + foliage cones. ---
    var treeSpots = scatterPositions(rng, 150, 14, 62, true);
    var trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.2, 7);
    var trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1 });
    var folGeo = new THREE.ConeGeometry(1.7, 4.6, 8);
    var folMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.9 });
    var folGeo2 = new THREE.ConeGeometry(1.25, 3.2, 8);
    var folMat2 = new THREE.MeshStandardMaterial({ color: 0x388e3c, roughness: 0.9 });
    var trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
    var fols = new THREE.InstancedMesh(folGeo, folMat, treeSpots.length);
    var fols2 = new THREE.InstancedMesh(folGeo2, folMat2, treeSpots.length);
    trunks.castShadow = true; fols.castShadow = true; fols2.castShadow = true;
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    var eul = new THREE.Euler();
    treeSpots.forEach(function (spot, i) {
      var y = terrainHeight(spot.x, spot.z, seed);
      var sc = 0.8 + rng() * 0.9;
      var rot = rng() * Math.PI * 2;
      eul.set(0, rot, 0); q.setFromEuler(eul);
      p.set(spot.x, y + 1.1 * sc, spot.z); s.set(sc, sc, sc);
      m.compose(p, q, s); trunks.setMatrixAt(i, m);
      p.set(spot.x, y + (2.2 + 2.1) * sc, spot.z);
      m.compose(p, q, s); fols.setMatrixAt(i, m);
      p.set(spot.x, y + (2.2 + 4.0) * sc, spot.z);
      m.compose(p, q, s); fols2.setMatrixAt(i, m);
      W.trees.push({ x: spot.x, z: spot.z, y: y, scale: sc, hits: CFG.TREE_HITS, index: i, alive: true });
      W.colliders.push({ x: spot.x, z: spot.z, r: 0.55 * sc });
    });
    scene.add(trunks); scene.add(fols); scene.add(fols2);
    W._treeMeshes = { trunks: trunks, fols: fols, fols2: fols2 };

    // --- Birch trees: pale trunks, light yellow-green crowns (variety). ---
    var birchSpots = scatterPositions(rng, 26, 12, 60, true);
    var bTrunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 2.0, 6);
    var bTrunkMat = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 1 });
    var bFolGeo = new THREE.ConeGeometry(1.5, 3.6, 8);
    var bFolMat = new THREE.MeshStandardMaterial({ color: 0x8fbf3f, roughness: 0.9 });
    var bFolGeo2 = new THREE.ConeGeometry(1.05, 2.6, 8);
    var bFolMat2 = new THREE.MeshStandardMaterial({ color: 0xa5cf4a, roughness: 0.9 });
    var bTrunks = new THREE.InstancedMesh(bTrunkGeo, bTrunkMat, birchSpots.length);
    var bFols = new THREE.InstancedMesh(bFolGeo, bFolMat, birchSpots.length);
    var bFols2 = new THREE.InstancedMesh(bFolGeo2, bFolMat2, birchSpots.length);
    bTrunks.castShadow = true; bFols.castShadow = true; bFols2.castShadow = true;
    birchSpots.forEach(function (spot, i) {
      var y = terrainHeight(spot.x, spot.z, seed);
      var sc = 0.75 + rng() * 0.8;
      var rot = rng() * Math.PI * 2;
      eul.set(0, rot, 0); q.setFromEuler(eul);
      p.set(spot.x, y + 1.0 * sc, spot.z); s.set(sc, sc, sc);
      m.compose(p, q, s); bTrunks.setMatrixAt(i, m);
      p.set(spot.x, y + (2.0 + 1.7) * sc, spot.z);
      m.compose(p, q, s); bFols.setMatrixAt(i, m);
      p.set(spot.x, y + (2.0 + 3.2) * sc, spot.z);
      m.compose(p, q, s); bFols2.setMatrixAt(i, m);
      W.colliders.push({ x: spot.x, z: spot.z, r: 0.5 * sc });
    });
    scene.add(bTrunks); scene.add(bFols); scene.add(bFols2);

    // Stump pool for felled trees.
    var stumpGeo = new THREE.CylinderGeometry(0.34, 0.4, 0.5, 8);
    var stumpMat = new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 1 });
    var stumps = new THREE.InstancedMesh(stumpGeo, stumpMat, treeSpots.length);
    stumps.count = 0;
    scene.add(stumps);
    W._stumps = stumps; W._stumpCount = 0;

    // --- Rocks: grey boulders, some mineable. ---
    var rockSpots = scatterPositions(rng, 42, 8, 60, true);
    var rockGeo = new THREE.DodecahedronGeometry(1, 0);
    var rockMat = new THREE.MeshStandardMaterial({ color: 0x8d9296, roughness: 0.95, flatShading: true });
    var rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
    rocks.castShadow = true; rocks.receiveShadow = true;
    rockSpots.forEach(function (spot, i) {
      var y = terrainHeight(spot.x, spot.z, seed);
      var sc = 0.6 + rng() * 1.1;
      eul.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4); q.setFromEuler(eul);
      p.set(spot.x, y + 0.35 * sc, spot.z); s.set(sc, sc * 0.75, sc);
      m.compose(p, q, s); rocks.setMatrixAt(i, m);
      var mineable = i < 16;
      W.rocks.push({ x: spot.x, z: spot.z, y: y, scale: sc, hits: CFG.ROCK_HITS, index: i, mineable: mineable, alive: true });
      W.colliders.push({ x: spot.x, z: spot.z, r: 0.9 * sc });
    });
    scene.add(rocks);
    W._rockMesh = rocks;

    // --- Berry bushes with red berries. ---
    var bushSpots = scatterPositions(rng, 20, 10, 58, true);
    var bushGeo = new THREE.SphereGeometry(0.9, 8, 6);
    var bushMat = new THREE.MeshStandardMaterial({ color: 0x2f6b2a, roughness: 1 });
    var berryGeo = new THREE.SphereGeometry(0.14, 6, 5);
    var berryMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.4, emissive: 0x481016 });
    var bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushSpots.length);
    var berries = new THREE.InstancedMesh(berryGeo, berryMat, bushSpots.length * 5);
    bushes.castShadow = true;
    var bi = 0;
    bushSpots.forEach(function (spot, i) {
      var y = terrainHeight(spot.x, spot.z, seed);
      var sc = 0.8 + rng() * 0.7;
      eul.set(0, rng() * Math.PI * 2, 0); q.setFromEuler(eul);
      p.set(spot.x, y + 0.55 * sc, spot.z); s.set(sc, sc * 0.8, sc);
      m.compose(p, q, s); bushes.setMatrixAt(i, m);
      for (var b = 0; b < 5; b++) {
        p.set(spot.x + (rng() - 0.5) * 1.4 * sc, y + (0.5 + rng() * 0.7) * sc, spot.z + (rng() - 0.5) * 1.4 * sc);
        s.set(1, 1, 1); m.compose(p, q, s); berries.setMatrixAt(bi++, m);
      }
      W.bushes.push({ x: spot.x, z: spot.z, y: y, berries: CFG.BERRY_PER_BUSH, fiber: CFG.FIBER_PER_BUSH, index: i, alive: true });
    });
    berries.count = bi;
    scene.add(bushes); scene.add(berries);
    W._bushMeshes = { bushes: bushes, berries: berries };

    // --- Grass tufts + wildflowers (bright, cheerful meadow). ---
    var grassGeo = new THREE.ConeGeometry(0.16, 0.7, 5);
    var grassMat = new THREE.MeshStandardMaterial({ color: 0x7cc95a, roughness: 1 });
    var grass = new THREE.InstancedMesh(grassGeo, grassMat, 550);
    for (var g = 0; g < 550; g++) {
      var gx = (rng() * 2 - 1) * HALF * 0.95, gz = (rng() * 2 - 1) * HALF * 0.95;
      var gy = terrainHeight(gx, gz, seed);
      eul.set((rng() - 0.5) * 0.4, rng() * Math.PI * 2, (rng() - 0.5) * 0.4); q.setFromEuler(eul);
      var gs = 0.7 + rng() * 0.9;
      p.set(gx, gy + 0.3 * gs, gz); s.set(gs, gs, gs);
      m.compose(p, q, s); grass.setMatrixAt(g, m);
    }
    scene.add(grass);
    var flowerGeo = new THREE.IcosahedronGeometry(0.09, 0);
    var flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    var flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, 130);
    var flowerColors = [new THREE.Color(0xffd93b), new THREE.Color(0xffffff), new THREE.Color(0xff8fb3), new THREE.Color(0xb388ff)];
    for (var f = 0; f < 130; f++) {
      var fx = (rng() * 2 - 1) * HALF * 0.9, fz = (rng() * 2 - 1) * HALF * 0.9;
      var fy = terrainHeight(fx, fz, seed);
      eul.set(0, rng() * Math.PI * 2, 0); q.setFromEuler(eul);
      p.set(fx, fy + 0.28, fz); s.set(1, 1, 1);
      m.compose(p, q, s); flowers.setMatrixAt(f, m);
      flowers.setColorAt(f, flowerColors[f % flowerColors.length]);
    }
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    scene.add(flowers);

    // --- Soft round sprite for particles and stars (square points look blocky). ---
    var dotTex = (function () {
      var c = document.createElement('canvas'); c.width = c.height = 64;
      var g2 = c.getContext('2d');
      var grd = g2.createRadialGradient(32, 32, 2, 32, 32, 30);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.5, 'rgba(255,255,255,0.55)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g2.fillStyle = grd; g2.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();

    // --- Sky: gradient dome + sun + moon + stars + drifting clouds. ---
    var skyUniforms = {
      topColor: { value: new THREE.Color(0x3d8fd1) },
      horizonColor: { value: new THREE.Color(0xcfeef7) },
      offset: { value: 0.25 }, exponent: { value: 0.7 },
    };
    var skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 topColor; uniform vec3 horizonColor; uniform float offset; uniform float exponent; varying vec3 vP;' +
        'void main(){ float h = normalize(vP + vec3(0.0, offset, 0.0)).y; vec3 c = mix(horizonColor, topColor, pow(max(h, 0.0), exponent)); c = pow(c, vec3(1.0 / 2.2)); gl_FragColor = vec4(c, 1.0); }',
    });
    var sky = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 16), skyMat);
    scene.add(sky);
    var sun = new THREE.Mesh(new THREE.CircleGeometry(12, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe9a3, fog: false }));
    scene.add(sun);
    var moon = new THREE.Mesh(new THREE.CircleGeometry(7, 24),
      new THREE.MeshBasicMaterial({ color: 0xe8eefc, fog: false }));
    scene.add(moon);
    var starGeo = new THREE.BufferGeometry();
    var starPos = new Float32Array(420 * 3);
    for (var st = 0; st < 420; st++) {
      var th = rng() * Math.PI * 2, ph = rng() * Math.PI * 0.42;
      var r = 300;
      starPos[st * 3] = r * Math.sin(ph) * Math.cos(th);
      starPos[st * 3 + 1] = r * Math.cos(ph) + 10;
      starPos[st * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    var stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, map: dotTex, transparent: true, opacity: 0, fog: false }));
    scene.add(stars);
    var clouds = [];
    var cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, fog: true });
    for (var c = 0; c < 14; c++) {
      var grp = new THREE.Group();
      var puffs = 3 + Math.floor(rng() * 3);
      for (var pu = 0; pu < puffs; pu++) {
        var puff = new THREE.Mesh(new THREE.SphereGeometry(3.5 + rng() * 2.5, 10, 8), cloudMat);
        puff.position.set((rng() - 0.5) * 12, (rng() - 0.5) * 1.6, (rng() - 0.5) * 6);
        puff.scale.y = 0.45;
        grp.add(puff);
      }
      grp.position.set((rng() * 2 - 1) * 130, 30 + rng() * 14, (rng() * 2 - 1) * 130);
      scene.add(grp);
      clouds.push({ grp: grp, speed: 0.6 + rng() * 0.9 });
    }

    // --- Lights. ---
    var sunLight = new THREE.DirectionalLight(0xfff2d0, 2.6);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.left = -70; sunLight.shadow.camera.right = 70;
    sunLight.shadow.camera.top = 70; sunLight.shadow.camera.bottom = -70;
    sunLight.shadow.camera.far = 260;
    sunLight.shadow.bias = -0.0006;
    scene.add(sunLight);
    scene.add(sunLight.target);
    var hemi = new THREE.HemisphereLight(0xbfe3ff, 0x4a7a3a, 0.9);
    scene.add(hemi);
    var amb = new THREE.AmbientLight(0xffffff, 0.12);
    scene.add(amb);

    // --- Particles: fire, smoke, fireflies (one Points cloud each). ---
    function makePoints(n, size, color, opacity) {
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      var pts = new THREE.Points(g, new THREE.PointsMaterial({ color: color, size: size, map: dotTex, transparent: true, opacity: opacity, depthWrite: false }));
      pts.frustumCulled = false;
      scene.add(pts);
      return pts;
    }
    var firePts = makePoints(90, 0.35, 0xffa63d, 0.95);
    var smokePts = makePoints(60, 1.6, 0x9aa0a6, 0.4);
    var flyPts = makePoints(70, 0.32, 0xd8ff7a, 0.9);
    W.particles = { fire: { pts: firePts, seeds: [] }, smoke: { pts: smokePts, seeds: [] }, flies: { pts: flyPts, seeds: [] } };
    for (var pi = 0; pi < 90; pi++) W.particles.fire.seeds.push({ a: rng() * 6.28, r: rng(), s: 0.5 + rng() });
    for (var si = 0; si < 60; si++) W.particles.smoke.seeds.push({ a: rng() * 6.28, r: rng(), s: 0.4 + rng() * 0.8 });
    for (var fi = 0; fi < 70; fi++) W.particles.flies.seeds.push({ x: (rng() * 2 - 1) * 40, z: (rng() * 2 - 1) * 40, y: 1 + rng() * 3, p: rng() * 6.28, s: 0.5 + rng() });

    // --- Gather/hit bursts: short-lived colored chips (chop, mine, pick). ---
    var burstGeo = new THREE.BufferGeometry();
    var BN = 240;
    burstGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BN * 3), 3));
    burstGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(BN * 3), 3));
    var burstPts = new THREE.Points(burstGeo, new THREE.PointsMaterial({ size: 0.28, map: dotTex, transparent: true, opacity: 0.95, depthWrite: false, vertexColors: true }));
    burstPts.frustumCulled = false;
    scene.add(burstPts);
    W._bursts = { pts: burstPts, items: [], n: BN };
    (function () { var a = burstGeo.attributes.position.array; for (var bi = 0; bi < BN; bi++) a[bi * 3 + 1] = -999; })();
    W.spawnBurst = function (x, y, z, hex, count) {
      var col = new THREE.Color(hex);
      for (var k = 0; k < count; k++) {
        var a2 = Math.random() * Math.PI * 2, up = 1.5 + Math.random() * 2.5, out = 0.8 + Math.random() * 1.8;
        W._bursts.items.push({ x: x, y: y, z: z, vx: Math.cos(a2) * out, vy: up, vz: Math.sin(a2) * out, life: 1.1, r: col.r, g: col.g, b: col.b });
      }
      if (W._bursts.items.length > W._bursts.n) W._bursts.items.splice(0, W._bursts.items.length - W._bursts.n);
    };

    W.scene = scene;
    W.lights = { sun: sunLight, hemi: hemi, amb: amb };
    W.sky = { mat: skyMat, uniforms: skyUniforms, sun: sun, moon: moon, stars: stars, clouds: clouds, cloudMat: cloudMat };
    W.terrainHeight = function (x, z) { return terrainHeight(x, z, seed); };
    W.fellTree = function (tree) {
      var zero = new THREE.Matrix4().makeScale(0, 0, 0);
      W._treeMeshes.trunks.setMatrixAt(tree.index, zero);
      W._treeMeshes.fols.setMatrixAt(tree.index, zero);
      W._treeMeshes.fols2.setMatrixAt(tree.index, zero);
      W._treeMeshes.trunks.instanceMatrix.needsUpdate = true;
      W._treeMeshes.fols.instanceMatrix.needsUpdate = true;
      W._treeMeshes.fols2.instanceMatrix.needsUpdate = true;
      var m2 = new THREE.Matrix4();
      m2.makeTranslation(tree.x, tree.y + 0.25, tree.z);
      W._stumps.setMatrixAt(W._stumpCount++, m2);
      W._stumps.count = W._stumpCount;
      W._stumps.instanceMatrix.needsUpdate = true;
      tree.alive = false;
    };
    W.shrinkRock = function (rock) {
      var m3 = new THREE.Matrix4();
      var e = new THREE.Euler(0, 0, 0), q3 = new THREE.Quaternion().setFromEuler(e);
      m3.compose(new THREE.Vector3(rock.x, rock.y + 0.15 * rock.scale, rock.z), q3, new THREE.Vector3(rock.scale * 0.45, rock.scale * 0.32, rock.scale * 0.45));
      W._rockMesh.setMatrixAt(rock.index, m3);
      W._rockMesh.instanceMatrix.needsUpdate = true;
      rock.alive = false;
    };
    W.hideBerries = function (bush) {
      bush.alive = false;
    };
    return W;
  }

  /* Build a structure at (x, z). kind: campfire | shelter | signal | torch-stand.
     Returns { group, kind, x, z, light? }. */
  function buildStructure(world, kind, x, z) {
    var scene = world.scene;
    var y = world.terrainHeight(x, z);
    var grp = new THREE.Group();
    grp.position.set(x, y, z);
    var stoneMat = new THREE.MeshStandardMaterial({ color: 0x8d9296, roughness: 1, flatShading: true });
    var woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 1 });
    var clothMat = new THREE.MeshStandardMaterial({ color: 0xd97b2e, roughness: 0.9, side: THREE.DoubleSide });
    var light = null;
    if (kind === 'campfire' || kind === 'signal') {
      var big = kind === 'signal';
      var ringR = big ? 1.5 : 0.95;
      for (var i = 0; i < (big ? 10 : 8); i++) {
        var a = (i / (big ? 10 : 8)) * Math.PI * 2;
        var stone = new THREE.Mesh(new THREE.DodecahedronGeometry(big ? 0.42 : 0.3, 0), stoneMat);
        stone.position.set(Math.cos(a) * ringR, 0.2, Math.sin(a) * ringR);
        stone.castShadow = true;
        grp.add(stone);
      }
      var logs = big ? 6 : 4;
      for (var l = 0; l < logs; l++) {
        var la = (l / logs) * Math.PI * 2 + 0.4;
        var log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, big ? 2.6 : 1.5, 6), woodMat);
        log.position.set(Math.cos(la) * 0.35, (big ? 1.0 : 0.55), Math.sin(la) * 0.35);
        log.rotation.z = Math.cos(la) * 0.6;
        log.rotation.x = -Math.sin(la) * 0.6;
        log.castShadow = true;
        grp.add(log);
      }
      var flame = new THREE.Mesh(new THREE.ConeGeometry(big ? 0.75 : 0.5, big ? 2.0 : 1.3, 8),
        new THREE.MeshStandardMaterial({ color: 0xff8c1a, emissive: 0xff6a00, emissiveIntensity: 2.2, roughness: 0.6 }));
      flame.position.y = big ? 1.5 : 0.95;
      flame.name = 'flame';
      grp.add(flame);
      light = new THREE.PointLight(0xff9a3c, big ? 90 : 45, big ? 34 : 20, 1.8);
      light.position.y = big ? 2.2 : 1.4;
      grp.add(light);
      world.fires.push({ x: x, z: z, y: y, big: big, flame: flame, light: light });
    } else if (kind === 'shelter') {
      var postGeo = new THREE.CylinderGeometry(0.12, 0.14, 2.4, 6);
      [[-1.4, 0], [1.4, 0]].forEach(function (off) {
        var post = new THREE.Mesh(postGeo, woodMat);
        post.position.set(off[0], 1.2, off[1] - 0.9);
        post.castShadow = true;
        grp.add(post);
      });
      var roof = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.9), clothMat);
      roof.position.set(0, 1.55, 0.15);
      roof.rotation.x = -Math.PI / 2 + 0.62;
      roof.castShadow = true; roof.receiveShadow = true;
      grp.add(roof);
      // Ridge pole + back wall so the lean-to reads as a tent, not a plank.
      var ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.8, 6), woodMat);
      ridge.rotation.z = Math.PI / 2;
      ridge.position.set(0, 2.15, -0.85);
      ridge.castShadow = true;
      grp.add(ridge);
      var back = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.6), clothMat);
      back.position.set(0, 1.05, -1.15);
      back.rotation.x = 0.25;
      back.castShadow = true;
      grp.add(back);
      var bed = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.25, 2.2), new THREE.MeshStandardMaterial({ color: 0x7a9a4a, roughness: 1 }));
      bed.position.set(0, 0.15, 0.1);
      grp.add(bed);
    }
    scene.add(grp);
    var rec = { group: grp, kind: kind, x: x, z: z, y: y, light: light, lit: kind !== 'signal' };
    world.structures.push(rec);
    return rec;
  }

  /* Day/night lighting. t: 0..1 across the whole day+night cycle; dayFrac: daylight share. */
  function updateDayNight(world, t, dayFrac) {
    var isDay = t < dayFrac;
    var dayT = isDay ? t / dayFrac : 0;
    var nightT = isDay ? 0 : (t - dayFrac) / (1 - dayFrac);
    var sunAngle = isDay ? (dayT * Math.PI) : Math.PI;
    var sunEl = Math.sin(dayT * Math.PI);
    var L = world.lights, S = world.sky;
    // Sun position arcs east -> west.
    var sx = Math.cos(dayT * Math.PI) * -120, sy = 20 + sunEl * 110, sz = -60;
    L.sun.position.set(sx, Math.max(8, sy), sz);
    L.sun.target.position.set(0, 0, 0);
    if (isDay) {
      var warm = 1 - sunEl; // golden at dawn/dusk
      L.sun.color.setHSL(0.09 + warm * 0.02, 0.85, 0.6 + sunEl * 0.12);
      L.sun.intensity = 0.7 + sunEl * 2.1;
      L.hemi.intensity = 0.55 + sunEl * 0.5;
      L.amb.intensity = 0.1 + sunEl * 0.06;
      S.uniforms.topColor.value.setHSL(0.58, 0.66, 0.36 + sunEl * 0.18);
      S.uniforms.horizonColor.value.setHSL(0.08, 0.5, 0.68 + sunEl * 0.1);
      if (world.scene.fog) world.scene.fog.color.setHSL(0.08, 0.5, 0.68 + sunEl * 0.1);
      if (world._lakeMat) world._lakeMat.color.setHex(0x3f9fd8);
      S.stars.material.opacity = 0;
      S.cloudMat.color.setHex(0xffffff); S.cloudMat.opacity = 0.92;
      S.sun.visible = true; S.moon.visible = false;
      S.sun.position.set(sx * 2.2, Math.max(30, sy * 2.2), sz * 2.2);
    } else {
      var moonEl = Math.sin(nightT * Math.PI);
      L.sun.color.setHex(0x9db8e8);
      L.sun.intensity = 0.35 + moonEl * 0.25;
      L.hemi.intensity = 0.22;
      L.amb.intensity = 0.1;
      S.uniforms.topColor.value.setHex(0x0b1e3a);
      S.uniforms.horizonColor.value.setHex(0x274069);
      if (world.scene.fog) world.scene.fog.color.setHex(0x274069);
      if (world._lakeMat) world._lakeMat.color.setHex(0x1c3049);
      S.stars.material.opacity = 0.25 + moonEl * 0.65;
      S.cloudMat.color.setHex(0x33415e); S.cloudMat.opacity = 0.6;
      S.sun.visible = false; S.moon.visible = true;
      S.moon.position.set(Math.cos(nightT * Math.PI) * -220, 40 + moonEl * 120, -130);
    }
    // Firelight reads far stronger after dark: bigger pools of warm light.
    world.fires.forEach(function (f) {
      if (f.light) f.light.distance = (f.big ? 34 : 20) * (isDay ? 1 : 1.35);
      if (f.flame) f.flame.material.emissiveIntensity = isDay ? 2.2 : 3.4;
    });
    return isDay;
  }

  function animateParticles(world, time, dt, playerPos, night) {
    var P = world.particles;
    var fp = P.fire.pts.geometry.attributes.position;
    var sp = P.smoke.pts.geometry.attributes.position;
    var lp = P.flies.pts.geometry.attributes.position;
    var fireCount = 0;
    world.fires.forEach(function (f) {
      var n = f.big ? 40 : 26;
      for (var i = 0; i < n && fireCount < 90; i++) {
        var s = P.fire.seeds[fireCount];
        var cyc = (time * (0.9 + s.s * 0.7) + s.r) % 1;
        fp.array[fireCount * 3] = f.x + Math.cos(s.a) * s.r * 0.55;
        fp.array[fireCount * 3 + 1] = f.y + 0.6 + cyc * (f.big ? 2.6 : 1.7);
        fp.array[fireCount * 3 + 2] = f.z + Math.sin(s.a) * s.r * 0.55;
        fireCount++;
      }
    });
    fp.needsUpdate = true;
    P.fire.pts.visible = fireCount > 0;
    var smokeCount = 0;
    world.fires.forEach(function (f) {
      if (!f.big) return;
      for (var j = 0; j < 30 && smokeCount < 60; j++) {
        var s2 = P.smoke.seeds[smokeCount];
        var cyc2 = (time * 0.16 * s2.s + s2.r) % 1;
        sp.array[smokeCount * 3] = f.x + Math.cos(s2.a) * (0.4 + cyc2 * 2.2) + Math.sin(time * 0.4) * cyc2;
        sp.array[smokeCount * 3 + 1] = f.y + 1.5 + cyc2 * CFG.SIGNAL_SMOKE_HEIGHT;
        sp.array[smokeCount * 3 + 2] = f.z + Math.sin(s2.a) * (0.4 + cyc2 * 2.2);
        smokeCount++;
      }
    });
    sp.needsUpdate = true;
    P.smoke.pts.visible = smokeCount > 0;
    // Fireflies wander near the player at night.
    for (var k = 0; k < 70; k++) {
      var s3 = P.flies.seeds[k];
      lp.array[k * 3] = playerPos.x + Math.sin(time * 0.5 * s3.s + s3.p) * 14 + s3.x * 0.3;
      lp.array[k * 3 + 1] = s3.y + Math.sin(time * 0.9 * s3.s + s3.p) * 0.8;
      lp.array[k * 3 + 2] = playerPos.z + Math.cos(time * 0.4 * s3.s + s3.p) * 14 + s3.z * 0.3;
    }
    lp.needsUpdate = true;
    P.flies.pts.visible = night;
    // Flame flicker (firelight is stronger at night).
    world.fires.forEach(function (f) {
      var fl = 1 + Math.sin(time * 11 + f.x) * 0.12 + Math.sin(time * 23 + f.z) * 0.07;
      f.flame.scale.set(fl, fl * (1 + Math.sin(time * 7) * 0.08), fl);
      if (f.light) f.light.intensity = (f.big ? 90 : 45) * (0.9 + Math.sin(time * 9 + f.x * 2) * 0.12) * (night ? 1.6 : 1);
    });
    // Lake shimmer: a slow glint rolling across the water.
    if (world._lakeMat) world._lakeMat.opacity = 0.86 + Math.sin(time * 0.6) * 0.03;
    // Gather bursts: chips fly out and fall.
    (function () {
      var bp = world._bursts.pts.geometry.attributes.position;
      var bc = world._bursts.pts.geometry.attributes.color;
      var items = world._bursts.items;
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        it.life -= dt; it.vy -= 9 * dt;
        it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
        if (it.y < 0.1) it.y = 0.1;
      }
      world._bursts.items = items.filter(function (it) { return it.life > 0; });
      var arr = world._bursts.items;
      for (var j = 0; j < world._bursts.n; j++) {
        if (j < arr.length) {
          bp.array[j * 3] = arr[j].x; bp.array[j * 3 + 1] = arr[j].y; bp.array[j * 3 + 2] = arr[j].z;
          bc.array[j * 3] = arr[j].r; bc.array[j * 3 + 1] = arr[j].g; bc.array[j * 3 + 2] = arr[j].b;
        } else { bp.array[j * 3 + 1] = -999; }
      }
      bp.needsUpdate = true; bc.needsUpdate = true;
    })();
    // Clouds drift.
    world.sky.clouds.forEach(function (c) {
      c.grp.position.x += c.speed * dt;
      if (c.grp.position.x > 140) c.grp.position.x = -140;
    });
  }

  var W = {
    buildWorld: buildWorld, buildStructure: buildStructure,
    updateDayNight: updateDayNight, animateParticles: animateParticles,
    terrainHeight: terrainHeight, LAKE: LAKE,
  };
  window.WH = window.WH || {};
  window.WH.WORLD = W;
})();
