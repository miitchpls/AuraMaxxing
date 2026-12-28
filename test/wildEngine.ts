import "../../tests/perf/client/Shims"; // must be first: browser globals for GameView
import { JSDOM } from "jsdom";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Config } from "@openfront/engine-lib/configuration/Config";
import { loadTerrainMap } from "@openfront/engine-lib/game/TerrainMapLoader";
import { createGameRunner } from "@openfront/engine/GameRunner";
import { loadMapFiles } from "@openfront/shared/GameMapLoader";
import { GameView } from "../../src/client/view/GameView";
import { NodeGameMapLoader } from "../../tests/perf/fullgame/NodeGameMapLoader";

// The checkbox of the real card drives everything here: the feature's own loop,
// the queue, the page bridge, the client's GameView and the engine. Only the
// server is missing, so what the bridge emits goes straight into a later turn,
// and the clock, which moves with the turns.
console.debug = () => {};
console.warn = () => {};
const print = console.log;
console.log = () => {};
const failures: unknown[] = [];
console.error = (...args) => failures.push(args);

const { window: page } = new JSDOM(
  "<body><game-left-sidebar></game-left-sidebar><build-menu></build-menu></body>",
);
for (const name of ["window", "document", "CustomEvent", "MutationObserver"]) {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value: name === "window" ? page : (page as any)[name],
  });
}
const menu: any = page.document.querySelector("build-menu");

let clock = 1_000_000;
let timers: { at: number; run: () => void }[] = [];
const settle = () => new Promise((resolve) => setImmediate(resolve));
Date.now = () => clock;
(globalThis as any).setTimeout = (run: () => void, ms = 0) => {
  const timer = { at: clock + ms, run };
  timers.push(timer);
  return timer;
};
(globalThis as any).clearTimeout = (timer: any) => {
  timers = timers.filter((other) => other !== timer);
};
const advance = async (ms: number) => {
  const end = clock + ms;
  for (;;) {
    await settle();
    const next = timers.sort((a, b) => a.at - b.at)[0];
    if (!next || next.at > end) break;
    timers.shift();
    clock = next.at;
    next.run();
  }
  clock = end;
};

await import("../src/world/gameBridge.js" as string);
const { default: wildMaxxing } = await import(
  "../src/features/wildMaxxing.js" as string
);
const { landFront, landState } = await import("../src/api/game.js" as string);
wildMaxxing.enable();
const card = page.document.querySelector("#auramaxxing-section-wildmaxxing")!;
const text = (name: string) =>
  card.querySelector(`[data-${name}]`)!.textContent;
const toggle = card.querySelector<HTMLInputElement>("[data-toggle]")!;
assert.equal(toggle.checked, false);
toggle.click();

const LATENCY_TICKS = 2;
const STALL_TICKS = 30;
// More than a poll apart, so that one always falls between the catch-up and the
// landing.
const STALLED_LATENCY_TICKS = 8;
const NOTHING_FREE = "No free land touches you";
const loader = new NodeGameMapLoader(
  path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../resources/maps",
  ),
);

