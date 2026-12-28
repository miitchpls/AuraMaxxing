import { wildOnly, controls } from "./theorist-controls.mjs";
// Troops to keep home: the root in T of  dg/dT = dg/dM * M'(N) / cost + hazard
// (left: a troop kept home; right: the same troop turned into land, before rivals take it).
export const reserve = (tiles, max, hazard, cost) => {
  const perTroop = (1200 * tiles ** -0.4) / cost; // max troops gained per troop spent on land
  let lo = 1, hi = max / 2;
  for (let i = 0; i < 25; i++) {
    const t = (lo + hi) / 2, base = 10 + t ** 0.73 / 4;
    const home = (0.1825 * t ** -0.27) * (1 - t / max) - base / max;
    if (home > ((base * t) / max ** 2) * perTroop + hazard) lo = t;
    else hi = t;
  }
  return lo;
};
// Biggest attack the front can use until the next decision: full speed needs 400*tileCost
// troops, and at full speed each front tile yields 0.4 tiles per tick.
export const usable = (front, cost, ticks) => 400 * (cost * 1.03) + 0.4 * front * cost * ticks;
export const send = ({ troops, max, tiles, attacking, front, cost, hazard, ticks, cap = true }) => {
  const spare = troops - reserve(tiles, max, hazard, cost);
  return Math.max(0, Math.floor(cap ? Math.min(spare, usable(front, cost, ticks) - attacking) : spare));
};
const formula = (name, { s = 1, cap = false, window = 3 } = {}) => () => {
  const seen = [];
  return wildOnly(name, (v) => {
    if (v.t % 10) return 0;
    const free = v.game.numLandTiles() - v.game.players().reduce((n, p) => n + p.numTilesOwned(), 0);
    seen.push([v.t, free, v.tiles]);
    if (seen.length > window + 1) seen.shift();
    const w = v.wild, [t0, free0, tiles0] = seen[0];
    if (v.t % (s * 10) || !w.tiles) return 0;
    const lost = free0 - free - (v.tiles - tiles0); // taken by rivals over the window
    const hazard = v.t > t0 ? Math.max(0, lost) / (v.t - t0) / Math.max(1, free) : 0;
    const cost = (16 * w.plains + 20 * w.highland + 24 * w.mountain) / w.tiles;
    return send({ troops: v.troops, max: v.maxTroops, tiles: v.tiles, attacking: v.attacking("wild"), front: w.tiles, cost, hazard, ticks: s * 10 + 2, cap });
  })();
};
export const policies = {
  formula: formula("formula"),
  formula_cap: formula("formula_cap", { cap: true }),
  formula_2s: formula("formula_2s", { s: 2 }),
  formula_5s: formula("formula_5s", { s: 5 }),
  formula_10s: formula("formula_10s", { s: 10 }),
  ...Object.fromEntries(Object.entries(controls).map(([k, f]) => [k, wildOnly(k, f)])),
};
