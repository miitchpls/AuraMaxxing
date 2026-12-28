// The server silently drops excess intents. Features share its full budget;
// manual actions bypass this queue and can still push the total over the limit.
import {
  planFlashBuild,
  sendAllianceAction,
  sendBoat,
  sendFlashBuild,
  sendLandAttack,
  sendLandRecall,
  sendUpgrade,
} from "./game.js";

const BUDGET_PER_SECOND = 10;
const BUDGET_PER_MINUTE = 150;
const SECOND_MS = 1000;
const MINUTE_MS = 60000;

// Ordered by urgency, most urgent first. Listing every feature is not required:
// anything absent goes after the listed ones, in arrival order. Keep it short —
// a listed feature that queues without pause starves everything below it.
const PRIORITY = ["flashMaxxing", "wildMaxxing", "buildMaxxing"];

export const available = () => true;

// `times` must be the send timestamps of the last minute, oldest first.
export const nextSlotDelay = (times, now) => {
  const recent = times.filter((time) => now - time < SECOND_MS);
  if (recent.length >= BUDGET_PER_SECOND) {
    return SECOND_MS - (now - recent[0]);
  }
  if (times.length >= BUDGET_PER_MINUTE) {
    return MINUTE_MS - (now - times[0]);
  }
  return 0;
};

export const rankOf = (featureId, priority) => {
  const index = priority.indexOf(featureId);
  return index === -1 ? priority.length : index;
};

export const pickNext = (entries, priority) => {
  let best = -1;
  for (let i = 0; i < entries.length; i++) {
    if (best === -1) {
      best = i;
      continue;
    }
    const rank = rankOf(entries[i].featureId, priority);
    const bestRank = rankOf(entries[best].featureId, priority);
    if (rank < bestRank || (rank === bestRank && entries[i].seq < entries[best].seq)) {
      best = i;
    }
  }
  return best;
};

const sent = [];
const queue = [];
let nextSeq = 0;
let pumping = false;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const pump = async () => {
  if (pumping) return;
  pumping = true;
  try {
    while (queue.length > 0) {
      const index = pickNext(queue, PRIORITY);
      const entry = queue[index];

      // An abandoned entry costs nothing: dropping it must not spend a slot the
      // player or another feature could still use.
      if (entry.signal?.aborted) {
        queue.splice(index, 1);
        entry.reject(entry.signal.reason);
        continue;
      }

      const now = Date.now();
      while (sent.length > 0 && now - sent[0] >= MINUTE_MS) sent.shift();
      const delay = nextSlotDelay(sent, now);
      if (delay > 0) {
        entry.onWait?.();
        entry.onWait = undefined;
        await wait(Math.min(delay, 500));
        continue;
      }

      queue.splice(index, 1);
      sent.push(now);
      try {
        entry.resolve(entry.run());
      } catch (error) {
        entry.reject(error);
      }
    }
  } finally {
    pumping = false;
  }
};

export const enqueue = (featureId, run, { signal, onWait } = {}) =>
  new Promise((resolve, reject) => {
    queue.push({ featureId, run, signal, onWait, seq: nextSeq++, resolve, reject });
    pump();
  });

const sendEnter = () =>
  window.dispatchEvent(
    new KeyboardEvent("keydown", { code: "Enter", bubbles: true }),
  );

export const confirmBuild = (featureId, options) =>
  enqueue(featureId, sendEnter, options);

export const upgradeStructure = (featureId, unitId, action, amount, options) =>
  enqueue(featureId, () => sendUpgrade(unitId, action, amount), options);

// The tile is pinned at the press: by the time a queued entry runs, the map may
// have panned under the same screen point. A press that would do nothing never
// takes a slot.
export const flashBuild = async (x, y, action, options) => {
  const plan = await planFlashBuild(x, y, action);
  if (!plan.possible) return plan;
  return enqueue(
    "flashMaxxing",
    () => sendFlashBuild(plan.worldX, plan.worldY, action),
    options,
  );
};

export const requestAlliance = (recipient, options) =>
  enqueue(
    "hippieMaxxing",
    () => sendAllianceAction("request", recipient, options),
    options,
  );

export const extendAlliance = (recipient, options) =>
  enqueue(
    "hippieMaxxing",
    () => sendAllianceAction("extension", recipient, options),
    options,
  );

export const launchBoat = (featureId, x, y, percent, options) =>
  enqueue(featureId, () => sendBoat(x, y, percent), options);

export const attackFreeLand = (featureId, order, options) =>
  enqueue(featureId, () => sendLandAttack(order), options);

export const recallFreeLandAttack = (featureId, options) =>
  enqueue(featureId, sendLandRecall, options);
