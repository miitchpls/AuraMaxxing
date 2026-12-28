// Random land closing at rate h per tick. Tests "send above the root of g_T = g_M*M'(N)/c + h"
// against the brute-force optimum of the expected score.
import { sim, optimum, singular, c, M } from "./theorist-ode.mjs";
export const reserve = (N, m, h, cost = c) => {
  const k = (1200 * N ** -0.4) / cost;
  let lo = 0, hi = m / 2;
  for (let i = 0; i < 30; i++) {
    const T = (lo + hi) / 2, f = T / m;
    const net = (0.73 * T ** -0.27 / 4) * (1 - f) - (10 + T ** 0.73 / 4) / m - (10 + T ** 0.73 / 4) * f / m * k;
    if (net > h) lo = T; else hi = T;
  }
  return lo;
};
const every = (s, f) => (t, ...a) => (t % (s * 10) ? 0 : f(t, ...a));
if (import.meta.url === "file://" + process.argv[1])
  for (const mean of [10, 20, 40]) for (const H of [60, 90]) {
    const q = [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95].map((p) => -mean * Math.log(1 - p));
    const E = (p) => { let s = 0; for (const x of q) s += Math.log(sim(p, (t) => (t < x ? 1e6 : 0), H).S); return Math.exp(s / q.length); };
    // coordinate search on 3 s send fractions, geometric mean score
    const n = Math.ceil(H / 3), u = Array(n).fill(0.4), pol = (t, T) => (t % 30 ? 0 : T * u[t / 30]);
    let v = E(pol);
    for (let d = 0.2; d > 0.02; d /= 2) for (let r = 0; r < 4; r++) for (let i = 0; i < n; i++) for (const e of [d, -d]) {
      const o = u[i]; u[i] = Math.min(1, Math.max(0, o + e)); const w = E(pol); if (w > v) { v = w; break; } u[i] = o;
    }
    const tr = []; sim(pol, () => 1e6, H, tr);
    const h = 1 / (mean * 10), pct = (p) => ((100 * E(p)) / v).toFixed(1);
    console.log(`mean close ${mean}s H=${H}: opt fill@5s ${tr.slice(0, 9).map((x) => x[4]).join(" ")} | ` + [["formula", every(1, (t, T, A, N, m) => T - reserve(N, m, h))], ["f(h/2)", every(1, (t, T, A, N, m) => T - reserve(N, m, h / 2))], ["f(2h)", every(1, (t, T, A, N, m) => T - reserve(N, m, 2 * h))], ["formula5s", every(5, (t, T, A, N, m) => T - reserve(N, m, h))], ["singular", every(1, (t, T, A, N, m) => T - singular(N) * m)], ...[0.03, 0.06, 0.1, 0.15, 0.2, 0.3].map((f) => ["hold" + f, every(1, (t, T, A, N, m) => T - f * m)]), ["r10_1s", every(1, (t, T) => T / 10)], ["r20_5s", every(5, (t, T) => T / 5)]].map(([k, p]) => `${k} ${pct(p)}`).join("  "));
  }
for (const N of [52, 200, 1000, 3000, 8000]) console.log(N, [0, 1 / 800, 1 / 400, 1 / 200, 1 / 100].map((h) => (reserve(N, M(N), h) / M(N)).toFixed(3)).join(" "));
