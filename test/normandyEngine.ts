import "../../tests/perf/client/Shims"; // must be first: browser globals for GameView
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { Config } from "@openfront/engine-lib/configuration/Config";
import { loadTerrainMap } from "@openfront/engine-lib/game/TerrainMapLoader";
import { NukeExecution } from "@openfront/engine/execution/NukeExecution";
import { createGameRunner } from "@openfront/engine/GameRunner";
import { loadMapFiles } from "@openfront/shared/GameMapLoader";
import { GameView } from "../../src/client/view/GameView";
import { NodeGameMapLoader } from "../../tests/perf/fullgame/NodeGameMapLoader";

// The whole chain runs for real: the feature's own step(), the queue, the page
// bridge, the client's GameView and the engine. Only the server is missing: the
// boat event the bridge emits goes straight into a later turn.
console.debug = () => {};
console.warn = () => {};
const print = console.log;
console.log = () => {};
const page: any = {};
(globalThis as any).window = new EventTarget();
Object.assign(globalThis.document, {
  documentElement: { dataset: {} },
  querySelector: () => page,
});
await import("../src/world/gameBridge.js" as string);
const { boatSpacing, createRun, step } = await import(
  "../src/features/normandyMaxxing.js" as string
);

// The queue paces by the clock, which here has to run as fast as the ticks.
let clock = 0;
Date.now = () => (clock += 1000);

const TICKS_PER_POLL = 5;
const LATENCY_TICKS = 3;
const loader = new NodeGameMapLoader(
  path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../resources/maps",
  ),
);

type Point = [number, number];
type Bomb = { tick: number; x: number; y: number };
const voyage = async (options: {
  from: Point;
  to: Point;
  ticks: number;
  fixedInterval?: number;
  bomb?: Bomb;
  pick?: Point;
  lag?: number;
}) => {
  const { from, to, ticks, fixedInterval, bomb, pick = to, lag = 0 } = options;
  const config: any = {
    gameMap: "World",
    gameMapSize: "Normal",
    gameType: "Singleplayer",
    gameMode: "Free For All",
    difficulty: "Easy",
    nations: "disabled",
    bots: 0,
    donateGold: false,
    donateTroops: false,
    infiniteGold: false,
    infiniteTroops: false,
    instantBuild: false,
    randomSpawn: false,
    spawnImmunityDuration: 0,
  };
  const start: any = {
    gameID: "normandy",
    lobbyCreatedAt: 0,
    config,
    players: ["attacker", "defender"].map((name) => ({
      clientID: name,
      username: name,
      clanTag: null,
    })),
  };
  const files = await loadMapFiles(loader, config.gameMap, config.gameMapSize);
  let view: any;
  let turn = 0;
  const unseen: any[] = [];
  const runner = await createGameRunner(start, "attacker", files, (gu: any) => {
    assert.equal(gu.errMsg, undefined, gu.stack);
    unseen.push(gu);
    while (unseen.length > lag || turn === 0) {
      if (unseen.length === 0) break;
      view.update(unseen.shift());
    }
  });
  const game: any = runner.game;
  const [attacker, defender] = ["attacker", "defender"].map((id) =>
    game.playerByClientID(id),
  );
  view = new GameView(
    {
      playerBuildables: async (...args: [any]) =>
        runner.playerBuildables(...args),
    } as any,
    new Config(config, false),
    await loadTerrainMap(files),
    "attacker",
    "attacker",
    null,
    start.gameID,
    start.players,
  );

  // The client only hears about what happens inside a tick.
  const duringNextTick = (init: () => void) =>
    game.addExecution({
      init,
      tick() {},
      isActive: () => false,
      activeDuringSpawnPhase: () => true,
    });
  duringNextTick(() => game.endSpawnPhase());
  const patches = [
    [attacker, from],
    [defender, to],
  ] as const;
  for (const [player, [x, y]] of patches) {
    player.setSpawnTile(game.ref(x, y));
    for (let dx = -10; dx <= 10; dx++)
      for (let dy = -10; dy <= 10; dy++) {
        if (!game.isValidCoord(x + dx, y + dy)) continue;
        const tile = game.ref(x + dx, y + dy);
        if (game.isLand(tile) && !game.isImpassable(tile)) player.conquer(tile);
      }
    player.addTroops(player === attacker ? 50_000 : 5_000_000);
  }

  let turnIntents: any[] = [];
  const inFlight: { tick: number; intent: any }[] = [];
  class Boat {
    constructor(
      public dst: number,
      public troops: number,
    ) {}
  }
  page.game = view;
  page.eventBus = {
    subscriptions: new Set([
      { eventType: Boat, callback: function onSendBoatAttackIntent() {} },
    ]),
    emit: ({ dst, troops }: Boat) => {
      assert.equal(troops, Math.floor(view.myPlayer().troops() / 100));
      inFlight.push({
        tick: turn + LATENCY_TICKS,
        intent: { type: "boat", dst, troops, clientID: "attacker" },
      });
    },
  };

  const run = createRun();
  run.target = { x: pick[0], y: pick[1], owner: defender.id() };
  let interval = 0;
  const launches: number[] = [];
  const known = new Set<number>();
  let worst = { distance: Infinity, tick: 0, x: 0, y: 0 };
  let steps = 0;
  let straight = 0;
  let previous = new Map<number, Point>();
  let killed = 0;

  for (; turn < ticks; turn++) {
    if (fixedInterval === undefined) {
      if (turn > 0 && (run.order || turn % TICKS_PER_POLL === 0)) {
        await step(run);
        interval ||= run.next ? run.next.tick - launches[0] : 0;
      }
    } else if (turn > 0 && turn % fixedInterval === 0) {
      turnIntents.push({
        type: "boat",
        dst: game.ref(...to),
        troops: 500,
        clientID: "attacker",
      });
    }
    while (inFlight[0]?.tick <= turn) turnIntents.push(inFlight.shift()!.intent);
    if (bomb && turn === bomb.tick - BOMB_LEAD_TICKS) {
      game.addExecution(
        new NukeExecution(
          UnitType.HydrogenBomb,
          defender,
          game.ref(bomb.x, bomb.y),
          game.ref(bomb.x + 30, bomb.y),
          1_000_000,
          0,
          true,
          true,
        ),
      );
    }

    const before = attacker.units(UnitType.TransportShip);
    runner.addTurn({ turnNumber: turn, intents: turnIntents } as any);
    turnIntents = [];
    assert.ok(runner.executeNextTick());

    if (bomb && turn === bomb.tick) {
      killed = before.filter((boat: any) => !boat.isActive()).length;
      break;
    }
    const boats = attacker.units(UnitType.TransportShip);
    const now = new Map<number, Point>(
      boats.map((b: any) => [b.id(), [game.x(b.tile()), game.y(b.tile())]]),
    );
    for (const [id, [x, y]] of now) {
      if (!known.has(id)) launches.push(turn);
      known.add(id);
      const last = previous.get(id);
      if (last) {
        steps++;
        if (Math.abs(x - last[0]) + Math.abs(y - last[1]) === 1) straight++;
      }
      for (const [otherId, [ox, oy]] of now) {
        // A boat born this very tick cannot be bombed in the replay yet.
        if (otherId <= id || !previous.has(otherId)) continue;
        const distance = Math.hypot(x - ox, y - oy);
        if (distance < worst.distance) {
          worst = {
            distance,
            tick: turn,
            x: Math.round((x + ox) / 2),
            y: Math.round((y + oy) / 2),
          };
        }
      }
    }
    previous = now;
  }
  return { interval, launches, worst, killed, axisSteps: straight / steps };
};

