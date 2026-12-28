import { wildOnly, hold } from "./theorist-controls.mjs";
// Marginal rule on the singular arc: c*(a-(1+a)f) = f^2*M'(N), a = 0.73.
export const singular = (c, dM) => 1.46 / (1.73 + Math.sqrt(1.73 ** 2 + 2.92 * (dM / c)));
const ofN = (v) => 1200 * v.tiles ** -0.4;
const list = { singular: (v) => (v.t % 10 ? 0 : v.troops - singular(17.5, ofN(v)) * v.maxTroops) };
for (const f of [0, 0.03, 0.06, 0.1, 0.15, 0.2, 0.25]) list["hold" + Math.round(f * 100)] = hold(f);
export const policies = Object.fromEntries(Object.entries(list).map(([k, f]) => [k, wildOnly(k, f)]));
