/* WILDHOLLOW — pure game rules. No DOM, no THREE, no sound: the same code the
   browser runs and Node's tests exercise. A "state" here is a plain object:
   { day, timeInDay (0..1 across day+night), hp, hunger, stamina,
     inv: {wood, stone, fiber, berry, meat, cooked}, wolvesBeaten, ... } */
(function () {
  'use strict';

  var COSTS = {
    campfire: { wood: 5, stone: 3 },
    torch: { wood: 2, fiber: 1 },
    shelter: { wood: 8, fiber: 4 },
    signal: { wood: 10, stone: 6 },
  };
  var DAY_LENGTH = 150, NIGHT_LENGTH = 90, CYCLE = DAY_LENGTH + NIGHT_LENGTH;

  function emptyInv() {
    return { wood: 0, stone: 0, fiber: 0, berry: 0, meat: 0, cooked: 0 };
  }
  function freshState() {
    return {
      day: 1, timeInCycle: 0, hp: 100, hunger: 100, stamina: 100,
      inv: emptyInv(), wolvesBeaten: 0, treesChopped: 0, built: [],
      signalLit: false, won: false, dead: false, torches: 0,
    };
  }
  /* Fraction of the current day/night cycle that is daylight (0..1). */
  function dayFraction(state) { return DAY_LENGTH / CYCLE; }
  function isNight(state) { return state.timeInCycle >= DAY_LENGTH; }
  function isDay(state) { return !isNight(state); }
  /* Clock hour shown on the HUD: day starts 06:00, night starts 20:00. */
  function clockHour(state) {
    if (isDay(state)) return 6 + (state.timeInCycle / DAY_LENGTH) * 14;
    return 20 + ((state.timeInCycle - DAY_LENGTH) / NIGHT_LENGTH) * 10;
  }
  function clockLabel(state) {
    var h = clockHour(state) % 24;
    var hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }
  function canAfford(inv, kind) {
    var cost = COSTS[kind];
    if (!cost) return false;
    for (var k in cost) if ((inv[k] || 0) < cost[k]) return false;
    return true;
  }
  /* Spend the cost and record the build. Returns true when built. */
  function build(state, kind) {
    if (!canAfford(state.inv, kind)) return false;
    var cost = COSTS[kind];
    for (var k in cost) state.inv[k] -= cost[k];
    state.built.push(kind);
    if (kind === 'torch') state.torches += 1;
    return true;
  }
  function addItem(state, kind, n) {
    state.inv[kind] = (state.inv[kind] || 0) + n;
    return state.inv[kind];
  }
  /* Eating: berry +14 hunger, cooked +38. Returns the hunger gained (0 if none). */
  function eat(state, kind) {
    var gain = kind === 'berry' ? 14 : kind === 'cooked' ? 38 : 0;
    if (gain === 0 || (state.inv[kind] || 0) <= 0) return 0;
    state.inv[kind] -= 1;
    state.hunger = Math.min(100, state.hunger + gain);
    return gain;
  }
  /* Cook raw meat at a campfire: 1 meat -> 1 cooked. Returns true when cooked. */
  function cook(state, hasCampfire) {
    if (!hasCampfire || (state.inv.meat || 0) <= 0) return false;
    state.inv.meat -= 1;
    state.inv.cooked += 1;
    return true;
  }
  /* Advance the clock by dt seconds. Returns 'dusk' | 'dawn' | null on transitions. */
  function advanceTime(state, dt) {
    var wasNight = isNight(state);
    state.timeInCycle += dt;
    if (state.timeInCycle >= CYCLE) {
      state.timeInCycle -= CYCLE;
      state.day += 1;
      if (state.signalLit) state.won = true;
      return 'dawn';
    }
    if (!wasNight && isNight(state)) return 'dusk';
    return null;
  }
  /* Vitals over dt seconds. nearFire: beside a lit campfire. Returns 'starved'|'dead'|null. */
  function tickVitals(state, dt, nearFire) {
    state.hunger = Math.max(0, state.hunger - (100 / 420) * dt);
    if (state.hunger <= 0) {
      state.hp -= 2.5 * dt;
    } else if (nearFire) {
      state.hp = Math.min(100, state.hp + 2.0 * dt);
    } else if (state.hunger > 60) {
      state.hp = Math.min(100, state.hp + 0.6 * dt);
    }
    if (state.hp <= 0) { state.hp = 0; state.dead = true; return 'dead'; }
    if (state.hunger <= 0) return 'starved';
    return null;
  }
  function hurt(state, dmg) {
    state.hp = Math.max(0, state.hp - dmg);
    if (state.hp <= 0) state.dead = true;
    return state.hp;
  }
  function wolfKilled(state) {
    state.wolvesBeaten += 1;
    addItem(state, 'meat', 2);
  }
  function score(state) {
    return state.day * 100 + state.wolvesBeaten * 50 + state.treesChopped * 5
      + (state.inv.wood + state.inv.stone + state.inv.fiber) * 2;
  }

  var L = {
    COSTS: COSTS, DAY_LENGTH: DAY_LENGTH, NIGHT_LENGTH: NIGHT_LENGTH,
    emptyInv: emptyInv, freshState: freshState, dayFraction: dayFraction,
    isNight: isNight, isDay: isDay, clockHour: clockHour, clockLabel: clockLabel,
    canAfford: canAfford, build: build, addItem: addItem, eat: eat, cook: cook,
    advanceTime: advanceTime, tickVitals: tickVitals, hurt: hurt,
    wolfKilled: wolfKilled, score: score,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
  if (typeof window !== 'undefined') { window.WH = window.WH || {}; window.WH.LOGIC = L; }
})();
