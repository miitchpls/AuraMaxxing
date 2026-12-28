import { wildOnly, hold } from "./theorist-controls.mjs";
import { singular } from "./theorist-sweep.mjs";
import { winnable } from "./theorist-lib.mjs";
import { appendFileSync } from "node:fs";
// Buy out: when home troops cover all land we can still win, send the missing part; else hold the arc.
const buy = (name, { base, k = 1, s = 1, of = "cost" } = {}) => (v) => {
  if (v.t % (s * 10) || v.wild.tiles === 0) return 0;
  const w = winnable(v), need = k * w[of] - v.attacking("wild");
  if (process.env.WLOG) appendFileSync(process.env.WLOG, JSON.stringify([name, v.seconds, v.tiles, v.troops | 0, v.maxTroops | 0, v.attacking("wild") | 0, w.tiles, w.cost, w.component]) + "\n");
  if (v.troops >= need) return Math.max(0, need);
  return v.troops - (base ?? singular(17.5, 1200 * v.tiles ** -0.4)) * v.maxTroops;
};
const list = {
  hold10: hold(0.1),
  buy: buy("buy"), buy_h10: buy("buy_h10", { base: 0.1 }),
  buy_dbl: buy("buy_dbl", { k: 2 }), buy_half: buy("buy_half", { k: 0.5 }),
  buy_comp: buy("buy_comp", { of: "componentCost" }),
};
export const policies = Object.fromEntries(Object.entries(list).map(([k, f]) => [k, wildOnly(k, f)]));
