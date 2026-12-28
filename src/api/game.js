// Tier 2. The game's state lives on page objects a content script cannot see,
// so this talks to src/world/gameBridge.js running in the page world. It is the
// only part of the extension that depends on the game's internals, and the only
// one expected to break when the game changes.
import { BUILDABLES } from "./buildables.js";

const REQUEST = "auramaxxing:game-request";
const RESPONSE = "auramaxxing:game-response";
const TIMEOUT_MS = 2000;

// The testing flow in AGENTS.md runs two clients at once — the installed
// extension and a copy loaded from the dev server — and the bridge echoes ids
// back verbatim, so a bare counter would let one client consume the other's
// reply. The prefix makes each client's ids its own.
const CLIENT = Math.random().toString(36).slice(2, 10);
let lastId = 0;
let lastAllianceToken = 0;

export const available = () =>
  document.documentElement.dataset.auramaxxingBridge === "1";

const ask = (payload) =>
  new Promise((resolve) => {
    const id = `${CLIENT}-${++lastId}`;
    const kind = payload.kind ?? "inspect";
    const onResponse = (event) => {
      const data = JSON.parse(event.detail);
      if (data.id !== id || data.kind !== kind) return;
      done(data);
    };
    const timer = setTimeout(() => done({ ready: false }), TIMEOUT_MS);
    const done = (data) => {
      clearTimeout(timer);
      window.removeEventListener(RESPONSE, onResponse);
      resolve(data);
    };
    window.addEventListener(RESPONSE, onResponse);
    window.dispatchEvent(
      new CustomEvent(REQUEST, { detail: JSON.stringify({ id, ...payload }) }),
    );
  });

export const inspect = (x, y, action, count = 1) =>
  ask({
    kind: "inspect",
    screenX: x,
    screenY: y,
    unitType: BUILDABLES[action].unitType,
    usesMissile: BUILDABLES[action].usesMissile === true,
    count,
  });

export const inspectWorld = (x, y, action, count = 1) =>
  ask({
    kind: "inspect",
    worldX: x,
    worldY: y,
    unitType: BUILDABLES[action].unitType,
    usesMissile: BUILDABLES[action].usesMissile === true,
    count,
  });

export const projectWorld = (x, y) =>
  ask({ kind: "project", worldX: x, worldY: y });

const DOUBLING = new Map([
  ["City", 1000000n],
  ["Factory", 1000000n],
  ["Port", 1000000n],
]);
const STEPPING = new Map([
  ["Defense Post", { step: 50000n, cap: 250000n }],
  ["SAM Launcher", { step: 1500000n, cap: 3000000n }],
  ["Warship", { step: 250000n, cap: 1000000n }],
  ["MIRV", { step: 15000000n }],
]);
const STARTING_COST = new Map([
  ["City", 125000n],
  ["Factory", 125000n],
  ["Port", 125000n],
  ["Defense Post", 50000n],
  ["Missile Silo", 1000000n],
  ["SAM Launcher", 1500000n],
  ["Warship", 250000n],
  ["Atom Bomb", 750000n],
  ["Hydrogen Bomb", 5000000n],
  ["MIRV", 25000000n],
]);

export const projectCost = (unitType, base, count) => {
  // The infinite gold modifier zeroes every price rather than granting gold, and
  // the escalating types would otherwise climb from zero by their step.
  if (base === 0n) return 0n;
  let price = base;
  let total = 0n;
  for (let i = 0; i < count; i++) {
    total += price;
    const doublingCap = DOUBLING.get(unitType);
    const stepping = STEPPING.get(unitType);
    if (doublingCap !== undefined) {
      const next = price * 2n;
      price = next > doublingCap ? doublingCap : next;
    } else if (stepping !== undefined) {
      const next = price + stepping.step;
      price =
        stepping.cap !== undefined && next > stepping.cap ? stepping.cap : next;
    }
  }
  return total;
};

// Keeps the pre-game panel useful while no player exists for a live quote.
// Once a match is running, quote() replaces this baseline with current prices.
export const projectStartingCost = (action, count) => {
  const unitType = BUILDABLES[action].unitType;
  return projectCost(unitType, STARTING_COST.get(unitType), count);
};

export const quote = async (action, count) => {
  const unitType = BUILDABLES[action].unitType;
  const reply = await ask({ kind: "quote", unitType, count });
  if (!reply.ready) return reply;
  return {
    ...reply,
    total: reply.exact
      ? reply.total
      : String(projectCost(unitType, BigInt(reply.base), count)),
  };
};

export const sendUpgrade = (unitId, action, amount) =>
  ask({
    kind: "upgrade",
    unitId,
    unitType: BUILDABLES[action].unitType,
    amount,
  });

export const planFlashBuild = (x, y, action) =>
  ask({
    kind: "flashBuild",
    screenX: x,
    screenY: y,
    unitType: BUILDABLES[action].unitType,
    dryRun: true,
  });

export const sendFlashBuild = (worldX, worldY, action) =>
  ask({
    kind: "flashBuild",
    worldX,
    worldY,
    unitType: BUILDABLES[action].unitType,
  });