// From the order of the bomb to its detonation: queue, launch, flight.
const BOMB_LEAD_TICKS = 2;

const courses = [
  { name: "horizontal", from: [588, 795], to: [1924, 795], naive: 150 },
  { name: "vertical", from: [840, 147], to: [840, 978], naive: 150 },
  { name: "diagonal", from: [579, 264], to: [1244, 929], naive: 201 },
  { name: "anti-diagonal", from: [486, 966], to: [952, 500], naive: 201 },
  { name: "2:1 slope", from: [447, 354], to: [1043, 652], naive: 201 },
] as { name: string; from: Point; to: Point; naive: number }[];

const TICKS = 2400;
const CROSSING_TICKS = 900;
const BLAST_RADIUS = 100;
const SPACING = boatSpacing(BLAST_RADIUS);
// On the shore, and inland on either side: a landing moves the front, and the
// next boats leave from the beachhead while others are still inbound.
const PICKS: Point[] = [
  [0, 0],
  [4, 0],
  [-4, 0],
  [0, 4],
  [0, -4],
  [7, 7],
];
const bombWorst = async (options: Parameters<typeof voyage>[0]) => {
  const flown = await voyage(options);
  const { killed } = await voyage({ ...options, bomb: flown.worst });
  return { ...flown, killed };
};
const summary = ({ worst, killed }: { worst: any; killed: number }) =>
  `closest pair ${worst.distance.toFixed(1)}, bomb kills ${killed}`;
const isSafe = ({ worst, killed }: { worst: any; killed: number }) =>
  worst.distance >= 2 * BLAST_RADIUS && killed <= 1;

for (const { name, naive, from, to } of courses) {
  const course = { from, to, ticks: TICKS };
  print(name);
  for (const [dx, dy] of PICKS) {
    const pick: Point = [to[0] + dx, to[1] + dy];
    const flown = await bombWorst({ ...course, pick });
    print(`  target ${dx},${dy}: ${flown.launches.length} boats, ${summary(flown)}`);
    assert.ok(isSafe(flown));
    assert.ok(flown.axisSteps > 0.99);
    assert.ok(flown.launches.length > 10, "keeps landing past the clicked tile");
  }

  const late = await voyage({ ...course, ticks: CROSSING_TICKS, lag: 60 });
  assert.ok(late.worst.distance >= 2 * BLAST_RADIUS, "client 60 ticks behind");

  // Bare timers, with none of the feature's checks: only the crossing counts,
  // because after a landing boats may leave from the beachhead itself.
  const { interval } = late;
  const [dx, dy] = [Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])];
  assert.ok(interval >= Math.floor(SPACING / (Math.hypot(dx, dy) / (dx + dy))));
  const crossing = { ...course, ticks: CROSSING_TICKS };
  const exact = await bombWorst({ ...crossing, fixedInterval: interval });
  print(`  exactly every ${interval} ticks: ${summary(exact)}`);
  assert.ok(isSafe(exact));
  const tight = await bombWorst({ ...crossing, fixedInterval: naive });
  print(`  too tight, every ${naive} ticks: ${summary(tight)}`);
  assert.ok(tight.worst.distance < 2 * BLAST_RADIUS);
  assert.equal(tight.killed, 2);
}
print("normandyEngine ok");