type Options = {
  map: string;
  seed: number;
  spawn: [number, number];
  seconds: number;
  msPerTick?: number;
  dropEvery?: number;
  stallAfter?: number;
  disturb?: boolean;
  turnOff?: boolean;
};
const match = async (options: Options) => {
  const { map, seed, spawn, seconds, msPerTick = 100 } = options;
  const config: any = {
    gameMap: map,
    gameMapSize: "Normal",
    gameType: "Public",
    gameMode: "Free For All",
    difficulty: "Medium",
    nations: "default",
    bots: 400,
    donateGold: false,
    donateTroops: false,
    infiniteGold: false,
    infiniteTroops: false,
    instantBuild: false,
    randomSpawn: false,
    spawnImmunityDuration: 50,
    disabledUnits: [],
  };
  const clientID = "aaaaaa10";
  const start: any = {
    gameID: `g${String(seed).padStart(7, "a")}`,
    lobbyCreatedAt: 0,
    config,
    players: [{ clientID, username: "p0", clanTag: null }],
  };
  let turn = 0;
  // A lag spike: the client hears nothing for a while, then everything at once,
  // and what it ordered meanwhile lands only after that.
  let stallEnd = 0;
  const held: any[] = [];
  const files = await loadMapFiles(loader, config.gameMap, config.gameMapSize);
  let view: any;
  const runner = await createGameRunner(start, clientID, files, (gu: any) => {
    assert.equal(gu.errMsg, undefined, gu.stack);
    held.push(gu);
    if (turn >= stallEnd) for (const late of held.splice(0)) view.update(late);
  });
  const game: any = runner.game;
  const me = game.playerByClientID(clientID);
  view = new GameView(
    {
      playerBorderTiles: async (id: string) => runner.playerBorderTiles(id),
    } as any,
    new Config(config, false),
    await loadTerrainMap(files),
    clientID,
    "p0",
    null,
    start.gameID,
    start.players,
  );

  // Counted on the engine's own state, to hold the client's numbers against.
  const freeFront = () => {
    const clean = [0, 0, 0];
    const fallout = [0, 0, 0];
    const seen = new Set<number>();
    me.borderTiles().forEach((border: number) => {
      for (const tile of game.neighbors(border)) {
        if (seen.has(tile) || game.hasOwner(tile)) continue;
        if (!game.isLand(tile) || game.isImpassable(tile)) continue;
        seen.add(tile);
        (game.hasFallout(tile) ? fallout : clean)[game.terrainType(tile)]++;
      }
    });
    return { tiles: seen.size, clean, fallout };
  };

  let spawnEnd = Infinity;
  const inFlight: { turn: number; intent: any }[] = [];
  const sends: number[] = [];
  let leastKept = 1;
  let cancels = 0;
  class Attack {
    constructor(
      public targetID: string | null,
      public troops: number,
    ) {}
  }
  class Cancel {
    constructor(public attackID: string) {}
  }
  class Boat {}
  menu.game = view;
  menu.eventBus = {
    subscriptions: new Set([
      { eventType: Boat, callback: function onSendBoatAttackIntent() {} },
      { eventType: Attack, callback: function onSendAttackIntent() {} },
      { eventType: Cancel, callback: function onCancelAttackIntentEvent() {} },
    ]),
    emit: (event: Attack | Cancel) => {
      if (event instanceof Cancel) {
        cancels++;
        inFlight.push({
          turn: turn + LATENCY_TICKS,
          intent: { type: "cancel_attack", attackID: event.attackID, clientID },
        });
        return;
      }
      assert.ok(event instanceof Attack);
      assert.equal(event.targetID, null);
      assert.ok(event.troops >= 16 && event.troops <= view.myPlayer().troops());
      assert.ok(freeFront().tiles > 0, "sent with no free land at the border");
      assert.equal(inFlight.length, 0, "ordered before the last order landed");
      sends.push(turn);
      const home = view.myPlayer().troops();
      leastKept = Math.min(leastKept, (home - event.troops) / home);
      if (sends.length === options.stallAfter) stallEnd = turn + STALL_TICKS;
      if (options.dropEvery && sends.length % options.dropEvery === 0) return;
      inFlight.push({
        turn:
          turn < stallEnd
            ? stallEnd + STALLED_LATENCY_TICKS
            : turn + LATENCY_TICKS,
        intent: { type: "attack", ...event, clientID },
      });
    },
  };
  page.document.body.classList.add("in-game");

  const step = async (intents: any[] = []) => {
    while (inFlight[0]?.turn <= turn) intents.push(inFlight.shift()!.intent);
    runner.addTurn({ turnNumber: turn, intents } as any);
    assert.ok(runner.executeNextTick(runner.pendingTurns()));
    turn++;
    for (const attack of me.outgoingAttacks()) {
      assert.equal(attack.target().isPlayer(), false, "attacked a player");
    }
    await advance(msPerTick);
  };
  while (turn < 20) await step();
  await step([{ type: "spawn", clientID, tile: game.ref(...spawn) }]);
  while (game.inSpawnPhase()) await step();
  assert.equal(sends.length, 0);
  spawnEnd = turn;

  const marks: string[] = [];
  let result = { tiles: 0, army: 0 };
  let idleSince: number | null = null;
  for (let t = 0; t <= seconds * 10; t++) {
    if (t % 100 === 0 && held.length === 0) {
      const attacking = me
        .outgoingAttacks()
        .reduce((sum: number, attack: any) => sum + attack.troops(), 0);
      result = {
        tiles: me.numTilesOwned(),
        army: Math.round(me.troops() + attacking),
      };
      marks.push(`${t / 10}s ${result.tiles}/${result.army}`);

      const state = await landState();
      const owned = game
        .players()
        .reduce((sum: number, p: any) => sum + p.numTilesOwned(), 0);
      assert.equal(state.tiles, me.numTilesOwned());
      assert.equal(state.freeTiles, game.numLandTiles() - owned);
      const front = await landFront();
      const { tiles, clean, fallout } = front;
      assert.deepEqual({ tiles, clean, fallout }, freeFront());
      assert.equal(front.troops, me.troops());
      assert.equal(front.attacking, attacking);
      assert.equal(front.maxTroops, game.config().maxTroops(me));
      const slope = 1200 * me.numTilesOwned() ** -0.4;
      assert.ok(Math.abs(front.maxTroopsPerTile / slope - 1) < 0.01);
    }
    if (freeFront().tiles > 0) idleSince = null;
    else idleSince ??= turn;
    if (idleSince !== null && (turn - idleSince) * msPerTick > 6000) {
      assert.equal(text("status"), NOTHING_FREE);
    }
    await step();
  }
  const expansionEnd = sends.at(-1)!;

  if (options.turnOff) {
    const before = sends.length;
    while (sends.length === before) await step();
    // Unticked with an order still on its way: the worst moment.
    assert.ok(inFlight.length > 0 && freeFront().tiles > 0);
    toggle.click();
    const ordered = sends.length;
    for (let i = 0; i < 15; i++) await step();
    const tiles = me.numTilesOwned();
    let most = tiles;
    for (let i = 0; i < 50; i++) {
      await step();
      most = Math.max(most, me.numTilesOwned());
    }
    assert.equal(sends.length, ordered);
    assert.equal(most, tiles, "kept expanding after it was turned off");
    assert.equal(me.outgoingAttacks().length, 0);
    assert.ok(cancels > 0);
    assert.equal(text("status"), "Off");
    print(`turned off: ${cancels} recalls, no tile taken 1.5 s later`);
    toggle.click();
    for (let i = 0; i < 40; i++) await step();
    assert.ok(sends.length > ordered, "resumes when turned on again");
  }

  if (options.disturb) {
    assert.equal(text("status"), NOTHING_FREE);
    // A nuke's worth of our own land turns into free land with fallout.
    const before = sends.length;
    game.addExecution({
      init() {
        for (const tile of [...me.borderTiles()].slice(0, 60)) {
          me.relinquish(tile);
          game.setFallout(tile, true);
        }
      },
      tick() {},
      isActive: () => false,
      activeDuringSpawnPhase: () => true,
    });
    for (let i = 0; i < 250; i++) await step();
    assert.ok(sends.length > before, "resumes when land is free again");
    assert.equal(freeFront().tiles, 0);
    assert.equal(text("status"), NOTHING_FREE);

    await advance(10_000);
    assert.equal(text("status"), "Waiting for the next turn");
  }

  for (const [ticks, limit] of [
    [1000 / msPerTick, 10],
    [60_000 / msPerTick, 150],
  ]) {
    for (const from of sends) {
      const burst = sends.filter((at) => at >= from && at < from + ticks);
      assert.ok(burst.length <= limit, "over the server's rate limit");
    }
  }
  assert.ok(sends[0] - spawnEnd <= 1000 / msPerTick, "starts within a second");
  assert.deepEqual(failures, []);
  page.document.body.classList.remove("in-game");
  await advance(1000);
  assert.equal(text("status"), "Waiting for the next match");
  print(
    `${map} ${seed}: first order ${sends[0] - spawnEnd} ticks after the spawn phase, ` +
      `${sends.length} orders, largest keeps ${Math.round(leastKept * 100)}% home, last of the expansion at ${(expansionEnd - spawnEnd) / 10} s\n  ${marks.join("  ")}`,
  );
  return result;
};

