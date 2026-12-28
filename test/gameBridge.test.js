import assert from "node:assert/strict";

const REQUEST = "auramaxxing:game-request";
const RESPONSE = "auramaxxing:game-response";

class TestCustomEvent extends Event {
  constructor(type, { detail }) {
    super(type);
    this.detail = detail;
  }
}

globalThis.CustomEvent = TestCustomEvent;
globalThis.window = new EventTarget();

let buildables = [];
let ownedUnits = [];
let screenWorld = { x: 1, y: 1 };
let projectOffset = 0;
let lastRef = null;
let allianceInteraction = { canSendAllianceRequest: true };
let allianceInteractionCalls = 0;
const emitted = [];
class SendAllianceRequestIntentEvent {
  constructor(requestor, recipient) {
    this.requestor = requestor;
    this.recipient = recipient;
  }
}
class SendAllianceExtensionIntentEvent {
  constructor(recipient) {
    this.recipient = recipient;
  }
}
class SendUpgradeStructureIntentEvent {
  constructor(unitId, unitType, amount) {
    this.unitId = unitId;
    this.unitType = unitType;
    this.amount = amount;
  }
}
class SendBoatAttackIntentEvent {
  constructor(dst, troops) {
    this.dst = dst;
    this.troops = troops;
  }
}
class SendAttackIntentEvent {
  constructor(targetID, troops) {
    this.targetID = targetID;
    this.troops = troops;
  }
}
class BuildUnitIntentEvent {
  constructor(unit, tile, rocketDirectionUp) {
    this.unit = unit;
    this.tile = tile;
    this.rocketDirectionUp = rocketDirectionUp;
  }
}
// Bundled constructors lose their names, so the handlers must identify them.
class CancelAttackIntentEvent {
  constructor(attackID) {
    this.attackID = attackID;
  }
}

const transportHandlers = [
  [BuildUnitIntentEvent, function onBuildUnitIntent() {}],
  [SendBoatAttackIntentEvent, function onSendBoatAttackIntent() {}],
  [SendAttackIntentEvent, function onSendAttackIntent() {}],
  [SendUpgradeStructureIntentEvent, function onSendUpgradeStructureIntent() {}],
  [SendAllianceRequestIntentEvent, function onSendAllianceRequest() {}],
  [
    SendAllianceExtensionIntentEvent,
    function onSendAllianceExtensionIntent() {},
  ],
].map(([eventType, callback]) => {
  Object.defineProperty(eventType, "name", { value: "minified" });
  return { eventType, callback };
});
const pageBus = {
  listeners: new Map(
    transportHandlers.map(({ eventType, callback }) => [
      eventType,
      [{ callback: (event) => callback(event) }],
    ]),
  ),
};
const lobbyBus = {
  listeners: new Map(),
  subscriptions: new Set(transportHandlers),
  parent: pageBus,
};
const eventBus = {
  listeners: new Map(),
  subscriptions: new Set(),
  parent: lobbyBus,
  emit: (event) => emitted.push(event),
};
const other = {
  id: () => "other-player",
  type: () => "HUMAN",
  isAlive: () => true,
  isDisconnected: () => false,
  nameLocation: () => ({ x: 2, y: 2 }),
};
const bot = {
  id: () => "bot-player",
  type: () => "BOT",
  isAlive: () => true,
  isDisconnected: () => false,
  nameLocation: () => ({ x: 3, y: 3 }),
};
const nation = {
  id: () => "nation-player",
  type: () => "NATION",
  isAlive: () => true,
  isDisconnected: () => false,
  nameLocation: () => ({ x: 4, y: 4 }),
};
const player = {
  buildables: async () => buildables,
  units: () => ownedUnits,
  gold: () => 4000000n,
  readyMissileCount: () => 4,
  troops: () => 60000,
  id: () => "my-player",
  isAlive: () => playerAlive,
  isFriendly: () => false,
  isRequestingAllianceWith: () => false,
  isAlliedWith: () => false,
  alliances: () => [],
  actions: async () => {
    allianceInteractionCalls++;
    return { interaction: allianceInteraction };
  },
};
let playerAlive = true;
let activePlayer = player;
const game = {
  myPlayer: () => activePlayer,
  config: () => ({
    maxTroops: () => 100000,
    troopIncreaseRate: () => 321.5,
  }),
  players: () => [player, other, bot, nation],
  isValidCoord: () => true,
  inSpawnPhase: () => false,
  ref: (x, y) => {
    lastRef = { x, y };
    return { x, y };
  },
  owner: ({ x, y }) =>
    x === 2 && y === 2 ? other : x === 4 && y === 4 ? nation : player,
};
const transformHandler = {
  screenToWorldCoordinates: () => screenWorld,
  worldToScreenCoordinates: ({ x, y }) => ({
    x: x * 10 + projectOffset,
    y: y * 10 + projectOffset,
  }),
};
const uiState = { preventStacking: false, rocketDirectionUp: false };
globalThis.document = {
  documentElement: { dataset: {} },
  querySelector: () => ({
    game,
    eventBus,
    transformHandler,
    uiState,
  }),
};

