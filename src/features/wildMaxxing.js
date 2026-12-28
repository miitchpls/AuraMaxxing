import {
  averageTileCost,
  formatCompact,
  formatTroops,
  increasePerCapacity,
  increasePerTroop,
  landFront,
  landState,
  usefulLandTroops,
} from "../api/game.js";
import { inMatch, onMatchChange } from "../api/dom.js";
import { attackFreeLand, recallFreeLandAttack } from "../api/intents.js";
import { wait } from "../api/timing.js";
import { addSection } from "../ui/panel.js";

const POLL_INTERVAL_MS = 500;
// Bounds scans and sends when singleplayer runs faster than real time.
const DECISION_PAUSE_MS = 1000;
const DECISION_TICKS = 20;
const MAX_DECISION_TICKS = 160;
const POLL_TICKS = 5;
const CONFIRM_POLLS = 8;
const HAZARD_TICKS = 30;
const MAX_SAMPLE_GAP_TICKS = 300;
const RESERVE_ITERATIONS = 25;

// Troops worth keeping home. One more there raises the income directly; spent on
// land it raises it through the troop cap, and takes the tiles before a rival
// does. The reserve is where the two are worth the same.
export const troopReserve = ({ maxTroops, maxTroopsPerTile, tileCost, hazard }) => {
  const capacityPerTroop = maxTroopsPerTile / tileCost;
  let low = 1;
  let high = maxTroops / 2;
  for (let i = 0; i < RESERVE_ITERATIONS; i++) {
    const troops = (low + high) / 2;
    const home = increasePerTroop(troops, maxTroops);
    const land =
      increasePerCapacity(troops, maxTroops) * capacityPerTroop + hazard;
    if (home > land) low = troops;
    else high = troops;
  }
  return low;
};

export const addSample = (samples, { tick, freeTiles, tiles }) => {
  const last = samples.at(-1);
  if (
    last &&
    (tick < last.tick || tick - last.tick > MAX_SAMPLE_GAP_TICKS)
  ) {
    samples.length = 0;
  }
  samples.push({ tick, freeTiles, tiles });
  while (samples.length > 2 && tick - samples[1].tick >= HAZARD_TICKS) {
    samples.shift();
  }
};

// The share of all free land that rivals take per tick. Our own losses are not
// free land they took, so a shrinking territory counts as no gain.
export const rivalHazard = (samples) => {
  const first = samples[0];
  const last = samples.at(-1);
  if (first === last) return 0;
  const gained = Math.max(0, last.tiles - first.tiles);
  const lost = Math.max(0, first.freeTiles - last.freeTiles - gained);
  return lost / (last.tick - first.tick) / Math.max(1, last.freeTiles);
};

export const createRun = () => ({
  tick: null,
  samples: [],
  nextDecision: 0,
  decisionTicks: DECISION_TICKS,
  order: null,
  freeTiles: null,
  reserveShare: null,
  lastSent: null,
});

const holdReason = (run, state) => {
  if (!state.ready) return "Waiting for the game";
  // The game of the previous match can linger on the page with its clock
  // stopped, so nothing is sent before a tick has been seen to pass.
  const stalled = run.tick === null || state.tick === run.tick;
  run.tick = state.tick;
  if (state.spawnPhase) return "Waiting for the spawn phase to end";
  if (state.gameOver) return "Game over";
  if (!state.alive) return "You have no land";
  // Orders sent now land behind the turns still to replay, so the troops on
  // screen would be spent twice.
  if (state.catchingUp) return "Catching up with the game";
  if (stalled) return "Waiting for the next turn";
  return null;
};

// Until an order shows up its troops still look available, and ordering again
// would spend them twice. After a lag spike many ticks arrive at once, so a lost
// order is given up on after polls that saw the clock move, not after ticks.
const orderPending = (run, state) => {
  if (run.order === null) return false;
  run.order.polls++;
  const landed = state.attackIds.some((id) => !run.order.known.includes(id));
  if (landed || run.order.polls >= CONFIRM_POLLS) run.order = null;
  return run.order !== null;
};

const chooseReserve = (run, front, tileCost) => {
  // Under infinite troops land adds no capacity and the formula would never
  // expand: half is plenty for full speed and leaves the rest for defence.
  if (front.maxTroopsPerTile === 0) return front.troops / 2;
  return troopReserve({
    maxTroops: front.maxTroops,
    maxTroopsPerTile: front.maxTroopsPerTile,
    tileCost,
    hazard: rivalHazard(run.samples),
  });
};