// What the policy this feature is built on held after 60 s from the same spawn
// in the same game, deciding on exact 2 s marks inside the engine. Rivals react
// to every order, so the two games drift apart: hence the tolerance.
const TOLERANCE = 0.15;
const compared: (Options & { tiles: number; army: number })[] = [
  { map: "Europe", seed: 1, spawn: [2630, 1535], tiles: 12963, army: 227386 },
  { map: "Europe", seed: 4, spawn: [1938, 194], tiles: 5999, army: 376024 },
  { map: "World", seed: 2, spawn: [1509, 308], tiles: 3576, army: 265299 },
  { map: "World", seed: 4, spawn: [666, 65], tiles: 2905, army: 252718 },
].map((game) => ({ ...game, spawn: game.spawn as [number, number], seconds: 60 }));
const [, , only] = process.argv;
if (only !== undefined) {
  const job = JSON.parse(only);
  const result = await match(job);
  if (job.tiles) {
    assert.ok(result.tiles >= job.tiles * (1 - TOLERANCE), "too few tiles");
    assert.ok(result.army >= job.army * (1 - TOLERANCE), "too small an army");
  }
  process.exit();
}

const { map, seed, spawn } = compared[2];
const jobs = [
  ...compared.map((game) => ({ ...game, disturb: true })),
  { map, seed, spawn, seconds: 40, msPerTick: 20 },
  { map, seed, spawn, seconds: 40, dropEvery: 3 },
  { map, seed, spawn, seconds: 40, stallAfter: 4 },
  { map, seed, spawn, seconds: 10, turnOff: true },
];
const PROCESSES = 4;
const play = async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const child = fork(fileURLToPath(import.meta.url), [JSON.stringify(job)]);
    const code = await new Promise((resolve) => child.once("exit", resolve));
    assert.equal(code, 0, `failed: ${JSON.stringify(job)}`);
  }
};
await Promise.all(Array.from({ length: PROCESSES }, play));
print("wildEngine ok");
process.exit();
