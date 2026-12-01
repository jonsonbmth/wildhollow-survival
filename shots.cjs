/* WILDHOLLOW — screenshot runner + headless smoke test.
   Headless SwiftShader throttles requestAnimationFrame to a stop after a few
   frames, so this runner drives the game itself: it polls readiness with
   evaluate (never waitForFunction's rAF polling), steps the simulation with
   window.__WH_STEP_N__, and captures frames with __WH_CAPTURE_NOW__ (a
   synchronous render + toDataURL, which never touches the compositor).
   Usage: node shots.cjs [--shots-only]   (run from ~/workspace/makefun/survival-game)
   Writes PNGs to screenshots/ (repo, later converted to JPEG) and to
   ~/workspace/makefun/previews/ (PNG, for the human to look at).
*/
'use strict';
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = __dirname;
const GAME_DIR = path.join(ROOT, 'game');
const SHOTS = JSON.parse(fs.readFileSync(path.join(ROOT, 'shots.json'), 'utf8'));
const PREVIEWS = '/home/hatch/workspace/makefun/previews';
const PORT = 8123;

function serve() {
  return new Promise((resolve, reject) => {
    const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', GAME_DIR], { stdio: 'ignore' });
    srv.on('error', reject);
    const t0 = Date.now();
    const tick = () => {
      fetch('http://127.0.0.1:' + PORT + '/index.html').then((r) => {
        if (r.ok) resolve(srv);
        else if (Date.now() - t0 > 15000) reject(new Error('server did not come up'));
        else setTimeout(tick, 300);
      }).catch(() => {
        if (Date.now() - t0 > 15000) reject(new Error('server did not come up'));
        else setTimeout(tick, 300);
      });
    };
    tick();
  });
}

/* Poll an in-page condition with evaluate (rAF-independent). */
async function pollFor(page, fn, timeoutMs, label) {
  const t0 = Date.now();
  for (;;) {
    const ok = await page.evaluate(fn).catch(() => false);
    if (ok) return true;
    if (Date.now() - t0 > timeoutMs) throw new Error('timed out waiting for ' + label);
    await new Promise((r) => setTimeout(r, 700));
  }
}