export const step = async (run, { signal, onWait } = {}) => {
  const state = await landState();
  signal?.throwIfAborted();
  const hold = holdReason(run, state);
  if (hold !== null) return { text: hold };

  addSample(run.samples, state);
  run.freeTiles = state.freeTiles;
  const pending = orderPending(run, state);
  if (state.tick < run.nextDecision) return {};
  if (pending) return { text: "Waiting for the last order to land" };

  const front = await landFront();
  signal?.throwIfAborted();
  if (!front.ready) return { text: "Waiting for the game" };
  if (front.tiles === 0) {
    run.decisionTicks = Math.min(run.decisionTicks * 2, MAX_DECISION_TICKS);
    run.nextDecision = state.tick + run.decisionTicks;
    return { text: "No free land touches you", decided: true };
  }
  run.decisionTicks = DECISION_TICKS;
  run.nextDecision = state.tick + DECISION_TICKS;

  const tileCost = averageTileCost(front);
  const reserve = chooseReserve(run, front, tileCost);
  run.reserveShare = reserve / front.maxTroops;
  if (front.troops - reserve < tileCost) {
    return { text: "Saving troops", decided: true };
  }
  const expanding = { text: "Expanding into free land", decided: true };
  const limit = usefulLandTroops(front, tileCost, DECISION_TICKS + POLL_TICKS);
  if (limit - front.attacking < tileCost) return expanding;

  const result = await attackFreeLand(
    "wildMaxxing",
    { reserve, limit, minimum: tileCost },
    { signal, onWait },
  );
  if (!result.ready) return { text: "Attacks unavailable", stop: true };
  run.nextDecision = result.tick + DECISION_TICKS;
  if (result.sent) {
    run.lastSent = result.troops;
    run.order = { known: result.attackIds, polls: 0 };
  }
  return expanding;
};

// Troops already out would go on taking land by themselves. An order still on its
// way is waited for, or it would land after the recall.
export const recall = async (run, signal) => {
  while (run.lastSent !== null) {
    const state = await landState();
    signal.throwIfAborted();
    if (!state.ready || state.gameOver) return;
    if (state.tick !== run.tick) {
      run.tick = state.tick;
      const pending = orderPending(run, state);
      if (state.attackIds.length > 0) {
        const result = await recallFreeLandAttack("wildMaxxing", { signal });
        if (!result.ready) return;
      } else if (!pending) return;
    }
    await wait(POLL_INTERVAL_MS, signal);
  }
};

const ROW_CLASS =
  "flex items-center justify-between gap-2 text-xs text-white/55";

const buildBody = () => {
  const body = document.createElement("div");
  body.className = "flex flex-col gap-2 text-sm";
  body.innerHTML = `
    <label class="flex items-center gap-2">
      <input type="checkbox" class="accent-malibu-blue" data-toggle />
      <span>Expand into free land</span>
    </label>
    <div class="${ROW_CLASS}">
      <span title="Troops kept home, as a share of your maximum">Reserve</span>
      <span data-reserve></span>
    </div>
    <div class="${ROW_CLASS}"><span>Last sent</span><span data-sent></span></div>
    <div class="${ROW_CLASS}">
      <span title="Unowned tiles on the whole map">Free land left</span>
      <span data-free></span>
    </div>
    <p class="text-xs" role="status" aria-live="polite" data-status></p>`;
  return body;
};

let removeSection = null;
let stopMatchChange = null;
let activeRun = null;
let activeRecall = null;

const enable = () => {
  const body = buildBody();
  const toggle = body.querySelector("[data-toggle]");
  const status = body.querySelector("[data-status]");

  let run = createRun();

  const show = (run, text) => {
    const set = (name, value, format) => {
      body.querySelector(`[data-${name}]`).textContent =
        value === null ? "–" : format(value);
    };
    set("reserve", run.reserveShare, (share) => `${Math.round(share * 100)}%`);
    set("sent", run.lastSent, formatTroops);
    set("free", run.freeTiles, (tiles) => `${formatCompact(tiles)} tiles`);
    if (text !== undefined && text !== status.textContent) {
      status.textContent = text;
    }
  };

  const stop = (text) => {
    activeRun?.abort();
    activeRun = null;
    toggle.checked = false;
    show(createRun(), text);
  };

  const turnOff = async () => {
    const controller = new AbortController();
    activeRecall = controller;
    stop("Calling the troops back");
    try {
      await recall(run, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error("[AuraMaxxing] wildMaxxing recall failed", error);
    }
    if (activeRecall === controller) show(createRun(), "Off");
  };

  const start = async () => {
    const controller = new AbortController();
    const { signal } = controller;
    activeRun = controller;
    activeRecall?.abort();
    run = createRun();
    const onWait = () => show(run, "Pacing to the server limit");
    show(run, "Waiting for the game");
    try {
      while (!signal.aborted) {
        const result = inMatch()
          ? await step(run, { signal, onWait })
          : { text: "Waiting for the next match" };
        if (signal.aborted) return;
        if (result.stop) {
          stop(result.text);
          return;
        }
        show(run, result.text);
        await wait(
          result.decided ? DECISION_PAUSE_MS : POLL_INTERVAL_MS,
          signal,
        );
      }
    } catch (error) {
      if (signal.aborted) return;
      console.error("[AuraMaxxing] wildMaxxing run failed", error);
      stop("Stopped by an error");
    }
  };

  toggle.addEventListener("change", () => {
    if (toggle.checked) void start();
    else void turnOff();
  });
  stopMatchChange = onMatchChange(() => {
    if (activeRecall !== null && !activeRecall.signal.aborted) {
      activeRecall.abort();
      if (activeRun === null) show(createRun(), "Off");
    }
    if (activeRun === null) return;
    activeRun.abort();
    void start();
  });
  show(createRun(), "Off");
  removeSection = addSection({
    id: "wildmaxxing",
    title: "WildMaxxing",
    body,
  });
};

export default {
  id: "wildMaxxing",
  name: "WildMaxxing",
  requires: ["dom", "game", "intents"],
  enable,

  disable() {
    activeRun?.abort();
    activeRun = null;
    activeRecall?.abort();
    activeRecall = null;
    stopMatchChange?.();
    stopMatchChange = null;
    removeSection?.();
    removeSection = null;
  },
};
