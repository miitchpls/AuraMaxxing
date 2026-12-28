import assert from "node:assert/strict";
import {
  boatSpacing,
  createRun,
  launchDelay,
  plotCourse,
  step,
  straightCourse,
} from "../src/features/normandyMaxxing.js";

const REQUEST = "auramaxxing:game-request";
const RESPONSE = "auramaxxing:game-response";
const at = (x, y) => ({ x, y });

const spacing = boatSpacing(100);
assert.equal(spacing, 201);
// The next boat on the same route as one that sails right now.
const interval = (route) => launchDelay(route, [{ route, at: 0 }], spacing);
const straight = (x, y) => interval(straightCourse(at(0, 0), at(x, y)));
assert.equal(straight(600, 0), 201);
assert.equal(straight(0, -600), 201);
assert.equal(straight(-600, 600), 285);
assert.equal(Math.abs(straight(600, 300) - 270) <= 1, true);
assert.equal(straight(3, 0), 4, "nothing at sea once it has landed");

const sail = (moves) => {
  const route = [at(0, 0)];
  for (const [count, ...directions] of moves) {
    for (let i = 0; i < count; i++) {
      const [dx, dy] = directions[i % directions.length];
      const last = route.at(-1);
      route.push(at(last.x + dx, last.y + dy));
    }
  }
  return route;
};
const E = [1, 0];
const S = [0, 1];
const W = [-1, 0];
const N = [0, -1];
const closest = (route, ticks) => {
  let least = Infinity;
  for (let i = 0; i + ticks < route.length; i++) {
    const [a, b] = [route[i], route[i + ticks]];
    least = Math.min(least, Math.hypot(a.x - b.x, a.y - b.y));
  }
  return least;
};
// Straight and then slanted, and a bay that needs more than any straight course.
const bend = sail([[400, E], [600, E, S]]);
assert.ok(closest(bend, interval(bend)) >= spacing);
const bay = sail([[400, E], [60, S], [120, E], [60, N], [400, E]]);
assert.ok(interval(bay) > 285);
assert.ok(closest(bay, interval(bay)) >= spacing);

// Legs of a U-turn are close whatever the interval: only being right behind
// another boat matters there.
const uTurn = sail([[900, E], [40, S], [900, W]]);
assert.equal(interval(uTurn), 402);

// A beachhead next to the landing: boats still behind it would sail into the new
// one, unless it lands long before they come near.
const inbound = straightCourse(at(0, 0), at(1300, 0));
const hop = plotCourse(at(1290, 3), at(1300, 0), [inbound]);
assert.ok(hop.length < 20);
const hopDelay = (position) =>
  launchDelay(hop, [{ route: inbound, at: position }], spacing);
assert.equal(hopDelay(300), 0);
assert.equal(hopDelay(1000), 301);
assert.equal(plotCourse(at(1300, 90), at(1300, 0), [inbound]).length, 91);

globalThis.CustomEvent = class extends Event {
  constructor(type, { detail }) {
    super(type);
    this.detail = detail;
  }
};
globalThis.window = new EventTarget();
const route = sail([[600, E]]);
let world;
let sent;
window.addEventListener(REQUEST, ({ detail }) => {
  const { id, kind, findLaunch } = JSON.parse(detail);
  const answers = {
    boatState: () => ({
      ...world,
      landing: findLaunch ? world.landing : null,
      launch: findLaunch ? world.launch : null,
    }),
    boatRoute: () => ({ ready: true, path: route }),
    boatSend: () => {
      const troops = Math.floor(world.troops / 100);
      sent.push(troops);
      return { ready: true, sent: true, troops, tick: world.tick };
    },
  };
  window.dispatchEvent(
    new CustomEvent(RESPONSE, {
      detail: JSON.stringify({ id, kind, ...answers[kind]() }),
    }),
  );
});

let run;
const reset = () => {
  sent = [];
  world = {
    ready: true,
    valid: true,
    tick: 1000,
    msPerTick: 100,
    blastRadius: 100,
    catchingUp: false,
    alive: true,
    spawnPhase: false,
    gameOver: false,
    obstacle: null,
    troops: 60_000,
    landing: at(600, 0),
    launch: at(0, 0),
    boats: [],
  };
  run = createRun();
  run.target = at(600, 0);
};
const boat = (id, x, extra) => ({
  id,
  tick: world.tick,
  x,
  y: 0,
  troops: 600,
  ...extra,
});
const textAfter = async (changes) => {
  Object.assign(world, changes);
  return (await step(run)).text;
};

