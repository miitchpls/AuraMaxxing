import { wildOnly, hold, every, controls } from "./theorist-controls.mjs";
import { reserve } from "../theorist-hazard.mjs";
import { appendFileSync } from "node:fs";
// Rival conquest rate / free land: chance per tick that a given free tile is lost to a rival.
const mapFree = (v) => v.game.numLandTiles() - v.game.players().reduce((n, p) => n + p.numTilesOwned(), 0);
const localFree = (v) => {
  const g = v.game, free = (t) => g.isLand(t) && !g.isImpassable(t) && !g.hasOwner(t), seen = new Set();
  let front = [];
  v.me.borderTiles().forEach((b) => { for (const n of g.neighbors(b)) if (!seen.has(n) && free(n)) { seen.add(n); front.push(n); } });
  while (front.length && seen.size < 60000) {
    const next = [];
    for (const t of front) for (const n of g.neighbors(t)) if (!seen.has(n) && free(n)) { seen.add(n); next.push(n); }
    front = next;
  }
  return seen.size;
};
const cost = (w) => (16 * w.plains + 20 * w.highland + 24 * w.mountain) / w.tiles;
const hazard = (name, { free, h0 = 0, s = 1, window = 3 }) => {
  return () => {
    const seen = [];
    return wildOnly(name, (v) => {
      if (v.t % 10 || v.wild.tiles === 0) return 0;
      let h = h0;
      if (free) {
        const F = free(v);
        seen.push([v.t, F, v.tiles]);
        if (seen.length > window + 1) seen.shift();
        const [t0, F0, N0] = seen[0];
        if (v.t > t0) h = Math.max(0, (F0 - F - (v.tiles - N0)) / (v.t - t0) / Math.max(1, F));
        if (process.env.HLOG) appendFileSync(process.env.HLOG, JSON.stringify([name, v.seconds, v.tiles, v.troops, +v.fill.toFixed(3), F, +h.toFixed(5), +(reserve(v.tiles, v.maxTroops, h, cost(v.wild)) / v.maxTroops).toFixed(3)]) + "\n");
      }
      if (v.t % (s * 10)) return 0;
      return v.troops - reserve(v.tiles, v.maxTroops, h, cost(v.wild));
    })();
  };
};
const fixed = (s) => (v) => (v.t % (s * 10) || !v.wild.tiles ? 0 : v.troops - reserve(v.tiles, v.maxTroops, 1 / 200, cost(v.wild)));
export const policies = {
  hold10: wildOnly("hold10", hold(0.1)),
  hold15: wildOnly("hold15", hold(0.15)),
  haz_map: hazard("haz_map", { free: mapFree }),
  haz_local: hazard("haz_local", { free: localFree }),
  haz_200: hazard("haz_200", { h0: 1 / 200 }),
  haz_400: hazard("haz_400", { h0: 1 / 400 }),
};