await import("../src/world/gameBridge.js");

let nextId = 0;
const request = (payload) =>
  new Promise((resolve) => {
    const id = ++nextId;
    const onResponse = (event) => {
      const response = JSON.parse(event.detail);
      if (response.id !== id) return;
      window.removeEventListener(RESPONSE, onResponse);
      resolve(response);
    };
    window.addEventListener(RESPONSE, onResponse);
    window.dispatchEvent(
      new CustomEvent(REQUEST, {
        detail: JSON.stringify({
          id,
          ...payload,
        }),
      }),
    );
  });

const inspect = (unitType, count, usesMissile = false, target = {}) =>
  request({
    kind: "inspect",
    screenX: 10,
    screenY: 20,
    unitType,
    usesMissile,
    count,
    ...target,
  });

assert.deepEqual(await inspect("City", 5), {
  kind: "inspect",
  id: 1,
  ready: false,
});

buildables = [
  {
    canBuild: false,
    canUpgrade: 1,
    cost: 250000n,
    upgradeCosts: [250000n, 750000n, 1500000n, 2500000n, 3500000n],
  },
];
ownedUnits = [
  { id: () => 1, level: () => 4 },
  { id: () => 2, level: () => 2 },
];
const upgrade = await inspect("City", 5);
assert.equal(upgrade.batchCost, "3500000");
assert.equal(upgrade.canBuild, false);
assert.equal(upgrade.canUpgrade, true);
assert.equal(upgrade.worldX, 1);
assert.equal(upgrade.worldY, 1);
assert.equal(upgrade.targetUnitId, 1);
assert.deepEqual(upgrade.upgradeCosts, [
  "250000",
  "750000",
  "1500000",
  "2500000",
  "3500000",
]);
assert.deepEqual(upgrade.units, [
  { id: 1, level: 4 },
  { id: 2, level: 2 },
]);

screenWorld = { x: 9, y: 9 };
const lockedWorld = await inspect("City", 1, false, {
  worldX: 1,
  worldY: 1,
});
assert.equal(lockedWorld.worldX, 1);
assert.equal(lockedWorld.worldY, 1);
assert.deepEqual(lastRef, { x: 1, y: 1 });

assert.deepEqual(await request({ kind: "project", worldX: 1, worldY: 1 }), {
  kind: "project",
  id: 4,
  ready: true,
  valid: true,
  screenX: 15,
  screenY: 15,
});
projectOffset = 100;
assert.deepEqual(await request({ kind: "project", worldX: 1, worldY: 1 }), {
  kind: "project",
  id: 5,
  ready: true,
  valid: true,
  screenX: 115,
  screenY: 115,
});

