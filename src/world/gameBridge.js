const BUILD_MENU = "build-menu";
const REQUEST = "auramaxxing:game-request";
const RESPONSE = "auramaxxing:game-response";
const ALLIANCE_PLAYER_TYPES = new Set(["HUMAN", "NATION"]);

// Replies name the request they answer: a page can hold two clients (an installed
// extension plus a freshly loaded one) that share one bridge, and each keeps only
// the replies to what it asked.
const reply = (data) =>
  window.dispatchEvent(
    new CustomEvent(RESPONSE, { detail: JSON.stringify(data) }),
  );

const inspect = async ({
  id,
  screenX,
  screenY,
  worldX,
  worldY,
  unitType,
  usesMissile = false,
  count = 1,
}) => {
  const element = document.querySelector(BUILD_MENU);
  const game = element?.game;
  const transform = element?.transformHandler;
  const player = game?.myPlayer?.();
  if (!game || !transform || !player) {
    return reply({ kind: "inspect", id, ready: false });
  }

  const world =
    Number.isInteger(worldX) && Number.isInteger(worldY)
      ? { x: worldX, y: worldY }
      : transform.screenToWorldCoordinates(screenX, screenY);
  if (!world || !game.isValidCoord(world.x, world.y)) {
    return reply({ kind: "inspect", id, ready: true, valid: false });
  }

  const found = await player.buildables(game.ref(world.x, world.y), [unitType]);
  const unit = (Array.isArray(found) ? found : [found])[0];
  if (!unit) return reply({ kind: "inspect", id, ready: false });

  const batchCost = unit.upgradeCosts
    ? unit.upgradeCosts[count - 1]
    : unit.cost * BigInt(count);
  const units = player.units(unitType).map((owned) => ({
    id: owned.id(),
    level: owned.level(),
  }));
  reply({
    kind: "inspect",
    id,
    ready: true,
    valid: true,
    worldX: world.x,
    worldY: world.y,
    canBuild: unit.canBuild !== false,
    canUpgrade: unit.canUpgrade !== false,
    targetUnitId: unit.canUpgrade === false ? null : unit.canUpgrade,
    units,
    cost: String(unit.cost),
    batchCost: batchCost === undefined ? null : String(batchCost),
    upgradeCosts: unit.upgradeCosts ? unit.upgradeCosts.map(String) : null,
    gold: String(player.gold()),
    readyMissiles: usesMissile ? player.readyMissileCount() : null,
  });
};

const project = async ({ id, worldX, worldY }) => {
  const element = document.querySelector(BUILD_MENU);
  const game = element?.game;
  const transform = element?.transformHandler;
  if (!game || !transform) {
    return reply({ kind: "project", id, ready: false });
  }
  if (!game.isValidCoord(worldX, worldY)) {
    return reply({ kind: "project", id, ready: true, valid: false });
  }
  const screen = transform.worldToScreenCoordinates({
    x: worldX + 0.5,
    y: worldY + 0.5,
  });
  reply({
    kind: "project",
    id,
    ready: true,
    valid: true,
    screenX: screen.x,
    screenY: screen.y,
  });
};

// The next N prices. Every upgrade raises the unit count exactly like a new
// build does, so both follow the same rising curve. The game only hands over its
// running totals once the player owns one of a type; with none owned it gives
// just the next price, and the caller projects from there.
const quote = async ({ id, unitType, count }) => {
  const element = document.querySelector(BUILD_MENU);
  const player = element?.game?.myPlayer?.();
  if (!player) return reply({ kind: "quote", id, ready: false });

  const owned = player.units(unitType);
  const found = await player.buildables(owned[0]?.tile(), [unitType]);
  const unit = (Array.isArray(found) ? found : [found])[0];
  if (!unit) return reply({ kind: "quote", id, ready: false });

  const totals = unit.upgradeCosts;
  const exact = Array.isArray(totals) && count <= totals.length;
  reply({
    kind: "quote",
    id,
    ready: true,
    exact,
    total: exact ? String(totals[count - 1]) : null,
    base: String(unit.cost),
    gold: String(player.gold()),
  });
};

