import {
  MAX_BOATS,
  boatRoute,
  boatState,
  boatStateAt,
} from "../api/game.js";
import { onMatchChange } from "../api/dom.js";
import { pickMapPoint } from "../api/input.js";
import { launchBoat } from "../api/intents.js";
import { wait } from "../api/timing.js";
import { addSection, BUTTON_CLASS } from "../ui/panel.js";

const TROOP_PERCENT = 1;
const SPACING_MARGIN_TILES = 1;
const POLL_INTERVAL_MS = 500;
// A hop from a beachhead can be over before a slower poll would see the boat.
const CONFIRM_POLL_MS = 100;
// Long enough for a client that runs several seconds behind the server.
const CONFIRM_TICKS = 100;
// How late an order may turn into a boat without spoiling the plan.
const LAUNCH_DELAY_TICKS = 20;
// Next to a beachhead a crossing takes a few ticks: without a floor it would
// spend the shared intent budget and a boat's troops every second.
const MIN_GAP_TICKS = 50;
const SAME_COURSE_TILES = 30;
const U_TURN_DETOUR = 1.25;

const OBSTACLES = {
  friendly: "Target belongs to an ally",
  immune: "Target is still under spawn immunity",
};

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const steps = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export const boatSpacing = (blastRadius) =>
  2 * blastRadius + SPACING_MARGIN_TILES;

// A boat sails one tile per tick and only along the axes, so a slanted course
// takes |dx| + |dy| ticks to cover its straight-line length.
export const straightCourse = (from, to) => {
  const ticks = steps(from, to);
  return Array.from({ length: ticks + 1 }, (_, i) => ({
    x: from.x + Math.round(((to.x - from.x) * i) / (ticks || 1)),
    y: from.y + Math.round(((to.y - from.y) * i) / (ticks || 1)),
  }));
};

const nearest = (route, point) => {
  let best = { index: 0, gap: Infinity };
  route.forEach((tile, index) => {
    const gap = distance(tile, point);
    if (gap < best.gap) best = { index, gap };
  });
  return best;
};

// The game does not tell the route of a boat that has not sailed. Boats before
// it have shown the way, if it leaves from anywhere along theirs.
export const plotCourse = (launch, landing, routes) => {
  const known = routes
    .map((route) => ({ route, ...nearest(route, launch) }))
    .filter(({ gap }) => gap <= SAME_COURSE_TILES)
    .sort((a, b) => a.gap - b.gap)[0];
  if (!known) return straightCourse(launch, landing);
  return [
    ...known.route.slice(known.index),
    ...straightCourse(known.route.at(-1), landing),
  ];
};

// Ticks until a boat on `course` can leave and stay `spacing` away from every
// boat at sea until it lands, or they do. `at` is how far each is on its route.
export const launchDelay = (course, boats, spacing) => {
  const others = boats.map(({ route, at }) => ({
    route,
    at,
    // Legs of a U-turn lie side by side whatever the interval, so behind a boat
    // on such a route it only has to be long.
    uTurn:
      route.length > U_TURN_DETOUR * steps(route[0], route.at(-1)) &&
      nearest(route, course[0]).index <= at,
  }));
  // The real course may turn out longer than the plotted one.
  const duration = 2 * course.length + 100;
  // At least this many more ticks: boats move one tile per tick, and stop
  // mattering when they land.
  const missing = (delay) => {
    for (const { route, at, uTurn } of others) {
      const ignored = uTurn ? 2 * spacing - at - delay : Infinity;
      if (ignored <= 0) continue;
      for (let t = 0; t < duration && at + delay + t < route.length; t++) {
        const tile = course[Math.min(t, course.length - 1)];
        const gap = distance(tile, route[at + delay + t]);
        if (gap < spacing) {
          const landed = route.length - at - delay - t;
          return Math.min(Math.ceil(spacing - gap), landed, ignored);
        }
      }
    }
    return 0;
  };
  let delay = 0;
  for (let late = 0; late <= LAUNCH_DELAY_TICKS; late++) {
    const short = missing(delay + late);
    if (short === 0) continue;
    delay += late + short;
    late = -1;
  }
  return delay;
};