buildables = [
  {
    canBuild: 1,
    canUpgrade: false,
    cost: 750000n,
  },
];
ownedUnits = [];
const atomBombs = await inspect("Atom Bomb", 5, true);
assert.equal(atomBombs.batchCost, "3750000");
assert.equal(atomBombs.upgradeCosts, null);
assert.equal(atomBombs.readyMissiles, 4);

assert.deepEqual(await request({ kind: "allianceState" }), {
  kind: "allianceState",
  id: 7,
  ready: true,
  actions: [
    { type: "request", recipient: "other-player" },
    { type: "request", recipient: "nation-player" },
  ],
});
assert.equal(allianceInteractionCalls, 2);

assert.deepEqual(
  await request({
    kind: "allianceAction",
    action: "request",
    recipient: "other-player",
    token: "request-action",
  }),
  { kind: "allianceAction", id: 8, ready: true, sent: true },
);
assert.equal(emitted[0] instanceof SendAllianceRequestIntentEvent, true);
assert.equal(emitted[0].recipient, other);

allianceInteraction = {
  canSendAllianceRequest: false,
  allianceInfo: { canExtend: true },
};
assert.deepEqual(
  await request({
    kind: "allianceAction",
    action: "extension",
    recipient: "other-player",
    token: "extension-action",
  }),
  { kind: "allianceAction", id: 9, ready: true, sent: true },
);
assert.equal(emitted[1] instanceof SendAllianceExtensionIntentEvent, true);
assert.equal(emitted[1].recipient, other);

let finishInteraction;
player.actions = () =>
  new Promise((resolve) => {
    finishInteraction = resolve;
  });
const cancelledAction = request({
  kind: "allianceAction",
  action: "extension",
  recipient: "other-player",
  token: "cancel-me",
});
assert.deepEqual(
  await request({ kind: "allianceCancel", token: "cancel-me" }),
  { kind: "allianceCancel", id: 11, ready: true },
);
finishInteraction({ interaction: allianceInteraction });
assert.deepEqual(await cancelledAction, {
  kind: "allianceAction",
  id: 10,
  ready: true,
  sent: false,
});
assert.equal(emitted.length, 2);

assert.deepEqual(await request({ kind: "troops" }), {
  kind: "troops",
  id: 12,
  ready: true,
  troops: 60000,
  maxTroops: 100000,
  increasePerSecond: 3215,
});
playerAlive = false;
assert.deepEqual(await request({ kind: "troops" }), {
  kind: "troops",
  id: 13,
  ready: false,
});
playerAlive = true;
activePlayer = null;
assert.deepEqual(await request({ kind: "troops" }), {
  kind: "troops",
  id: 14,
  ready: false,
});

activePlayer = player;