const troops = async ({ id }) => {
  const element = document.querySelector("build-menu");
  const game = element?.game;
  const player = game?.myPlayer?.();
  const config = game?.config?.();
  if (!player?.isAlive() || !config) {
    return reply({ kind: "troops", id, ready: false });
  }

  const current = player.troops();
  const max = config.maxTroops(player);
  const increasePerSecond = config.troopIncreaseRate(player) * 10;
  if (![current, max, increasePerSecond].every(Number.isFinite) || max <= 0) {
    return reply({ kind: "troops", id, ready: false });
  }

  reply({
    kind: "troops",
    id,
    ready: true,
    troops: current,
    maxTroops: max,
    increasePerSecond,
  });
};

// The build menu holds a scoped bus, which wraps each handler before passing it
// to its parent. Only the scope's own subscriptions keep the original. The live
// site can run an older build than the repo, whose bus lists bare functions.
function* busHandlers(eventBus) {
  for (let bus = eventBus; bus; bus = bus.parent) {
    for (const { eventType, callback } of bus.subscriptions ?? []) {
      yield [eventType, callback];
    }
    for (const [type, listeners] of bus.listeners ?? []) {
      for (const listener of listeners) {
        yield [type, listener.callback ?? listener];
      }
    }
  }
}

// The extension cannot import constructors from the game's bundle, but the bus
// keeps the exact runtime constructor identities registered by its transport.
const findEventType = (eventBus, constructorName, transportHandler) => {
  for (const [type, handler] of busHandlers(eventBus)) {
    if (
      type.name === constructorName ||
      Function.prototype.toString.call(handler).includes(transportHandler)
    ) {
      return type;
    }
  }
  return null;
};

const allianceContext = () => {
  const element = document.querySelector(BUILD_MENU);
  const game = element?.game;
  const eventBus = element?.eventBus;
  const player = game?.myPlayer?.();
  if (!game || !eventBus || !player) return null;

  const requestType = findEventType(
    eventBus,
    "SendAllianceRequestIntentEvent",
    "onSendAllianceRequest",
  );
  const extensionType = findEventType(
    eventBus,
    "SendAllianceExtensionIntentEvent",
    "onSendAllianceExtensionIntent",
  );
  if (!requestType || !extensionType) return null;
  return { game, eventBus, player, requestType, extensionType };
};

const playerTile = async (game, player) => {
  const location = player.nameLocation?.();
  if (
    location &&
    game.isValidCoord(location.x, location.y) &&
    game.owner(game.ref(location.x, location.y))?.id?.() === player.id()
  ) {
    return game.ref(location.x, location.y);
  }
  const borders = await player.borderTiles?.();
  return borders?.borderTiles?.values().next().value ?? null;
};

const interactionWith = async (game, player, other) => {
  const tile = await playerTile(game, other);
  if (tile === null) return null;
  const actions = await player.actions(tile, null);
  return actions?.interaction ?? null;
};

const allianceState = async ({ id }) => {
  const context = allianceContext();
  if (!context || !context.player.isAlive()) {
    return reply({ kind: "allianceState", id, ready: false });
  }

  const { game, player } = context;
  const candidates = game.players().filter((other) => {
    const allied = player.isAlliedWith(other);
    return (
      other !== player &&
      ALLIANCE_PLAYER_TYPES.has(other.type?.()) &&
      other.isAlive() &&
      !other.isDisconnected() &&
      (!player.isFriendly(other) || allied) &&
      !player.isRequestingAllianceWith(other)
    );
  });

  const actions = await Promise.all(
    candidates.map(async (other) => {
      try {
        const interaction = await interactionWith(game, player, other);
        if (interaction?.canSendAllianceRequest) {
          return { type: "request", recipient: other.id() };
        }
        if (interaction?.allianceInfo?.canExtend) {
          return { type: "extension", recipient: other.id() };
        }
      } catch {
        return null;
      }
      return null;
    }),
  );

  reply({
    kind: "allianceState",
    id,
    ready: true,
    actions: actions.filter((action) => action !== null),
  });
};

const cancelledAllianceActions = new Set();

const allianceCancel = async ({ id, token }) => {
  if (typeof token === "string") cancelledAllianceActions.add(token);
  reply({ kind: "allianceCancel", id, ready: true });
};