// One order, then silence until the boat is on the water.
reset();
assert.equal(await textAfter({}), "Boat ordered");
assert.equal(await textAfter({ tick: 1099 }), "Boat ordered");
assert.deepEqual(sent, [600]);

// The interval counts from the boat itself, not from the order.
world.boats = [boat(1, 0)];
assert.equal(await textAfter({}), "Next boat in 21 s");
world.boats[0].x = 200;
assert.equal(await textAfter({ tick: 1299 }), "Next boat in 1 s");
assert.equal(sent.length, 1);
// Time is up, but the boat is not where it should be.
world.boats[0].x = 150;
assert.equal(await textAfter({ tick: 1300 }), "Next boat in 6 s");
world.boats[0].x = 201;
assert.equal(await textAfter({ tick: 1351 }), "Boat ordered");
assert.equal(sent.length, 2);

// Nothing at sea, nothing to keep away from: only the shortest gap applies.
reset();
await step(run);
world.boats = [boat(1, 0)];
await step(run);
assert.equal(await textAfter({ tick: 1010, boats: [] }), "Next boat in 4 s");
assert.equal(await textAfter({ tick: 1050 }), "Boat ordered");

// Lost order: retried once per confirmation window, never per poll.
reset();
for (; world.tick < 1300; world.tick += 5) await step(run);
assert.equal(sent.length, 3);
assert.equal(
  await textAfter({ tick: 1299 }),
  "No boat sailed, trying again",
);
// The late boat of a given-up order still counts.
world.boats = [boat(1, 0, { tick: 1150 })];
await step(run);
assert.deepEqual([...run.fleet.keys()], [1]);

// Catching up, nothing is sent and no order runs out.
reset();
assert.equal(
  await textAfter({ catchingUp: true }),
  "Catching up with the server",
);
assert.equal(sent.length, 0);
await textAfter({ catchingUp: false });
await textAfter({ catchingUp: true, tick: 1090 });
await textAfter({ tick: 1500 });
assert.equal(await textAfter({ catchingUp: false, tick: 1599 }), "Boat ordered");
assert.equal(sent.length, 1);

// The player's own boats take slots but never pass for ours: these are older
// than the order or bigger. A nuke may have thinned ours out.
reset();
world.boats = [boat(1, 5, { tick: 900 }), boat(2, 5, { troops: 9000 })];
await step(run);
await textAfter({ tick: 1005 });
assert.equal(run.fleet.size, 0);
world.boats.push(boat(3, 0, { troops: 412.5 }));
assert.equal(await textAfter({}), "Waiting for a boat to land");
assert.deepEqual([...run.fleet.keys()], [3]);
assert.equal(run.orders.length, 0);
assert.equal(sent.length, 1);

// Holds, and picks up again when the obstacle goes.
reset();
for (const [changes, text] of [
  [{ spawnPhase: true, alive: false }, "Waiting for the spawn phase to end"],
  [{ spawnPhase: false, alive: true, obstacle: "friendly" }, "Target belongs to an ally"],
  [{ obstacle: "immune" }, "Target is still under spawn immunity"],
  [{ obstacle: null, troops: 99 }, "Not enough troops"],
  [{ troops: 60_000, landing: null }, "Nothing to land on near the target"],
  [{ landing: at(600, 0), launch: null }, "No way there by boat"],
]) {
  assert.equal(await textAfter(changes), text);
}
assert.equal(sent.length, 0);
assert.equal(
  await textAfter({ launch: at(0, 0), obstacle: "self" }),
  "Boat ordered",
);

reset();
await assert.rejects(step(run, AbortSignal.abort()));
assert.equal(sent.length, 0);

world.alive = false;
assert.deepEqual(await step(run), { text: "You are dead", stop: true });
world.gameOver = true;
assert.deepEqual(await step(run), { text: "Game over", stop: true });

console.log("normandyMaxxing ok");