const rules = {
  nukeSpeed: () => 10,
  SAMCooldown: () => 90,
  SiloCooldown: () => 90,
  samRange: (l) => 150 - 480 / (l + 5),
  maxSamRange: () => 150,
  msPerTick: () => 100,
  structureMinDist: () => 15,
};
const unit = (id, level, friendly = false, underConstruction = false) => ({
  id: () => id,
  level: () => level,
  tile: () => ({ x: 100 + id, y: 200 }),
  isActive: () => true,
  isUnderConstruction: () => underConstruction,
  missileTimerQueue: () => [95],
  owner: () => ({ isFriendly: () => friendly, isOnSameTeam: () => false }),
  state: { samUpgradeStartTick: null },
});
Object.assign(game, {
  config: () => rules,
  ticks: () => 100,
  x: (t) => t.x,
  y: (t) => t.y,
  height: () => 800,
  width: () => 1200,
  hasOwner: () => false,
  isLand: () => true,
  isImpassable: () => false,
  units: (type) =>
    type === "SAM Launcher"
      ? [unit(1, 100), unit(2, 50, true), unit(3, 10, false, true)]
      : [],
});
ownedUnits = [unit(4, 51)];
player.buildables = async (_, types) => [
  { cost: types[0] === "Atom Bomb" ? 750000n : 1000000n, canBuild: false },
];
const breach = await request({ kind: "breachState", worldX: 800, worldY: 400 });
assert.equal(breach.ready, true);
assert.equal(breach.valid, true);
assert.deepEqual(breach.target, { x: 800, y: 400 });
assert.equal(breach.sams.length, 2);
assert.deepEqual(breach.sams[0].queue, [-5]);
assert.equal(breach.silos[0].level, 51);
assert.equal(breach.rules.samCooldown, 90);
assert.equal(breach.bombCost, "750000");
assert.equal(breach.siloCost, "1000000");
assert.equal(breach.buildSites.length, 4);
assert.equal(emitted.length, 2);
const alliedTarget = {
  isFriendly: () => true,
  isOnSameTeam: () => false,
};
const enemyTarget = {
  isFriendly: () => false,
  isOnSameTeam: () => false,
};
const teammate = {
  isFriendly: () => true,
  isOnSameTeam: () => true,
};
let targetOwner = alliedTarget;
game.hasOwner = () => targetOwner !== null;
game.owner = ({ x, y }) => (x === 800 && y === 400 ? targetOwner : player);
game.units = (type) =>
  type === "SAM Launcher"
    ? [
        { ...unit(10, 5), owner: () => alliedTarget },
        { ...unit(11, 5), owner: () => enemyTarget },
        unit(12, 5, true),
        { ...unit(13, 5), owner: () => player },
        { ...unit(14, 5, false, true), owner: () => alliedTarget },
        { ...unit(15, 5), owner: () => alliedTarget, isActive: () => false },
        { ...unit(16, 5), owner: () => teammate },
      ]
    : [];
const breachFor = (onlyTarget = false) =>
  request({
    kind: "breachState",
    worldX: 800,
    worldY: 400,
    onlyTarget,
  });
const alliedBreach = await breachFor();
assert.equal(alliedBreach.protectedTarget, false);
assert.deepEqual(
  alliedBreach.sams.map((sam) => sam.id),
  [10, 11, 12],
);
assert.deepEqual(
  (await breachFor(true)).sams.map((sam) => sam.id),
  [10],
);
targetOwner = enemyTarget;
assert.deepEqual(
  (await breachFor()).sams.map((sam) => sam.id),
  [10, 11, 12],
);
assert.deepEqual(
  (await breachFor(true)).sams.map((sam) => sam.id),
  [11],
);
targetOwner = null;
assert.deepEqual((await breachFor(true)).sams, []);
assert.deepEqual(
  (await breachFor()).sams.map((sam) => sam.id),
  [10, 11, 12],
);
targetOwner = player;
assert.equal((await breachFor()).protectedTarget, true);
targetOwner = teammate;
assert.equal((await breachFor()).protectedTarget, true);
assert.equal(emitted.length, 2);
rules.SAMCooldown = undefined;
assert.equal(
  (await request({ kind: "breachState", worldX: 800, worldY: 400 })).ready,
  false,
);

emitted.length = 0;
assert.deepEqual(
  await request({ kind: "upgrade", unitId: 1, unitType: "City", amount: 50 }),
  { kind: "upgrade", id: nextId, ready: true, sent: true },
);
assert.equal(emitted[0] instanceof SendUpgradeStructureIntentEvent, true);
assert.deepEqual({ ...emitted[0] }, { unitId: 1, unitType: "City", amount: 50 });

const flash = (unitType) =>
  request({ kind: "flashBuild", screenX: 10, screenY: 20, unitType });
screenWorld = { x: 5, y: 6 };
player.buildables = async () => buildables;

emitted.length = 0;
buildables = [{ canBuild: false, canUpgrade: 7, cost: 1n }];
assert.deepEqual(await flash("City"), {
  kind: "flashBuild",
  id: nextId,
  ready: true,
  sent: true,
  possible: true,
  worldX: 5,
  worldY: 6,
});
assert.equal(emitted[0] instanceof SendUpgradeStructureIntentEvent, true);
assert.deepEqual({ ...emitted[0] }, { unitId: 7, unitType: "City", amount: 1 });