const allianceAction = async ({ id, action, recipient, token }) => {
  const context = allianceContext();
  if (!context || !context.player.isAlive()) {
    return reply({ kind: "allianceAction", id, ready: false, sent: false });
  }

  const { game, eventBus, player, requestType, extensionType } = context;
  const other = game
    .players()
    .find((candidate) => candidate.id() === recipient);
  if (
    !other ||
    other === player ||
    !ALLIANCE_PLAYER_TYPES.has(other.type?.())
  ) {
    return reply({ kind: "allianceAction", id, ready: true, sent: false });
  }

  const interaction = await interactionWith(game, player, other);
  if (cancelledAllianceActions.delete(token)) {
    return reply({ kind: "allianceAction", id, ready: true, sent: false });
  }
  if (action === "request" && interaction?.canSendAllianceRequest) {
    eventBus.emit(new requestType(player, other));
    return reply({ kind: "allianceAction", id, ready: true, sent: true });
  }
  if (action === "extension" && interaction?.allianceInfo?.canExtend) {
    eventBus.emit(new extensionType(other));
    return reply({ kind: "allianceAction", id, ready: true, sent: true });
  }
  reply({ kind: "allianceAction", id, ready: true, sent: false });
};

const upgrade = async ({ id, unitId, unitType, amount }) => {
  const element = document.querySelector(BUILD_MENU);
  const eventBus = element?.eventBus;
  const player = element?.game?.myPlayer?.();
  const upgradeType = findEventType(
    eventBus,
    "SendUpgradeStructureIntentEvent",
    "onSendUpgradeStructureIntent",
  );
  if (!player || !upgradeType) {
    return reply({ kind: "upgrade", id, ready: false, sent: false });
  }
  eventBus.emit(new upgradeType(unitId, unitType, amount));
  reply({ kind: "upgrade", id, ready: true, sent: true });
};

const NUKES_WITH_DIRECTION = new Set(["Atom Bomb", "Hydrogen Bomb"]);

// Mirrors what the game does when its ghost structure is clicked: upgrade the
// nearby structure unless stacking prevention is held, otherwise build. A dry
// run only resolves the tile and whether anything would happen there, so the
// caller can pin the tile before queueing and skip a press that does nothing.
const flashBuild = async ({
  id,
  screenX,
  screenY,
  worldX,
  worldY,
  unitType,
  dryRun = false,
}) => {
  const element = document.querySelector(BUILD_MENU);
  const game = element?.game;
  const eventBus = element?.eventBus;
  const transform = element?.transformHandler;
  const player = game?.myPlayer?.();
  const buildType = findEventType(
    eventBus,
    "BuildUnitIntentEvent",
    "onBuildUnitIntent",
  );
  const upgradeType = findEventType(
    eventBus,
    "SendUpgradeStructureIntentEvent",
    "onSendUpgradeStructureIntent",
  );
  if (
    !player?.isAlive() ||
    game.inSpawnPhase() ||
    !transform ||
    !buildType ||
    !upgradeType
  ) {
    return reply({ kind: "flashBuild", id, ready: false, sent: false });
  }

  const world =
    Number.isInteger(worldX) && Number.isInteger(worldY)
      ? { x: worldX, y: worldY }
      : transform.screenToWorldCoordinates(screenX, screenY);
  if (!world || !game.isValidCoord(world.x, world.y)) {
    return reply({ kind: "flashBuild", id, ready: true, sent: false });
  }
  const tile = game.ref(world.x, world.y);
  const found = await player.buildables(tile, [unitType]);
  const unit = (Array.isArray(found) ? found : [found])[0];
  const uiState = element.uiState;
  const upgrades =
    unit !== undefined &&
    unit.canUpgrade !== false &&
    !uiState?.preventStacking;
  const builds = !upgrades && unit !== undefined && unit.canBuild !== false;
  const done = (sent) =>
    reply({
      kind: "flashBuild",
      id,
      ready: true,
      sent,
      possible: upgrades || builds,
      worldX: world.x,
      worldY: world.y,
    });

  if (dryRun || (!upgrades && !builds)) return done(false);
  if (upgrades) {
    eventBus.emit(new upgradeType(unit.canUpgrade, unitType, 1));
  } else {
    const rocketDirectionUp = NUKES_WITH_DIRECTION.has(unitType)
      ? (uiState?.rocketDirectionUp ?? true)
      : undefined;
    eventBus.emit(new buildType(unitType, tile, rocketDirectionUp));
  }
  done(true);
};