async function main() {
  const shotsOnly = process.argv.includes('--shots-only');
  const srv = await serve();
  const errors = [];
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'],
    });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

    // ---- 1. Shots ----
    for (const shot of SHOTS) {
      const url = 'http://127.0.0.1:' + PORT + '/index.html' + shot.query;
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 300000 });
      await pollFor(page, () => window.__WH_SHOT_READY__ === true, 300000, 'shot ready ' + shot.name);
      // Settle the scene with a few manual steps (fire, particles, shadows).
      await page.evaluate(() => window.__WH_STEP_N__(30, true));
      const dataUrl = await page.evaluate(() => window.__WH_CAPTURE_NOW__(), { timeout: 300000 });
      if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
        errors.push('shot ' + shot.name + ' capture failed: ' + String(dataUrl).slice(0, 120));
        continue;
      }
      const buf = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
      const pngName = shot.name.replace(/\.jpg$/i, '.png');
      const repoPng = path.join(ROOT, 'screenshots', pngName);
      const prevPng = path.join(PREVIEWS, 'survival-' + pngName);
      fs.writeFileSync(repoPng, buf);
      fs.writeFileSync(prevPng, buf);
      console.log('shot ' + shot.name + ' -> ' + pngName + ' (' + buf.length + ' bytes)');
      if (buf.length < 30000) errors.push('shot ' + shot.name + ' suspiciously small (' + buf.length + ' bytes) — blank frame?');
    }

    if (!shotsOnly) {
      // ---- 2. Interactive smoke test: start, walk, gather, build, night. ----
      await page.goto('http://127.0.0.1:' + PORT + '/index.html?seed=7', { waitUntil: 'domcontentloaded', timeout: 300000 });
      await pollFor(page, () => window.__WH_READY__ === true, 300000, 'game ready');
      const state0 = await page.evaluate(() => {
        const g = window.__WH_GAME__;
        return { screen: g.screen, x: g.player.pos.x, z: g.player.pos.z };
      });
      if (state0.screen !== 'title') errors.push('expected title screen, got ' + state0.screen);
      await page.keyboard.press('Space');
      await page.evaluate(() => window.__WH_STEP_N__(10, false));
      const started = await page.evaluate(() => window.__WH_GAME__.screen);
      if (started !== 'playing') errors.push('Space did not start the game (screen=' + started + ')');
      // Walk forward for 2s of game time.
      await page.keyboard.down('KeyW');
      await page.evaluate(() => window.__WH_STEP_N__(120, true));
      await page.keyboard.up('KeyW');
      const moved = await page.evaluate(() => {
        const g = window.__WH_GAME__;
        return { x: g.player.pos.x, z: g.player.pos.z };
      });
      const dist = Math.hypot(moved.x - state0.x, moved.z - state0.z);
      console.log('walked ' + dist.toFixed(1) + ' units in 2s');
      if (dist < 5) errors.push('WASD did not move the player (moved ' + dist.toFixed(1) + 'u)');
      // Gather: stand next to a tree, then press E.
      await page.evaluate(() => {
        const g = window.__WH_GAME__;
        const t = g.world.trees.find((tr) => tr.alive);
        g.player.pos.x = t.x + 2.0; g.player.pos.z = t.z + 2.0;
        g.player.pos.y = g.world.terrainHeight(g.player.pos.x, g.player.pos.z);
      });
      await page.keyboard.press('KeyE');
      // The hit lands on a 180ms wall-clock timer (real browsers), not on a
      // game step, so wait it out in real time before reading the inventory.
      // Note: the nearest target may be a bush, not the tree — any gather
      // (wood/stone/fiber/berry) proves the interact path works.
      await page.waitForTimeout(500);
      await page.evaluate(() => window.__WH_STEP_N__(10, true));
      const inv = await page.evaluate(() => window.__WH_GAME__.state.inv);
      const gathered = (inv.wood || 0) + (inv.stone || 0) + (inv.fiber || 0) + (inv.berry || 0);
      console.log('inventory after gather: ' + JSON.stringify(inv));
      if (gathered < 1) errors.push('pressing E near a tree/bush gathered nothing');
      // Give resources and build a campfire with key 1 + click.
      await page.evaluate(() => {
        const g = window.__WH_GAME__;
        g.state.inv.wood = 20; g.state.inv.stone = 10; g.state.inv.fiber = 10;
      });
      await page.keyboard.press('Digit1');
      await page.evaluate(() => window.__WH_STEP_N__(10, false));
      await page.mouse.click(640, 360);
      await page.evaluate(() => window.__WH_STEP_N__(10, true));
      const built = await page.evaluate(() => window.__WH_GAME__.state.built);
      console.log('built: ' + JSON.stringify(built));
      if (!built.includes('campfire')) errors.push('campfire was not placed');
      // Let the clock advance 5s of game time.
      const clock = await page.evaluate(() => {
        const g = window.__WH_GAME__;
        window.__WH_STEP_N__(300, true);
        return { t: g.state.timeInCycle, hp: g.state.hp, screen: g.screen };
      });
      console.log('after soak: timeInCycle=' + clock.t.toFixed(1) + ' hp=' + clock.hp.toFixed(0) + ' screen=' + clock.screen);
      if (clock.t < 6) errors.push('day clock did not advance');
      // Night + wolves: jump the clock to dusk and confirm the pack spawns.
      await page.evaluate(() => { const g = window.__WH_GAME__; g.state.timeInCycle = 149.5; });
      await page.evaluate(() => window.__WH_STEP_N__(60, true));
      const night = await page.evaluate(() => {
        const g = window.__WH_GAME__;
        return { night: g.state.timeInCycle >= 150, wolves: g.wolves.length };
      });
      console.log('night: ' + JSON.stringify(night));
      if (!night.night || night.wolves < 1) errors.push('no wolves spawned at dusk');
    }
  } finally {
    if (browser) await browser.close();
    srv.kill();
  }
  if (errors.length) {
    console.error('FAILURES (' + errors.length + '):');
    errors.forEach((e) => console.error(' - ' + e));
    process.exit(1);
  }
  console.log('ALL SHOT/SMOKE CHECKS PASSED');
}

main().catch((e) => { console.error('RUNNER ERROR: ' + (e && e.message)); process.exit(1); });
