/* WILDHOLLOW — tuning constants. All times in seconds, distances in world units. */
(function () {
  'use strict';
  var C = {
    WORLD_SIZE: 130,          // playable square, half-extent 65
    DAY_LENGTH: 150,          // seconds of daylight per day
    NIGHT_LENGTH: 90,         // seconds of night
    NIGHTS_TO_SURVIVE: 3,
    PLAYER_SPEED: 7.2,
    PLAYER_SPRINT: 11.5,
    PLAYER_RADIUS: 0.55,
    PLAYER_HP: 100,
    HUNGER_MAX: 100,
    STAMINA_MAX: 100,
    HUNGER_DRAIN_PER_SEC: 100 / 420,   // ~7 minutes from full to empty
    STAMINA_DRAIN_SPRINT: 18,
    STAMINA_REGEN: 15,
    HP_REGEN_CAMPFIRE: 2.0,
    HP_REGEN_FED: 0.6,
    STARVE_DPS: 2.5,
    AXE_DAMAGE: 12,
    AXE_RANGE: 3.0,
    AXE_SWING_TIME: 0.45,
    GATHER_RANGE: 3.2,
    TREE_HITS: 3,
    ROCK_HITS: 3,
    WOOD_PER_HIT: 1,
    STONE_PER_HIT: 2,
    FIBER_PER_BUSH: 2,
    BERRY_PER_BUSH: 3,
    BERRY_FOOD: 14,
    COOKED_FOOD: 38,
    MEAT_PER_WOLF: 2,
    WOLF_HP: 30,
    WOLF_SPEED: 6.1,
    WOLF_DAMAGE: 10,
    WOLF_ATTACK_RANGE: 1.7,
    WOLF_ATTACK_COOLDOWN: 1.1,
    WOLF_FEAR_FIRE_RADIUS: 7,
    COSTS: {
      campfire: { wood: 5, stone: 3 },
      torch: { wood: 2, fiber: 1 },
      shelter: { wood: 8, fiber: 4 },
      signal: { wood: 10, stone: 6 },
    },
    CAMPFIRE_LIGHT_RADIUS: 16,
    CAMPFIRE_WARM_RADIUS: 9,
    SHELTER_RADIUS: 5,
    SIGNAL_SMOKE_HEIGHT: 26,
  };
  // Day clock: day starts 06:00, night starts 20:00, dawn 06:00 again.
  C.DAY_START_HOUR = 6;
  C.NIGHT_START_HOUR = 20;
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
  if (typeof window !== 'undefined') { window.WH = window.WH || {}; window.WH.CONFIG = C; }
})();