const breachState = async ({
  id,
  screenX,
  screenY,
  worldX,
  worldY,
  onlyTarget = false,
}) => {
  const element = document.querySelector(BUILD_MENU);
  const game = element?.game;
  const player = game?.myPlayer?.();
  const config = game?.config?.();
  const required = [
    "nukeSpeed",
    "SAMCooldown",
    "SiloCooldown",
    "samRange",
    "maxSamRange",
    "msPerTick",
    "structureMinDist",
  ];
  if (
    !player ||
    !config ||
    required.some((name) => typeof config[name] !== "function")
  ) {
    return reply({ kind: "breachState", id, ready: false });
  }
  const target =
    Number.isInteger(worldX) && Number.isInteger(worldY)
      ? { x: worldX, y: worldY }
      : element.transformHandler?.screenToWorldCoordinates(screenX, screenY);
  if (!target || !game.isValidCoord(target.x, target.y)) {
    return reply({ kind: "breachState", id, ready: true, valid: false });
  }
  const targetTile = game.ref(target.x, target.y);
  const targetOwner = game.hasOwner(targetTile) ? game.owner(targetTile) : null;
  const tick = game.ticks();
  const serialize = (unit) => ({
    id: unit.id(),
    x: game.x(unit.tile()),
    y: game.y(unit.tile()),
    level: unit.level(),
    underConstruction: unit.isUnderConstruction(),
    queue: unit.missileTimerQueue().map((t) => t - tick),
  });
  const sams = game
    .units("SAM Launcher")
    .filter(
      (unit) =>
        unit.isActive() &&
        !unit.isUnderConstruction() &&
        unit.owner() !== player &&
        !unit.owner().isOnSameTeam(player) &&
        (!onlyTarget || unit.owner() === targetOwner),
    )
    .map((unit) => {
      const state = unit.state;
      const upgrading =
        state?.samUpgradeStartTick !== null &&
        state?.samUpgradeStartTick !== undefined;
      return {
        ...serialize(unit),
        range: config.samRange(unit.level()),
        upgrade: upgrading
          ? {
              start: state.samUpgradeStartTick - tick,
              end:
                state.samUpgradeStartTick +
                state.samUpgradeDuration -
                tick,
              from: state.samUpgradeStartRange,
            }
          : null,
      };
    });
  const silos = player
    .units("Missile Silo")
    .filter((unit) => unit.isActive())
    .map(serialize);
  const [bombQuote, siloQuote] = await Promise.all([
    player.buildables(targetTile, ["Atom Bomb"]),
    player.buildables(
      silos.length ? game.ref(silos[0].x, silos[0].y) : targetTile,
      ["Missile Silo"],
    ),
  ]);
  const buildable = (Array.isArray(bombQuote) ? bombQuote : [bombQuote])[0];
  const siloBuildable = (Array.isArray(siloQuote) ? siloQuote : [siloQuote])[0];
  const buildSites = [];
  const anchor = [...silos].sort(
    (a, b) =>
      Math.abs(a.x - target.x) +
      Math.abs(a.y - target.y) -
      Math.abs(b.x - target.x) -
      Math.abs(b.y - target.y),
  )[0];
  if (anchor) {
    const spacing = config.structureMinDist() + 1;
    const structures = game
      .units(
        "City",
        "Defense Post",
        "SAM Launcher",
        "Missile Silo",
        "Port",
        "Factory",
      )
      .map((u) => ({ x: game.x(u.tile()), y: game.y(u.tile()) }));
    for (let ring = 1; ring <= 5 && buildSites.length < 4; ring++) {
      for (let dx = -ring; dx <= ring && buildSites.length < 4; dx++)
        for (let dy = -ring; dy <= ring && buildSites.length < 4; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
          const p = { x: anchor.x + dx * spacing, y: anchor.y + dy * spacing };
          if (!game.isValidCoord(p.x, p.y)) continue;
          const tile = game.ref(p.x, p.y);
          if (
            game.owner(tile) !== player ||
            !game.isLand(tile) ||
            game.isImpassable(tile)
          )
            continue;
          if (
            [...structures, ...buildSites].some(
              (u) =>
                (p.x - u.x) ** 2 + (p.y - u.y) ** 2 <
                config.structureMinDist() ** 2,
            )
          )
            continue;
          buildSites.push(p);
        }
    }
  }
  reply({
    kind: "breachState",
    id,
    ready: true,
    valid: true,
    tick,
    target,
    sams,
    silos,
    gold: String(player.gold()),
    bombCost: buildable ? String(buildable.cost) : null,
    siloCost: siloBuildable ? String(siloBuildable.cost) : null,
    buildSites,
    canLaunch: Boolean(buildable) && buildable.canBuild !== false,
    protectedTarget:
      targetOwner !== null &&
      (targetOwner === player || targetOwner.isOnSameTeam(player)),
    inFlight: game.units("Atom Bomb", "Hydrogen Bomb", "MIRV", "MIRV Warhead")
      .length,
    rules: {
      height: game.height(),
      width: game.width(),
      msPerTick: config.msPerTick(),
      nukeSpeed: config.nukeSpeed("Atom Bomb"),
      samCooldown: config.SAMCooldown(),
      siloCooldown: config.SiloCooldown(),
      maxSamRange: config.maxSamRange(),
      structureSpacing: config.structureMinDist() + 1,
    },
  });
};

