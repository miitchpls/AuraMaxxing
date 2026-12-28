// Cadence of the same reserve rule in the ODE: static land and randomly closing land.
import { sim, singular } from "./theorist-ode.mjs";
import { reserve } from "./theorist-hazard.mjs";
const every = (s, f) => (t, ...a) => (t % Math.round(s * 10) ? 0 : f(t, ...a));
for (const mean of [Infinity, 48, 24]) {
  const closes = mean === Infinity ? [1e9] : [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95].map((p) => -mean * Math.log(1 - p));
  const E = (p) => Math.exp(closes.reduce((a, x) => a + Math.log(sim(p, (t) => (t < x ? 12000 : 0), 90).S), 0) / closes.length);
  const rule = (s) => every(s, (t, T, A, N, m) => T - reserve(N, m, mean === Infinity ? 0 : 1 / mean / 10) );
  const ref = E(rule(1));
  console.log(`mean close ${mean}s, relative to 1 s: ` + [0.2, 0.5, 1, 2, 3, 5, 10, 20].map((s) => `${s}s ${((100 * E(rule(s))) / ref).toFixed(1)}`).join("  "));
}