const TROOP_EXPONENT = 0.73;
const TROOP_CURVE_ITERATIONS = 80;

const compactNumber = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumSignificantDigits: 3,
});

export const formatCompact = (value) => compactNumber.format(value);

export const toDisplayedTroops = (troops) => troops / 10;

export const formatTroops = (troops) =>
  formatCompact(toDisplayedTroops(troops));

const uncappedTroopIncrease = (troops) =>
  10 + Math.pow(troops, TROOP_EXPONENT) / 4;

export const troopIncreaseRateAt = (troops, maxTroops) => {
  const increase = uncappedTroopIncrease(troops) * (1 - troops / maxTroops);
  return Math.min(troops + increase, maxTroops) - troops;
};

// How much the increase per tick changes with one more troop at home, and with
// one more troop of capacity.
export const increasePerTroop = (troops, maxTroops) =>
  (TROOP_EXPONENT / 4) *
    Math.pow(troops, TROOP_EXPONENT - 1) *
    (1 - troops / maxTroops) -
  uncappedTroopIncrease(troops) / maxTroops;

export const increasePerCapacity = (troops, maxTroops) =>
  (uncappedTroopIncrease(troops) * troops) / maxTroops ** 2;

export const peakTroopTarget = (maxTroops) => {
  if (!Number.isFinite(maxTroops) || maxTroops <= 0) return null;

  let belowPeak = 0;
  let abovePeak = maxTroops;
  for (let i = 0; i < TROOP_CURVE_ITERATIONS; i++) {
    const troops = (belowPeak + abovePeak) / 2;
    if (increasePerTroop(troops, maxTroops) > 0) belowPeak = troops;
    else abovePeak = troops;
  }
  return (belowPeak + abovePeak) / 2;
};

export const troopState = () => ask({ kind: "troops" });

export const allianceActions = () => ask({ kind: "allianceState" });

export const sendAllianceAction = (action, recipient, { signal } = {}) => {
  if (signal?.aborted) return Promise.reject(signal.reason);
  const token = `${CLIENT}-alliance-${++lastAllianceToken}`;
  const onAbort = () => {
    void ask({ kind: "allianceCancel", token });
  };
  signal?.addEventListener("abort", onAbort, { once: true });
  return ask({ kind: "allianceAction", action, recipient, token }).finally(() =>
    signal?.removeEventListener("abort", onAbort),
  );
};

export const breachAt = (x, y, { onlyTarget = false } = {}) =>
  ask({ kind: "breachState", screenX: x, screenY: y, onlyTarget });
export const breachWorld = (x, y, { onlyTarget = false } = {}) =>
  ask({ kind: "breachState", worldX: x, worldY: y, onlyTarget });

// The engine's boatMaxNumber(), which the client never sees.
export const MAX_BOATS = 3;

export const boatStateAt = (x, y) =>
  ask({ kind: "boatState", screenX: x, screenY: y });
export const boatState = ({ x, y, owner }, { findLaunch = false } = {}) =>
  ask({ kind: "boatState", worldX: x, worldY: y, owner, findLaunch });
export const boatRoute = (unitId) => ask({ kind: "boatRoute", unitId });
export const sendBoat = (x, y, percent) =>
  ask({ kind: "boatSend", worldX: x, worldY: y, percent });

// Troops lost per tile of free land, from the engine's attackLogic(), which the
// client never sees. Indexed by TerrainType: plains, highland, mountain.
const FREE_LAND_COST = [16, 20, 24];
const falloutCostFactor = (falloutRatio) => 5 - falloutRatio * 2;

export const averageTileCost = ({ clean, fallout, falloutRatio }) => {
  const factor = falloutCostFactor(falloutRatio);
  let tiles = 0;
  let cost = 0;
  FREE_LAND_COST.forEach((price, terrain) => {
    tiles += clean[terrain] + fallout[terrain];
    cost += price * (clean[terrain] + factor * fallout[terrain]);
  });
  return cost / tiles;
};

export const landState = () => ask({ kind: "landState" });
// Past the troops that pay for this many tiles an attack on free land gets no
// faster, and then takes this share of its front per tick.
const FULL_SPEED_TILES = 412;
const FRONT_SHARE_PER_TICK = 0.4;

// What an attack can put to use in the given ticks. Troops beyond it would only
// sit in the attack instead of growing at home.
export const usefulLandTroops = ({ tiles, pocketTiles }, tileCost, ticks) =>
  Math.ceil(
    tileCost *
      (pocketTiles ?? FULL_SPEED_TILES + FRONT_SHARE_PER_TICK * tiles * ticks),
  );

export const landFront = () =>
  ask({ kind: "landFront", pocketLimit: FULL_SPEED_TILES });
// Tops the attacks on free land up to `limit` troops, never dipping into the
// reserve.
export const sendLandAttack = (order) => ask({ kind: "landAttack", ...order });
// Calls one attack on free land home, which costs no troops.
export const sendLandRecall = () => ask({ kind: "landRecall" });
