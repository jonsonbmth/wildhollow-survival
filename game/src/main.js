/* WILDHOLLOW — boot. Fixed-timestep simulation (60 Hz), render once per frame,
   clamp huge frame deltas (tab switch, lag spikes). Pause the loop when the tab
   is hidden. */
(function () {
  'use strict';
  var canvas = document.getElementById('game');
  var params = new URLSearchParams(window.location.search);
  var seed = parseInt(params.get('seed') || '1', 10) || 1;
  if (seed <= 0) seed = 1;

  var game = window.WH.GAME.createGame(canvas, { seed: seed });
  window.__WH_GAME__ = game;

  function resize() {
    game.resize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', resize);
  resize();

  // The ?shot= scenes set up a staged frame; the plain game starts on title.
  var isShot = window.WH.SHOTS.bootShot(game);

  var STEP = 1 / 60, acc = 0, last = performance.now(), frames = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    acc += dt;
    var steps = 0;
    while (acc >= STEP && steps < 5) {
      game.update(STEP);
      acc -= STEP;
      steps++;
    }
    if (steps === 5) acc = 0;
    game.renderer.render(game.scene, game.camera);
    frames++;
    window.__WH_FRAMES__ = frames;
    if (frames === 3) window.__WH_READY__ = true;
  }
  requestAnimationFrame(frame);
  // Manual drive (headless SwiftShader throttles rAF to a stop after a few
  // frames, so the test runner steps the game itself instead of waiting on it).
  window.__WH_STEP_N__ = function (n, render) {
    for (var i = 0; i < n; i++) game.update(STEP);
    if (render !== false) game.renderer.render(game.scene, game.camera);
    frames += n; window.__WH_FRAMES__ = frames;
    return { screen: game.screen, timeInCycle: game.state.timeInCycle, wolves: game.wolves.length, hp: game.state.hp };
  };
  window.__WH_CAPTURE_NOW__ = function () {
    game.renderer.render(game.scene, game.camera);
    frames++; window.__WH_FRAMES__ = frames;
    // Composite the 2D HUD over the 3D frame: toDataURL of the WebGL canvas
    // alone would drop every DOM readout (bars, clock, inventory).
    var hud = window.__WH_DRAW_HUD2D__(game);
    var out = document.createElement('canvas');
    out.width = game.renderer.domElement.width;
    out.height = game.renderer.domElement.height;
    var octx = out.getContext('2d');
    octx.drawImage(canvas, 0, 0);
    octx.drawImage(hud, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  };
  if (isShot) window.__WH_SHOT__ = params.get('shot');
})();
