import {
  GameMapSize,
  PlayerType,
  TerrainType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { maps } from "@openfront/engine-api/game/Maps.gen";
import { PseudoRandom } from "@openfront/engine-lib/PseudoRandom";
import { createGameRunner } from "@openfront/engine/GameRunner";
import { readFileSync } from "node:fs";
import path from "node:path";

// This is a private, offline simulation of the real engine: nothing here talks
// to a game server.
const PER_SECOND = 10;
const PER_MINUTE = 150;
const TICKS_PER_SECOND = 10;

const quiet = () => {};
console.debug = quiet;
console.warn = quiet;
const say = console.log;
console.log = quiet;
export const print = say;

const loadFiles = (id: string, root: string) => {
  const dir = path.join(root, "resources/maps", id.toLowerCase());
  const bytes = (name: string) =>
    new Uint8Array(readFileSync(path.join(dir, name)));
  return {
    map: maps.find((m: any) => m.id.toLowerCase() === id.toLowerCase())!.type,
    mapSize: GameMapSize.Normal,
    manifest: JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8")),
    mapBin: bytes("map.bin"),
    map4xBin: bytes("map4x.bin"),
    map16xBin: bytes("map16x.bin"),
  };
};

const terrainAround = (game: any, tile: number, r: number) => {
  const x0 = game.x(tile),
    y0 = game.y(tile);
  const n = { plains: 0, highland: 0, mountain: 0, water: 0, owned: 0, all: 0 };
  for (let x = x0 - r; x <= x0 + r; x += 2)
    for (let y = y0 - r; y <= y0 + r; y += 2) {
      n.all++;
      if (!game.isValidCoord(x, y)) {
        n.water++;
        continue;
      }
      const t = game.ref(x, y);
      if (!game.isLand(t) || game.isImpassable(t)) {
        n.water++;
        continue;
      }
      if (game.hasOwner(t)) n.owned++;
      const type = game.terrainType(t);
      if (type === TerrainType.Plains) n.plains++;
      else if (type === TerrainType.Highland) n.highland++;
      else n.mountain++;
    }
  return n;
};

const pickSpawns = (game: any, count: number, rand: PseudoRandom) => {
  const spawns: number[] = [];
  const taken = game
    .players()
    .filter((p: any) => p.type() !== PlayerType.Bot && p.numTilesOwned() > 0)
    .map((p: any) => p.spawnTile());
  for (let tries = 0; spawns.length < count && tries < 200000; tries++) {
    const t = game.ref(
      rand.nextInt(10, game.width() - 10),
      rand.nextInt(10, game.height() - 10),
    );
    if (!game.isLand(t) || game.hasOwner(t) || game.isImpassable(t)) continue;
    const near = terrainAround(game, t, 30);
    if (near.water / near.all > 0.35) continue;
    const min = tries < 100000 ? 60 : 35;
    if ([...taken, ...spawns].some((s) => game.manhattanDist(s, t) < min))
      continue;
    spawns.push(t);
  }
  return spawns;
};

/** What a policy may read: only things a player sees on screen. */
class View {
  t = 0;
  constructor(
    private game: any,
    private me: any,
    public memory: any,
    public limits: { left: () => number },
  ) {}
  get seconds() {
    return this.t / TICKS_PER_SECOND;
  }
  get troops(): number {
    return this.me.troops();
  }
  get maxTroops(): number {
    return this.game.config().maxTroops(this.me);
  }
  /** troops / maxTroops */
  get fill(): number {
    return this.troops / this.maxTroops;
  }
  /** troops gained per tick right now */
  get growth(): number {
    return this.game.config().troopIncreaseRate(this.me);
  }
  get tiles(): number {
    return this.me.numTilesOwned();
  }
  get gold(): number {
    return Number(this.me.gold());
  }
  get cities(): number {
    return this.me.units(UnitType.City).length;
  }
  get cityCost(): number {
    return Number(this.game.unitInfo(UnitType.City).cost(this.game, this.me));
  }
  /** Outgoing attacks. target is "wild" or a player id. */
  get attacks() {
    return this.me.outgoingAttacks().map((a: any) => ({
      id: a.id(),
      target: a.target().isPlayer() ? a.target().id() : "wild",
      troops: a.troops() as number,
      border: a.borderSize() as number,
    }));
  }
  attacking(target: string): number {
    return this.attacks
      .filter((a: any) => a.target === target)
      .reduce((n: number, a: any) => n + a.troops, 0);
  }
  get incoming() {
    return this.me.incomingAttacks().map((a: any) => ({
      from: a.attacker().id(),
      troops: a.troops() as number,
    }));
  }
  /** Is there free land touching the border? Costs a border scan. */
  get wild() {
    return this.border().wild;
  }
  /** Neighbours: {id, type: HUMAN|NATION|BOT, tiles, troops, gold, shared, allied, attackable} */
  get neighbors() {
    return this.border().players;
  }
  private scannedAt = -1;
  private scanned: any = null;
  private border() {
    if (this.scannedAt === this.t) return this.scanned;
    const g = this.game;
    const wild = { tiles: 0, plains: 0, highland: 0, mountain: 0 };
    const shared = new Map<any, number>();
    const seen = new Set<number>();
    this.me.borderTiles().forEach((b: number) => {
      for (const n of g.neighbors(b)) {
        if (seen.has(n) || !g.isLand(n) || g.isImpassable(n)) continue;
        seen.add(n);
        const o = g.owner(n);
        if (o === this.me) continue;
        if (o.isPlayer()) {
          shared.set(o, (shared.get(o) ?? 0) + 1);
          continue;
        }
        wild.tiles++;
        const type = g.terrainType(n);
        if (type === TerrainType.Plains) wild.plains++;
        else if (type === TerrainType.Highland) wild.highland++;
        else wild.mountain++;
      }
    });
    this.scannedAt = this.t;
    this.scanned = {
      wild,
      players: [...shared].map(([p, n]) => ({
        id: p.id(),
        type: p.type() as string,
        tiles: p.numTilesOwned() as number,
        troops: p.troops() as number,
        gold: Number(p.gold()),
        shared: n,
        allied: this.me.isFriendly(p) as boolean,
        attackable: this.me.canAttackPlayer(p) as boolean,
        busy: p.outgoingAttacks().length as number,
      })),
    };
    return this.scanned;
  }
}

const citySpot = (game: any, me: any, rand: PseudoRandom) => {
  const tiles = [...me.tiles()];
  for (let i = 0; i < 40; i++) {
    const spot = me.canBuild(
      UnitType.City,
      tiles[rand.nextInt(0, tiles.length)],
    );
    if (spot !== false) return spot;
  }
  return null;
};

/**
 * One game. Every entry of `players` is {policy, make} where make() returns
 * (view) => action | action[] | null, called once per tick (100 ms).
 */
export async function play(opts: {
  root: string;
  map: string;
  seed: number;
  players: { policy: string; make: () => (v: any) => any }[];
  seconds: number;
  rotate?: number;
  sample?: number;
  bots?: number;
  nations?: boolean;
  difficulty?: string;
  /** Ticks between a decision and the server applying it. */
  latency?: number;
  spawnPicker?: (game: any, tries: number[]) => number;
}) {
  const { players, seconds, seed } = opts;
  const id = (i: number) => `aaaaaa${String(10 + i)}`;
  const files = loadFiles(opts.map, opts.root);
  const errors: string[] = [];
  const runner = await createGameRunner(
    {
      gameID: `g${String(seed).padStart(7, "a")}`,
      lobbyCreatedAt: 0,
      players: players.map((_, i) => ({
        clientID: id(i),
        username: `p${i}`,
      })),
      config: {
        gameMap: files.map,
        gameMapSize: files.mapSize,
        gameType: "Public",
        gameMode: "Free For All",
        difficulty: opts.difficulty ?? "Medium",
        nations: opts.nations === false ? "disabled" : "default",
        bots: opts.bots ?? 400,
        donateGold: false,
        donateTroops: false,
        infiniteGold: false,
        infiniteTroops: false,
        instantBuild: false,
        randomSpawn: false,
        spawnImmunityDuration: 50,
        disabledUnits: [],
      },
    } as any,
    id(0),
    files as any,
    (u: any) => {
      if (u.errMsg) errors.push(u.errMsg);
    },
  );
  const game: any = runner.game;
  let turn = 0;
  const step = (intents: any[] = []) => {
    runner.addTurn({ turnNumber: turn++, intents } as any);
    runner.executeNextTick();
    if (errors.length) throw new Error(errors[0]);
  };
  const rand = new PseudoRandom(seed * 7919 + 13);
  for (let i = 0; i < 20; i++) step();
  const spots = pickSpawns(game, players.length, rand);
  if (spots.length < players.length) throw new Error("not enough spawns");
  const spawnOf = (i: number) => spots[(i + (opts.rotate ?? 0)) % spots.length];
  step(
    players.map((_, i) => ({
      type: "spawn",
      clientID: id(i),
      tile: spawnOf(i),
    })),
  );
  while (game.inSpawnPhase()) step();

  const latency = opts.latency ?? 2;
  const seats = players.map((p, i) => {
    const me = game.playerByClientID(id(i));
    const sent: number[] = [];
    let now = 0;
    const left = () =>
      Math.min(
        PER_SECOND - sent.filter((s) => now - s < 10).length,
        PER_MINUTE - sent.filter((s) => now - s < 600).length,
      );
    const view = new View(game, me, {}, { left });
    return {
      p,
      me,
      view,
      act: p.make(),
      sent,
      left,
      clicks: 0,
      dropped: 0,
      setNow: (t: number) => (now = t),
      series: [] as any[],
      terrain: terrainAround(game, spawnOf(i), 40),
    };
  });
  const queue: { at: number; intent: any }[] = [];
  const total = seconds * TICKS_PER_SECOND;
  const every = (opts.sample ?? 15) * TICKS_PER_SECOND;
  const record = (t: number) => {
    for (const s of seats) {
      const out = s.me
        .outgoingAttacks()
        .reduce((n: number, a: any) => n + a.troops(), 0);
      s.series.push({
        s: t / TICKS_PER_SECOND,
        tiles: s.me.numTilesOwned(),
        troops: Math.round(s.me.troops()),
        army: s.me.isAlive() ? Math.round(s.me.troops() + out) : 0,
        max: Math.round(s.me.isAlive() ? game.config().maxTroops(s.me) : 0),
        gold: Number(s.me.gold()),
        cities: s.me.units(UnitType.City).length,
        clicks: s.clicks,
      });
    }
  };
  for (let t = 0; t < total; t++) {
    if (t % every === 0) record(t);
    for (let i = 0; i < seats.length; i++) {
      const s = seats[i];
      if (!s.me.isAlive()) continue;
      s.view.t = t;
      s.setNow(t);
      const acts = [s.act(s.view) ?? []].flat();
      for (const a of acts) {
        if (s.left() <= 0) {
          s.dropped++;
          continue;
        }
        let intent: any = null;
        if (a.attack !== undefined) {
          const troops = a.troops ?? s.me.troops() * a.ratio;
          if (!(troops > 0)) continue;
          intent = {
            type: "attack",
            targetID: a.attack === "wild" ? null : a.attack,
            troops,
          };
        } else if (a.build === "City") {
          const tile = citySpot(game, s.me, rand);
          if (tile === null) continue;
          intent = { type: "build_unit", unit: UnitType.City, tile };
        } else if (a.ally !== undefined) {
          intent = { type: "allianceRequest", recipient: a.ally };
        } else if (a.cancel !== undefined) {
          intent = { type: "cancel_attack", attackID: a.cancel };
        } else throw new Error("unknown action " + JSON.stringify(a));
        s.sent.push(t);
        s.clicks++;
        queue.push({ at: t + latency, intent: { ...intent, clientID: id(i) } });
      }
    }
    const due = [];
    while (queue.length && queue[0].at <= t) due.push(queue.shift()!.intent);
    step(due);
  }
  record(total);
  const others = game
    .players()
    .filter((p: any) => p.type() === PlayerType.Nation)
    .map((p: any) => p.numTilesOwned())
    .sort((a: number, b: number) => b - a);
  return {
    map: opts.map,
    seed,
    nationsTop: others.slice(0, 3),
    seats: seats.map((s) => ({
      policy: s.p.policy,
      terrain: s.terrain,
      dropped: s.dropped,
      series: s.series,
    })),
  };
}