const boatContext = ({ screenX, screenY, worldX, worldY }) => {
  const element = document.querySelector(BUILD_MENU);
  const game = element?.game;
  const player = game?.myPlayer?.();
  if (!player) return null;
  const point =
    Number.isInteger(worldX) && Number.isInteger(worldY)
      ? { x: worldX, y: worldY }
      : element.transformHandler?.screenToWorldCoordinates(screenX, screenY);
  const valid = Boolean(point) && game.isValidCoord(point.x, point.y);
  return {
    game,
    player,
    eventBus: element.eventBus,
    point,
    tile: valid ? game.ref(point.x, point.y) : null,
  };
};

// Who the engine would refuse to land on. A disconnected ally is fair game.
const boatObstacle = (game, player, tile) => {
  if (!game.hasOwner(tile)) return null;
  const owner = game.owner(tile);
  if (owner === player) return "self";
  if (!owner.isDisconnected() && player.isFriendly(owner)) return "friendly";
  const immune =
    (owner.type() === "HUMAN" && game.isSpawnImmunityActive()) ||
    (owner.type() === "NATION" && game.isNationSpawnImmunityActive());
  return immune ? "immune" : null;
};

const LANDING_SEARCH_TILES = 50;

// The engine lands on the nearest shore of whoever owns the ordered tile, so a
// conquered or drowned target would end the landings. This looks around it for
// the next shore to attack, that of the owner we were after first.
const findLanding = (game, player, target, originalOwner) => {
  const ownerOf = (tile) => (game.hasOwner(tile) ? game.owner(tile).id() : null);
  const attackable = (tile) => boatObstacle(game, player, tile) === null;
  const wanted = attackable(target) ? ownerOf(target) : originalOwner;
  const anyOwner = !game.isLand(target) || wanted === undefined;
  const [x, y] = [game.x(target), game.y(target)];
  let best = { score: Infinity, x: 0, y: 0 };
  for (let dy = -LANDING_SEARCH_TILES; dy <= LANDING_SEARCH_TILES; dy++) {
    const width = LANDING_SEARCH_TILES - Math.abs(dy);
    for (let dx = -width; dx <= width; dx++) {
      if (!game.isValidCoord(x + dx, y + dy)) continue;
      const tile = game.ref(x + dx, y + dy);
      if (!game.isLand(tile) || !game.isShore(tile) || !attackable(tile)) continue;
      const preferred = anyOwner || ownerOf(tile) === wanted;
      const score = Math.abs(dx) + Math.abs(dy) + (preferred ? 0 : 1000);
      if (score < best.score) best = { score, x: x + dx, y: y + dy };
    }
  }
  return best.score === Infinity ? null : { x: best.x, y: best.y };
};

