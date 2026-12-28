import assert from "node:assert/strict";
import {
  averageTileCost,
  increasePerCapacity,
  increasePerTroop,
  peakTroopTarget,
  troopIncreaseRateAt,
  usefulLandTroops,
} from "../src/api/game.js";
import {
  addSample,
  createRun,
  rivalHazard,
  step,
  troopReserve,
  recall,
} from "../src/features/wildMaxxing.js";

const REQUEST = "auramaxxing:game-request";
const RESPONSE = "auramaxxing:game-response";
const near = (actual, expected, tolerance) =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${actual} is not ${expected} ± ${tolerance}`,
  );

// Both slopes against the increase they are the derivative of.
const rate = troopIncreaseRateAt;
near(increasePerTroop(3e4, 2e5), rate(30_000.5, 2e5) - rate(29_999.5, 2e5), 1e-7);
near(
  increasePerCapacity(3e4, 2e5),
  rate(3e4, 2e5 + 0.5) - rate(3e4, 2e5 - 0.5),
  1e-7,
);

assert.equal(
  averageTileCost({ clean: [2, 1, 1], fallout: [0, 0, 0], falloutRatio: 0 }),
  19,
);
assert.equal(
  averageTileCost({ clean: [1, 0, 0], fallout: [1, 0, 0], falloutRatio: 0.5 }),
  40,
);

assert.equal(usefulLandTroops({ tiles: 100, pocketTiles: null }, 16, 25), 22592);
assert.equal(usefulLandTroops({ tiles: 1, pocketTiles: 1 }, 79.5, 25), 80);

const early = {
  maxTroops: 121_419,
  maxTroopsPerTile: 1200 * 52 ** -0.4,
  tileCost: 16,
  hazard: 0,
};
const calm = troopReserve(early);
near(
  increasePerTroop(calm, early.maxTroops),
  (increasePerCapacity(calm, early.maxTroops) * early.maxTroopsPerTile) / 16,
  1e-5,
);
// Rivals or cheap land lower the reserve; land that adds nothing leaves the
// troops where they grow fastest.
assert.ok(troopReserve({ ...early, hazard: 0.005 }) < calm);
assert.ok(troopReserve({ ...early, tileCost: 80 }) > calm);
assert.ok(troopReserve({ ...early, hazard: 1 }) < 2);
near(
  troopReserve({ ...early, maxTroopsPerTile: 0 }),
  peakTroopTarget(early.maxTroops),
  1,
);

const sampled = (...rows) => {
  const samples = [];
  for (const [tick, freeTiles, tiles] of rows) {
    addSample(samples, { tick, freeTiles, tiles });
  }
  return samples;
};
assert.equal(rivalHazard(sampled([0, 1000, 50])), 0);
near(rivalHazard(sampled([0, 1000, 50], [20, 800, 150])), 100 / 20 / 800, 1e-12);
assert.equal(rivalHazard(sampled([0, 1000, 50], [20, 1200, 50])), 0);
// Land lost to an attacker is not free land taken by rivals.
assert.equal(rivalHazard(sampled([0, 1000, 500], [20, 1000, 100])), 0);
assert.ok(Number.isFinite(rivalHazard(sampled([0, 10, 5], [20, 0, 5]))));
// The window reaches back just past 30 ticks, whatever the polling rhythm.
const ticksOf = (samples) => samples.map((sample) => sample.tick);
const every = (gap, count) =>
  sampled(...Array.from({ length: count }, (_, i) => [i * gap, 1000, 50]));
assert.deepEqual(ticksOf(every(5, 20)), [65, 70, 75, 80, 85, 90, 95]);
assert.deepEqual(ticksOf(every(100, 5)), [300, 400]);
assert.deepEqual(ticksOf(sampled([0, 1, 1], [301, 1, 1])), [301]);
assert.deepEqual(ticksOf(sampled([500, 1, 1], [3, 1, 1])), [3]);

globalThis.CustomEvent = class extends Event {
  constructor(type, { detail }) {
    super(type);
    this.detail = detail;
  }
};
globalThis.window = new EventTarget();
let world;
let front;
let calls;
let lands;
window.addEventListener(REQUEST, ({ detail }) => {
  const { id, kind, reserve, limit, minimum } = JSON.parse(detail);
  const answers = {
    landState: () => ({ ...world }),
    landRecall: () => {
      world.attackIds = [];
      return { ready: true };
    },
    landFront: () => front,
    landAttack: () => {
      const troops = Math.floor(
        Math.min(front.troops - reserve, limit - front.attacking),
      );
      const { tick, attackIds } = world;
      if (lands) world.attackIds = [String(calls.length)];
      return {
        ready: world.attacks,
        sent: troops >= minimum,
        troops,
        tick,
        attackIds,
      };
    },
  };
  calls.push(kind);
  window.dispatchEvent(
    new CustomEvent(RESPONSE, {
      detail: JSON.stringify({ id, kind, ...answers[kind]() }),
    }),
  );
});

let run;
const reset = () => {
  calls = [];
  lands = true;
  world = {
    ready: true,
    attacks: true,
    tick: 100,
    alive: true,
    spawnPhase: false,
    gameOver: false,
    catchingUp: false,
    tiles: 52,
    freeTiles: 10_000,
    attackIds: [],
  };
  front = {
    ready: true,
    tiles: 300,
    pocketTiles: null,
    attacking: 0,
    clean: [300, 0, 0],
    fallout: [0, 0, 0],
    falloutRatio: 0,
    troops: 25_000,
    maxTroops: early.maxTroops,
    maxTroopsPerTile: early.maxTroopsPerTile,
  };
  run = createRun();
};
const count = (kind) => calls.filter((call) => call === kind).length;
const play = async (ticks, changes = {}) => {
  Object.assign(world, changes);
  world.tick += ticks;
  return (await step(run)).text;
};

// Sends everything above the reserve, on game ticks and not on polls.
reset();
assert.equal(await play(0), "Waiting for the next turn");
assert.equal(await play(5), "Expanding into free land");
near(run.lastSent, 25_000 - calm, 1);
near(run.reserveShare, calm / early.maxTroops, 1e-9);
for (let i = 0; i < 10; i++) await play(0);
for (let i = 0; i < 3; i++) await play(5);
assert.equal(count("landAttack"), 1);
assert.equal(count("landFront"), 1);
await play(5);
assert.equal(count("landAttack"), 2);

// Less than a tile's worth of troops is not worth an order.
front.troops = calm + 15;
assert.equal(await play(20), "Saving troops");
assert.equal(count("landAttack"), 2);

// Never more on free land than the front can use, or than the pocket costs.
reset();
await play(0);
front.troops = 1e5;
await play(5);
assert.equal(run.lastSent, usefulLandTroops(front, 16, 25));
front.attacking = usefulLandTroops(front, 16, 25) - 15;
assert.equal(await play(20), "Expanding into free land");
assert.equal(count("landAttack"), 1);
Object.assign(front, { attacking: 0, tiles: 1, pocketTiles: 1, clean: [1, 0, 0] });
await play(20);
assert.equal(run.lastSent, 16);

// A lag spike delivers many ticks at once before the order has landed.
reset();
lands = false;
await play(0);
await play(5);
for (const ticks of [0, 0, 32, 5]) {
  await play(ticks);
}
assert.equal(count("landAttack"), 1);
world.attackIds = ["landed"];
await play(5);
assert.equal(count("landAttack"), 2);
// Lost orders are sent again after a while.
for (let i = 0; i < 7; i++) {
  assert.notEqual(await play(5), "Expanding into free land");
}
assert.equal(await play(5), "Expanding into free land");
assert.equal(count("landAttack"), 3);

// Nothing to take: no orders, and rarer scans until there is.
reset();
await play(0);
front.tiles = 0;
for (let i = 0; i < 100; i++) await play(10);
assert.equal(count("landAttack"), 0);
assert.equal(count("landFront"), 8);
front.tiles = 1;
for (let i = 0; i < 16; i++) await play(10);
assert.ok(count("landAttack") > 0);

reset();
await play(0);
front.maxTroopsPerTile = 0;
front.maxTroops = 1e9;
front.troops = 1e4;
await play(5);
assert.equal(run.lastSent, 5e3);

for (const [changes, text] of [
  [{ ready: false }, "Waiting for the game"],
  [{ spawnPhase: true }, "Waiting for the spawn phase to end"],
  [{ gameOver: true }, "Game over"],
  [{ alive: false }, "You have no land"],
  [{ catchingUp: true }, "Catching up with the game"],
]) {
  reset();
  await play(0);
  assert.equal(await play(20, changes), text);
  assert.deepEqual(calls, ["landState", "landState"]);
}

reset();
await play(0);
world.tick += 20;
await assert.rejects(step(run, { signal: AbortSignal.abort() }));
assert.equal(count("landAttack"), 0);
world.attacks = false;
assert.deepEqual(await step(run), {
  text: "Attacks unavailable",
  decided: true,
});

// Turned off: an order still on its way is waited for, then called back too.
const keepPlaying = (work, everyTick = () => {}) => {
  const timer = setInterval(() => {
    world.tick++;
    everyTick();
  }, 100);
  return work.finally(() => clearInterval(timer));
};
const signal = new AbortController().signal;
reset();
await recall(run, signal);
assert.deepEqual(calls, []);
lands = false;
await play(0);
await play(5);
const late = world.tick + 8;
await keepPlaying(recall(run, signal), () => {
  if (world.tick === late) world.attackIds = ["late"];
});
assert.equal(count("landRecall"), 1);
assert.equal(count("landAttack"), 1);

console.log("wildMaxxing ok");