emitted.length = 0;
uiState.preventStacking = true;
buildables = [{ canBuild: 42, canUpgrade: 7, cost: 1n }];
assert.equal((await flash("City")).sent, true);
assert.equal(emitted[0] instanceof BuildUnitIntentEvent, true);
assert.deepEqual({ ...emitted[0] }, {
  unit: "City",
  tile: { x: 5, y: 6 },
  rocketDirectionUp: undefined,
});
uiState.preventStacking = false;

emitted.length = 0;
buildables = [{ canBuild: 42, canUpgrade: false, cost: 1n }];
await flash("Atom Bomb");
assert.equal(emitted[0].rocketDirectionUp, false);

emitted.length = 0;
buildables = [{ canBuild: false, canUpgrade: false, cost: 1n }];
const nothing = await flash("Defense Post");
assert.equal(nothing.sent, false);
assert.equal(nothing.possible, false);
assert.equal(emitted.length, 0);

buildables = [{ canBuild: 42, canUpgrade: false, cost: 1n }];
const plan = await request({
  kind: "flashBuild",
  screenX: 10,
  screenY: 20,
  unitType: "City",
  dryRun: true,
});
assert.deepEqual(
  { possible: plan.possible, sent: plan.sent, x: plan.worldX, y: plan.worldY },
  { possible: true, sent: false, x: 5, y: 6 },
);
assert.equal(emitted.length, 0);

screenWorld = { x: 9, y: 9 };
await request({ kind: "flashBuild", worldX: 5, worldY: 6, unitType: "City" });
assert.deepEqual(emitted[0].tile, { x: 5, y: 6 });

const boat = {
  id: () => 31,
  createdAt: () => 90,
  tile: () => ({ x: 7, y: 8 }),
  troops: () => 604,
};
const landowner = {
  ...other,
  isOnSameTeam: () => false,
};
Object.assign(rules, {
  msPerTick: () => 100,
  nukeMagnitudes: () => ({ inner: 80, outer: 100 }),
});
Object.assign(game, {
  gameOver: () => false,
  isCatchingUp: () => false,
  isShore: () => true,
  isSpawnImmunityActive: () => false,
  isNationSpawnImmunityActive: () => false,
  motionPlans: () =>
    new Map([[31, { path: [{ x: 1, y: 1 }, { x: 2, y: 1 }] }]]),
});
targetOwner = landowner;
ownedUnits = [boat];
player.troops = () => 60499;
const boatRequest = (kind, extra) =>
  request({ kind, worldX: 800, worldY: 400, ...extra });

const boats = await boatRequest("boatState");
assert.equal(boats.blastRadius, 100);
assert.equal(boats.obstacle, null);
assert.equal(boats.launch, null);
assert.deepEqual(boats.boats, [
  { id: 31, tick: 90, x: 7, y: 8, troops: 604 },
]);

// Refs are plain numbers in the game; that is how a launch tile is recognised.
const { x: tileX, y: tileY, owner: ownerAt } = game;
game.x = (t) => (typeof t === "number" ? t % 1000 : t.x);
game.y = (t) => (typeof t === "number" ? Math.floor(t / 1000) : t.y);
player.buildables = async () => [{ type: "Transport", canBuild: 5003 }];
const findLaunch = (owner) =>
  boatRequest("boatState", { findLaunch: true, owner });
let found = await findLaunch();
assert.deepEqual(found.landing, { x: 800, y: 400 });
assert.deepEqual(found.launch, { x: 3, y: 5 });

