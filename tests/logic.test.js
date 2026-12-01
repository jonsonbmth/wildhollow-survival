/* WILDHOLLOW — tests for the pure game rules (game/src/logic.js).
   Node's built-in runner, no browser, no dependencies:
     node --test tests/
*/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../game/src/logic.js');
const RNG = require('../game/src/random.js');

test('fresh state starts fed, healthy and empty-handed', () => {
  const s = L.freshState();
  assert.equal(s.day, 1);
  assert.equal(s.hp, 100);
  assert.equal(s.hunger, 100);
  assert.deepEqual(s.inv, { wood: 0, stone: 0, fiber: 0, berry: 0, meat: 0, cooked: 0 });
  assert.equal(s.won, false);
  assert.equal(s.dead, false);
});

test('crafting costs are charged and unaffordable builds are refused', () => {
  const s = L.freshState();
  assert.equal(L.canAfford(s.inv, 'campfire'), false);
  assert.equal(L.build(s, 'campfire'), false);
  assert.deepEqual(s.built, []);
  s.inv.wood = 5; s.inv.stone = 3;
  assert.equal(L.canAfford(s.inv, 'campfire'), true);
  assert.equal(L.build(s, 'campfire'), true);
  assert.equal(s.inv.wood, 0);
  assert.equal(s.inv.stone, 0);
  assert.deepEqual(s.built, ['campfire']);
  // Torch after campfire: needs wood 2 + fiber 1.
  assert.equal(L.build(s, 'torch'), false);
  s.inv.wood = 2; s.inv.fiber = 1;
  assert.equal(L.build(s, 'torch'), true);
  assert.equal(s.torches, 1);
});

test('eating restores hunger and consumes the item', () => {
  const s = L.freshState();
  s.hunger = 50;
  assert.equal(L.eat(s, 'berry'), 0); // none carried
  s.inv.berry = 2;
  assert.equal(L.eat(s, 'berry'), 14);
  assert.equal(s.hunger, 64);
  assert.equal(s.inv.berry, 1);
  s.inv.cooked = 1;
  assert.equal(L.eat(s, 'cooked'), 38);
  assert.equal(s.hunger, 100); // capped
  assert.equal(s.inv.cooked, 0);
  assert.equal(L.eat(s, 'meat'), 0); // raw meat is not edible
});

test('cooking needs a campfire and raw meat', () => {
  const s = L.freshState();
  s.inv.meat = 2;
  assert.equal(L.cook(s, false), false);
  assert.equal(L.cook(s, true), true);
  assert.equal(s.inv.meat, 1);
  assert.equal(s.inv.cooked, 1);
});

test('day/night clock: dusk and dawn transitions, win at dawn when lit', () => {
  const s = L.freshState();
  assert.equal(L.isDay(s), true);
  assert.equal(L.clockLabel(s), '06:00');
  assert.equal(L.advanceTime(s, 149), null);
  assert.equal(L.advanceTime(s, 1), 'dusk');
  assert.equal(L.isNight(s), true);
  assert.equal(L.advanceTime(s, 89), null);
  assert.equal(L.advanceTime(s, 1), 'dawn');
  assert.equal(s.day, 2);
  assert.equal(L.isDay(s), true);
  // Signal lit before dawn of day 4 -> rescued at dawn.
  s.signalLit = true;
  s.timeInCycle = L.DAY_LENGTH + L.NIGHT_LENGTH - 1;
  assert.equal(L.advanceTime(s, 1), 'dawn');
  assert.equal(s.won, true);
});

test('vitals: hunger drains, starvation hurts, fire heals', () => {
  const s = L.freshState();
  s.hunger = 5;
  L.tickVitals(s, 30, false); // hunger 5 -> 0, then starving
  assert.equal(s.hunger, 0);
  assert.ok(s.hp < 100, 'starving drains hp');
  // Fed + near fire heals.
  s.hunger = 90; s.hp = 50;
  L.tickVitals(s, 10, true);
  assert.ok(s.hp > 50, 'campfire heals');
  // Lethal damage kills.
  L.hurt(s, 999);
  assert.equal(s.dead, true);
  assert.equal(s.hp, 0);
});

test('a beaten wolf drops meat and counts', () => {
  const s = L.freshState();
  L.wolfKilled(s);
  assert.equal(s.wolvesBeaten, 1);
  assert.equal(s.inv.meat, 2);
});

test('score grows with days, wolves and gathering', () => {
  const a = L.freshState();
  const b = L.freshState();
  b.day = 3; b.wolvesBeaten = 2; b.treesChopped = 4;
  assert.ok(L.score(b) > L.score(a));
});

test('seeded RNG is deterministic', () => {
  const r1 = RNG.mulberry32(42), r2 = RNG.mulberry32(42);
  for (let i = 0; i < 20; i++) assert.equal(r1(), r2());
  assert.equal(RNG.valueNoise(3.5, 7.25, 1), RNG.valueNoise(3.5, 7.25, 1));
  const f = RNG.fbm(10.5, 20.5, 1, 4);
  assert.ok(f >= 0 && f <= 1, 'fbm stays in [0,1]');
});