const boatState = async ({ id, owner, findLaunch = false, ...where }) => {
  const context = boatContext(where);
  if (!context) return reply({ kind: "boatState", id, ready: false });
  const { game, player, point, tile } = context;
  if (tile === null) {
    return reply({ kind: "boatState", id, ready: true, valid: false });
  }

  let launch = null;
  const landing = findLaunch ? findLanding(game, player, tile, owner) : null;
  if (landing) {
    const found = await player.buildables(game.ref(landing.x, landing.y), [
      "Transport",
    ]);
    const from = found.find((unit) => unit.type === "Transport")?.canBuild;
    if (Number.isInteger(from)) launch = { x: game.x(from), y: game.y(from) };
  }
  const config = game.config();
  reply({
    kind: "boatState",
    id,
    ready: true,
    valid: true,
    target: {
      x: point.x,
      y: point.y,
      owner: game.hasOwner(tile) ? game.owner(tile).id() : null,
    },
    tick: game.ticks(),
    catchingUp: game.isCatchingUp(),
    msPerTick: config.msPerTick(),
    blastRadius: config.nukeMagnitudes("Hydrogen Bomb").outer,
    alive: player.isAlive(),
    spawnPhase: game.inSpawnPhase(),
    gameOver: game.gameOver(),
    obstacle: boatObstacle(game, player, tile),
    troops: player.troops(),
    landing,
    launch,
    boats: player.units("Transport").map((boat) => ({
      id: boat.id(),
      tick: boat.createdAt(),
      x: game.x(boat.tile()),
      y: game.y(boat.tile()),
      troops: boat.troops(),
    })),
  });
};

const boatRoute = async ({ id, unitId }) => {
  const game = document.querySelector(BUILD_MENU)?.game;
  const plan = game?.motionPlans?.().get(unitId);
  reply({
    kind: "boatRoute",
    id,
    ready: plan !== undefined,
    path: plan && Array.from(plan.path, (t) => ({ x: game.x(t), y: game.y(t) })),
  });
};

const boatSend = async ({ id, percent, ...where }) => {
  const context = boatContext(where);
  const boatType = findEventType(
    context?.eventBus,
    "SendBoatAttackIntentEvent",
    "onSendBoatAttackIntent",
  );
  if (!context || !boatType) {
    return reply({ kind: "boatSend", id, ready: false, sent: false });
  }
  const { game, player, eventBus, tile } = context;
  const troops = Math.floor((player.troops() * percent) / 100);
  const sent =
    tile !== null &&
    player.isAlive() &&
    troops > 0 &&
    boatObstacle(game, player, tile) === null;
  if (sent) eventBus.emit(new boatType(tile, troops));
  reply({ kind: "boatSend", id, ready: true, sent, troops, tick: game.ticks() });
};

const playerInMatch = () => {
  const { game, eventBus } = document.querySelector(BUILD_MENU) ?? {};
  const player = game?.myPlayer?.();
  return player ? { game, eventBus, player } : null;
};

const TERRA_NULLIUS_ID = 0;

const freeLandAttacks = (player) =>
  player
    .outgoingAttacks()
    .filter((a) => a.targetID === TERRA_NULLIUS_ID && !a.retreating);

const troopsAttackingFreeLand = (player) =>
  freeLandAttacks(player).reduce((troops, attack) => troops + attack.troops, 0);

const attackIds = (player) => freeLandAttacks(player).map((a) => a.id);

const landState = async ({ id }) => {
  const context = playerInMatch();
  if (!context) return reply({ kind: "landState", id, ready: false });
  const { game, player } = context;
  const owned = game
    .players()
    .reduce((tiles, other) => tiles + other.numTilesOwned(), 0);
  reply({
    kind: "landState",
    id,
    ready: true,
    tick: game.ticks(),
    alive: player.isAlive(),
    spawnPhase: game.inSpawnPhase(),
    gameOver: game.gameOver(),
    catchingUp: game.isCatchingUp(),
    tiles: player.numTilesOwned(),
    freeTiles: Math.max(0, game.numLandTiles() - owned),
    attackIds: attackIds(player),
  });
};