// Conquered target: the shores around it, the original owner's first.
const rival = { ...landowner, id: () => "rival" };
const shores = new Map([
  ["802,400", rival],
  ["800,410", landowner],
  ["800,449", landowner],
  ["826,425", rival],
]);
game.isShore = ({ x, y }) => shores.has(`${x},${y}`);
game.owner = ({ x, y }) => shores.get(`${x},${y}`) ?? player;
const landingFor = async (owner) => (await findLaunch(owner)).landing;
assert.deepEqual(await landingFor("other-player"), { x: 800, y: 410 });
assert.deepEqual(await landingFor("eliminated"), { x: 802, y: 400 });
assert.deepEqual(await landingFor(undefined), { x: 802, y: 400 });
shores.delete("802,400");
shores.delete("800,410");
assert.deepEqual(await landingFor("other-player"), { x: 800, y: 449 });
shores.delete("800,449");
assert.equal(await landingFor("other-player"), null, "51 tiles is too far");
Object.assign(game, { isShore: () => true, owner: ownerAt });

player.buildables = async () => [{ type: "Transport", canBuild: false }];
found = await findLaunch();
assert.equal(found.launch, null);
Object.assign(game, { x: tileX, y: tileY });

assert.deepEqual((await request({ kind: "boatRoute", unitId: 31 })).path, [
  { x: 1, y: 1 },
  { x: 2, y: 1 },
]);
assert.equal((await request({ kind: "boatRoute", unitId: 99 })).ready, false);

emitted.length = 0;
const landing = await boatRequest("boatSend", { percent: 1 });
assert.equal(landing.sent, true);
assert.equal(landing.troops, 604);
assert.equal(emitted[0] instanceof SendBoatAttackIntentEvent, true);
assert.deepEqual({ ...emitted[0] }, { dst: { x: 800, y: 400 }, troops: 604 });

emitted.length = 0;
const refuses = async (obstacle) => {
  assert.equal((await boatRequest("boatState")).obstacle, obstacle);
  assert.equal((await boatRequest("boatSend", { percent: 1 })).sent, false);
};
targetOwner = player;
await refuses("self");
targetOwner = landowner;
player.isFriendly = () => true;
await refuses("friendly");
landowner.isDisconnected = () => true;
assert.equal((await boatRequest("boatState")).obstacle, null);
landowner.isDisconnected = () => false;
player.isFriendly = () => false;
game.isSpawnImmunityActive = () => true;
await refuses("immune");
game.isSpawnImmunityActive = () => false;
player.troops = () => 99;
assert.equal((await boatRequest("boatSend", { percent: 1 })).sent, false);
assert.equal(emitted.length, 0);

// A 5x3 map: we own the middle column, left of it is free (one tile with
// fallout), right of it are a rival, an impassable tile and water.
const OWNERS = [0, 0, 1, 2, 2, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0];
const tileOf = (x, y) => y * 5 + x;
let myTiles = 3;
let landTiles = 14;
Object.assign(player, {
  numTilesOwned: () => myTiles,
  borderTiles: async () => ({ borderTiles: new Set([2, 7, 12]) }),
  troops: () => 5000,
  outgoingAttacks: () => [
    { id: "wild", targetID: 0, troops: 300, retreating: false },
    { id: "back", targetID: 0, troops: 50, retreating: true },
    { id: "rival", targetID: 2, troops: 700, retreating: false },
  ],
});
other.numTilesOwned = () => 2;
Object.assign(rules, {
  maxTroops: (p) => 100_000 + 20 * p.numTilesOwned() * p.troopsFactor(),
});
player.troopsFactor = () => 2;
Object.assign(game, {
  players: () => [player, other],
  isCatchingUp: () => false,
  numLandTiles: () => landTiles,
  numTilesWithFallout: () => 7,
  hasOwner: (t) => OWNERS[t] !== 0,
  isLand: (t) => t !== tileOf(3, 2),
  isImpassable: (t) => t === tileOf(3, 1),
  hasFallout: (t) => t === tileOf(1, 2),
  terrainType: (t) => (t === tileOf(1, 1) ? 2 : 0),
  forEachNeighbor: (t, visit) =>
    [t - 5, t + 5, t % 5 > 0 ? t - 1 : -1, t % 5 < 4 ? t + 1 : -1]
      .filter((n) => n >= 0 && n < 15)
      .forEach((n) => visit(n)),
});
const land = await request({ kind: "landState" });
assert.deepEqual(land, {
  kind: "landState",
  id: nextId,
  ready: true,
  tick: 100,
  alive: true,
  spawnPhase: false,
  gameOver: false,
  catchingUp: false,
  tiles: 3,
  freeTiles: 9,
  attackIds: ["wild"],
});
landTiles = 2;
assert.equal((await request({ kind: "landState" })).freeTiles, 0);
landTiles = 14;
const front = await request({ kind: "landFront", pocketLimit: 6 });
assert.deepEqual(front, {
  kind: "landFront",
  id: nextId,
  ready: true,
  tiles: 3,
  pocketTiles: 6,
  clean: [1, 0, 1],
  fallout: [1, 0, 0],
  falloutRatio: 0.5,
  troops: 5000,
  attacking: 300,
  maxTroops: 100_120,
  maxTroopsPerTile: 40,
});
const wide = await request({ kind: "landFront", pocketLimit: 5 });
assert.equal(wide.pocketTiles, null);
assert.equal(wide.tiles, 3);