// Outlives a stop: a restart must not sail right behind the boats already out.
export const createRun = () => ({
  target: null,
  landing: null,
  // Our boats at sea, each with its route.
  fleet: new Map(),
  orders: [],
  order: null,
  retrying: false,
  next: null,
  gapEnds: 0,
});

// Orders can be dropped, refused or late, so only a boat on the water counts.
// Ours was born after the order, with the troops asked for or, after a nuke, less.
const adoptBoats = (run, state) => {
  for (const id of run.fleet.keys()) {
    if (!state.boats.some((boat) => boat.id === id)) run.fleet.delete(id);
  }
  for (const boat of state.boats) {
    if (run.fleet.has(boat.id)) continue;
    const order = run.orders.find(
      ({ tick, troops }) => boat.tick >= tick && boat.troops <= troops,
    );
    if (!order) continue;
    run.orders = run.orders.filter((other) => other !== order);
    run.fleet.set(boat.id, []);
    run.retrying = false;
    if (run.order === order) run.order = null;
  }
};

const locate = async (run, boat) => {
  const find = (route) => route.findIndex(({ x, y }) => x === boat.x && y === boat.y);
  let route = run.fleet.get(boat.id);
  let at = find(route);
  if (at === -1) {
    const plan = await boatRoute(boat.id);
    route = plan.ready ? plan.path : straightCourse(boat, run.landing);
    at = Math.max(0, find(route));
    run.fleet.set(boat.id, route);
  }
  return { route, at };
};

const countdown = (run, state) =>
  `Next boat in ${Math.ceil(((run.next.tick - state.tick) * state.msPerTick) / 1000)} s`;

const holdReason = (run, state) => {
  if (state.catchingUp) {
    if (run.order !== null) run.order.expires = state.tick + CONFIRM_TICKS;
    return "Catching up with the server";
  }
  if (state.obstacle in OBSTACLES) return OBSTACLES[state.obstacle];
  if (run.order !== null) {
    if (state.tick < run.order.expires) {
      return run.retrying ? "No boat sailed, trying again" : "Boat ordered";
    }
    run.order = null;
    run.retrying = true;
  }
  if (state.boats.length >= MAX_BOATS) return "Waiting for a boat to land";
  if (run.next?.fleet === run.fleet.size && state.tick < run.next.tick) {
    return countdown(run, state);
  }
  if (state.troops * TROOP_PERCENT < 100) return "Not enough troops";
  return null;
};

export const step = async (run, signal) => {
  let state = await boatState(run.target);
  if (!state.ready) return { text: "Waiting for the game" };
  if (state.gameOver) return { text: "Game over", stop: true };
  if (state.spawnPhase) return { text: "Waiting for the spawn phase to end" };
  if (!state.alive) return { text: "You are dead", stop: true };

  adoptBoats(run, state);
  const report = (text) => ({ text, boats: state.boats.length });
  const hold = holdReason(run, state);
  if (hold !== null) return report(hold);

  state = await boatState(run.target, { findLaunch: true });
  if (!state.ready) return { text: "Waiting for the game" };
  if (state.landing === null) return report("Nothing to land on near the target");
  if (state.launch === null) return report("No way there by boat");

  run.landing = state.landing;
  adoptBoats(run, state);
  const atSea = [];
  for (const boat of state.boats) {
    if (run.fleet.has(boat.id)) atSea.push(await locate(run, boat));
  }
  const spaced =
    atSea.length === 0
      ? 0
      : launchDelay(
          plotCourse(state.launch, state.landing, [...run.fleet.values()]),
          atSea,
          boatSpacing(state.blastRadius),
        );
  const delay = Math.max(spaced, run.gapEnds - state.tick);
  if (delay > 0) {
    run.next = { tick: state.tick + delay, fleet: run.fleet.size };
    return report(countdown(run, state));
  }

  signal?.throwIfAborted();
  const { x, y } = state.landing;
  const result = await launchBoat("normandyMaxxing", x, y, TROOP_PERCENT, {
    signal,
  });
  if (!result.ready) return { text: "Boats unavailable", stop: true };
  if (!result.sent) return report("Boat not ordered, checking again");
  run.order = {
    tick: result.tick,
    troops: result.troops,
    expires: result.tick + CONFIRM_TICKS,
  };
  run.orders.push(run.order);
  run.gapEnds = result.tick + MIN_GAP_TICKS;
  return report("Boat ordered");
};