// Indexed by the game's TerrainType: plains, highland, mountain.
const PASSABLE_TERRAINS = 3;

const landFront = async ({ id, pocketLimit }) => {
  const context = playerInMatch();
  if (!context) return reply({ kind: "landFront", id, ready: false });
  const { game, player } = context;
  const { borderTiles } = await player.borderTiles();
  const clean = Array(PASSABLE_TERRAINS).fill(0);
  const fallout = Array(PASSABLE_TERRAINS).fill(0);
  const seen = new Set();
  const visit = (tile) => {
    if (game.hasOwner(tile) || !game.isLand(tile) || game.isImpassable(tile)) {
      return;
    }
    seen.add(tile);
  };
  for (const tile of borderTiles) game.forEachNeighbor(tile, visit);
  const tiles = seen.size;
  for (const tile of seen) {
    (game.hasFallout(tile) ? fallout : clean)[game.terrainType(tile)]++;
  }
  // The set grows while it is walked: this floods the land behind the front.
  for (const tile of seen) {
    if (seen.size > pocketLimit) break;
    game.forEachNeighbor(tile, visit);
  }

  const config = game.config();
  const maxTroops = config.maxTroops(player);
  const oneTileLarger = Object.create(player, {
    numTilesOwned: { value: () => player.numTilesOwned() + 1 },
  });
  reply({
    kind: "landFront",
    id,
    ready: true,
    tiles,
    pocketTiles: seen.size > pocketLimit ? null : seen.size,
    clean,
    fallout,
    falloutRatio: game.numTilesWithFallout() / Math.max(1, game.numLandTiles()),
    troops: player.troops(),
    attacking: troopsAttackingFreeLand(player),
    maxTroops,
    maxTroopsPerTile: config.maxTroops(oneTileLarger) - maxTroops,
  });
};

const landAttack = async ({ id, reserve, limit, minimum }) => {
  const context = playerInMatch();
  const attackType = findEventType(
    context?.eventBus,
    "SendAttackIntentEvent",
    "onSendAttackIntent",
  );
  if (!context || !attackType) {
    return reply({ kind: "landAttack", id, ready: false, sent: false });
  }
  const { game, eventBus, player } = context;
  const troops = Math.floor(
    Math.min(
      player.troops() - reserve,
      limit - troopsAttackingFreeLand(player),
    ),
  );
  const sent =
    player.isAlive() &&
    !game.inSpawnPhase() &&
    !game.gameOver() &&
    troops >= minimum;
  if (sent) eventBus.emit(new attackType(null, troops));
  reply({
    kind: "landAttack",
    id,
    ready: true,
    sent,
    troops,
    tick: game.ticks(),
    attackIds: attackIds(player),
  });
};

const landRecall = async ({ id }) => {
  const context = playerInMatch();
  const cancelType = findEventType(
    context?.eventBus,
    "CancelAttackIntentEvent",
    "onCancelAttackIntentEvent",
  );
  const attackId = context && attackIds(context.player)[0];
  if (attackId && cancelType) context.eventBus.emit(new cancelType(attackId));
  reply({ kind: "landRecall", id, ready: Boolean(context && cancelType) });
};

const handlers = {
  landRecall,
  landState,
  landFront,
  landAttack,
  boatState,
  boatRoute,
  boatSend,
  breachState,
  quote,
  upgrade,
  flashBuild,
  project,
  troops,
  allianceState,
  allianceAction,
  allianceCancel,
};

const onRequest = (event) => {
  const request = JSON.parse(event.detail);
  const kind = request.kind ?? "inspect";
  const handler = Object.hasOwn(handlers, kind) ? handlers[kind] : inspect;
  handler(request).catch(() => {
    if (kind === "allianceAction") {
      cancelledAllianceActions.delete(request.token);
    }
    reply({ kind, id: request.id, ready: false });
  });
};

// With two bridges listening every order would be sent twice, so the last one
// loaded retires the one before it.
window.auramaxxingRetireBridge?.();
window.auramaxxingRetireBridge = () =>
  window.removeEventListener(REQUEST, onRequest);
window.addEventListener(REQUEST, onRequest);

document.documentElement.dataset.auramaxxingBridge = "1";