emitted.length = 0;
const attack = (reserve, limit = 9000) =>
  request({ kind: "landAttack", reserve, limit, minimum: 16 });
assert.deepEqual(await attack(1000.5), {
  kind: "landAttack",
  id: nextId,
  ready: true,
  sent: true,
  troops: 3999,
  tick: 100,
  attackIds: ["wild"],
});
assert.equal(emitted[0] instanceof SendAttackIntentEvent, true);
assert.deepEqual({ ...emitted[0] }, { targetID: null, troops: 3999 });
assert.equal((await attack(4984)).sent, true);
assert.equal((await attack(1000, 800)).troops, 500);
assert.equal((await attack(1000, 310)).sent, false);
emitted.length = 0;
assert.equal((await attack(4985)).sent, false);
assert.equal((await attack(9000)).sent, false);
playerAlive = false;
assert.equal((await attack(0)).sent, false);
playerAlive = true;
for (const phase of ["inSpawnPhase", "gameOver"]) {
  const normal = game[phase];
  game[phase] = () => true;
  assert.equal((await attack(0)).sent, false);
  game[phase] = normal;
}
assert.equal(emitted.length, 0);
assert.equal((await request({ kind: "landRecall" })).ready, false);
transportHandlers.push({
  eventType: CancelAttackIntentEvent,
  callback: function onCancelAttackIntentEvent() {},
});
lobbyBus.subscriptions = new Set(transportHandlers);
assert.equal((await request({ kind: "landRecall" })).ready, true);
assert.deepEqual(emitted, [new CancelAttackIntentEvent("wild")]);
emitted.length = 0;
transportHandlers.splice(2, 1);
lobbyBus.subscriptions = new Set(transportHandlers);
pageBus.listeners.delete(SendAttackIntentEvent);
assert.equal((await attack(0)).ready, false);
activePlayer = null;
for (const kind of ["landState", "landFront", "landAttack", "landRecall"]) {
  assert.equal((await request({ kind })).ready, false);
}

// A second bridge on the page takes over: nothing is sent twice.
activePlayer = player;
transportHandlers.push({ eventType: SendAttackIntentEvent, callback: function onSendAttackIntent() {} });
lobbyBus.subscriptions = new Set(transportHandlers);
await import("../src/world/gameBridge.js?again");
emitted.length = 0;
assert.equal((await attack(1000)).sent, true);
assert.equal(emitted.length, 1);

// The live site can run an older build whose bus lists bare functions.
lobbyBus.subscriptions = new Set();
pageBus.listeners = new Map(
  transportHandlers.map(({ eventType, callback }) => [eventType, [callback]]),
);
emitted.length = 0;
assert.equal((await attack(1000)).sent, true);
assert.equal(emitted.length, 1);

console.log("gameBridge ok");