const buildBody = () => {
  const body = document.createElement("div");
  body.className = "flex flex-col gap-2 text-sm";
  body.innerHTML = `
    <button type="button" class="${BUTTON_CLASS}" data-pick>Select target</button>
    <button type="button" class="${BUTTON_CLASS}" data-run disabled>Start</button>
    <div class="flex items-center justify-between gap-2 text-xs text-white/55">
      <span data-target>No target</span>
      <span data-boats></span>
    </div>
    <p class="text-xs" role="status" aria-live="polite" data-status>Idle</p>`;
  return body;
};

let removeSection = null;
let stopMatchChange = null;
let picking = null;
let activeRun = null;
let run = createRun();

const enable = () => {
  const body = buildBody();
  const pick = body.querySelector("[data-pick]");
  const toggle = body.querySelector("[data-run]");
  const status = body.querySelector("[data-status]");
  const targetLabel = body.querySelector("[data-target]");
  const boatsLabel = body.querySelector("[data-boats]");

  const showTarget = () => {
    targetLabel.textContent = run.target
      ? `Target ${run.target.x}, ${run.target.y}`
      : "No target";
    toggle.disabled = run.target === null;
  };

  const select = async () => {
    const controller = new AbortController();
    const { signal } = controller;
    picking = controller;
    pick.textContent = "Cancel selection";
    toggle.disabled = true;
    status.textContent = "Click the map. Escape cancels.";
    let message = "Idle";
    try {
      const point = await pickMapPoint({
        signal,
        exclude: body.closest("#auramaxxing-panel"),
      });
      if (point === null) return;
      const state = await boatStateAt(point.x, point.y);
      if (signal.aborted) return;
      if (!state.ready) message = "No game running";
      else if (!state.valid) message = "Select a point inside the map";
      else {
        run.target = state.target;
        run.next = null;
        message = OBSTACLES[state.obstacle] ?? "Ready";
      }
    } finally {
      picking = null;
      pick.textContent = "Select target";
      status.textContent = message;
      showTarget();
    }
  };

  const stop = (text) => {
    activeRun?.abort();
    activeRun = null;
    toggle.textContent = "Start";
    pick.disabled = false;
    boatsLabel.textContent = "";
    status.textContent = text;
  };

  const start = async () => {
    const controller = new AbortController();
    const { signal } = controller;
    activeRun = controller;
    toggle.textContent = "Stop";
    pick.disabled = true;
    try {
      while (!signal.aborted) {
        const result = await step(run, signal);
        if (signal.aborted) return;
        if (result.stop) {
          stop(result.text);
          return;
        }
        status.textContent = result.text;
        boatsLabel.textContent =
          result.boats === undefined ? "" : `Boats ${result.boats}/${MAX_BOATS}`;
        await wait(run.order ? CONFIRM_POLL_MS : POLL_INTERVAL_MS, signal);
      }
    } catch (error) {
      if (signal.aborted) return;
      console.error("[AuraMaxxing] normandyMaxxing run failed", error);
      stop("Stopped by an error");
    }
  };

  pick.addEventListener("click", () => {
    if (picking !== null) picking.abort();
    else void select();
  });
  toggle.addEventListener("click", () => {
    if (activeRun !== null) stop("Idle");
    else void start();
  });
  stopMatchChange = onMatchChange(() => {
    picking?.abort();
    run = createRun();
    stop("Idle");
    showTarget();
  });
  removeSection = addSection({
    id: "normandymaxxing",
    title: "NormandyMaxxing",
    body,
  });
};

export default {
  id: "normandyMaxxing",
  name: "NormandyMaxxing",
  requires: ["dom", "game", "input", "intents"],
  enable,

  disable() {
    picking?.abort();
    activeRun?.abort();
    activeRun = null;
    run = createRun();
    stopMatchChange?.();
    stopMatchChange = null;
    removeSection?.();
    removeSection = null;
  },
};
