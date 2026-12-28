// node lab/optimizer.mjs <name> <objective sq60|t60|a90|sq90> [gensMax] [opts json] : ~55 s chunk of a CMA-ES run, checkpointed in results/optimizer-cma-<name>.json
// general run: one CMA, fitness = mean over seats; {"oracle":["World",61]}: 8 seats in one game, each with its own CMA.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { DIMS, decode, start } from "./policies/optimizer-core.mjs";
import { ask, init, tell } from "./optimizer-cma.mjs";
import { runJobs } from "./optimizer-pool.mjs";
const [name, obj, gens = 30, optS = "{}"] = process.argv.slice(2);
const F = `lab/results/optimizer-cma-${name}.json`;
const secs = Number(obj.slice(-2)), L = (x, f) => Math.log(Math.max(f, x));
export const score = (s) => { const [N, A] = s[secs]; const n = L(N, 50), a = L(A, 5000); return obj[0] === "t" ? n : obj[0] === "a" ? a : (n + a) / 2; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
let S = existsSync(F) ? JSON.parse(readFileSync(F)) : null;
if (!S) {
  const o = JSON.parse(optS), m = o.from ? JSON.parse(readFileSync(`lab/results/optimizer-cma-${o.from}.json`)).cma[0].m : start.map((x, i) => (DIMS[i][0][0] === "h" ? 0.3 : x));
  S = { o, lam: o.lam ?? 12, cma: Array.from({ length: o.oracle ? 8 : 1 }, (_, i) => init(m, o.sigma ?? 0.2, 99 + 1000 * i)), hist: [], best: [], cur: null };
}
const G = []; // training games, maps interleaved, order reshuffled by stride
for (let i = 0; i < 12; i++) G.push([["World", "Europe", "Asia"][i % 3], 51 + ((i + Math.floor(i / 3)) % 4)]);
const t0 = Date.now();
while (S.cma[0].g < gens && Date.now() - t0 < 50e3) {
  const g = S.cma[0].g, K = S.cma.length;
  const games = S.o.oracle ? [S.o.oracle] : [0, 1].map((i) => G[(2 * g + i) % 12]);
  S.cur ??= { xs: S.cma.map((c) => ask(c, S.lam)), res: {} };
  const spec = (u) => ({ k: "rich", p: decode(u) }), jobs = [];
  for (let c = 0; c < S.lam; c++) for (const [map, seed] of games) {
    const key = `${c}|${map}${seed}`;
    if (!S.cur.res[key]) jobs.push({ key, map, seed, seconds: secs, seats: S.o.oracle ? S.cma.map((_, i) => spec(S.cur.xs[i][c])) : Array(10).fill(spec(S.cur.xs[0][c])) });
  }
  const ok = await runJobs(jobs, (i, r) => { if (r) S.cur.res[jobs[i].key] = r.map(score); }, t0 + 57e3);
  if (ok) {
    const f = S.cma.map((_, i) => Array.from({ length: S.lam }, (_, c) => mean(games.map(([m, s]) => { const r = S.cur.res[`${c}|${m}${s}`]; return S.o.oracle ? r[i] : mean(r); }))));
    S.cma.forEach((c, i) => {
      const b = Math.max(...f[i]);
      if (!S.best[i] || (S.o.oracle && b > S.best[i].f)) S.best[i] = { f: b, u: S.cur.xs[i][f[i].indexOf(b)] };
      tell(c, S.cur.xs[i], f[i]);
    });
    S.hist.push([games.join(";"), mean(f.map(mean)), S.cma[0].sigma]);
    S.cur = null;
  }
  writeFileSync(F, JSON.stringify(S));
}
const p = decode(S.cma[0].m);
console.log(name, "gen", S.cma[0].g, "sig", S.cma[0].sigma.toFixed(3), S.o.oracle ? "best " + S.best.map((b) => b.f.toFixed(3)).join(" ") : DIMS.map((d, i) => d[0] + "=" + (p[i] > 100 ? Math.round(p[i]) : p[i].toFixed(2))).join(" "), "| f", S.hist.slice(-6).map((h) => h[1].toFixed(2)).join(" "));
