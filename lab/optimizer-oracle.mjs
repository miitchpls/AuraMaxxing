// node lab/optimizer-oracle.mjs <map> <seed> <gens> : 24 spawns of ONE game, each with its own CMA-ES (start J40), objective sq60.
// When finished, replays every spawn's best plan (and its CMA mean) together, and with half the seats swapped to J40, against r3 references.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { decode } from "./policies/optimizer-core.mjs";
import { ask, init, tell } from "./optimizer-cma.mjs";
import { runJobs } from "./optimizer-pool.mjs";
const [map, seed, gens] = process.argv.slice(2), t0 = Date.now(), K = 24, lam = 12;
const F = `lab/results/optimizer-oracle-${map}${seed}.json`, J = JSON.parse(readFileSync("lab/results/optimizer-mix-J40.json")).m;
const L = (x, f) => Math.log(Math.max(f, x)), score = (s) => (L(s[60][0], 50) + L(s[60][1], 5000)) / 2, rich = (u) => ({ k: "rich", p: decode(u) });
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const S = existsSync(F) ? JSON.parse(readFileSync(F)) : { c: Array.from({ length: K }, (_, i) => init(J, 0.15, 7 + 997 * i)), best: Array(K).fill(null), hist: [], cur: null };
while (S.c[0].g < +gens && Date.now() - t0 < 46e3) {
  S.cur ??= { xs: S.c.map((c) => ask(c, lam)), res: {} };
  const jobs = [];
  for (let c = 0; c < lam; c++) if (!S.cur.res[c]) jobs.push({ c, map, seed: +seed, seconds: 60, seats: S.cur.xs.map((x) => rich(x[c])) });
  const ok = await runJobs(jobs, (i, r) => { if (r) S.cur.res[jobs[i].c] = r.map(score); }, t0 + 57e3);
  if (ok) {
    S.c.forEach((c, i) => {
      const f = Array.from({ length: lam }, (_, k) => S.cur.res[k][i]), b = Math.max(...f);
      if (!S.best[i] || b > S.best[i].f) S.best[i] = { f: b, u: S.cur.xs[i][f.indexOf(b)] };
      tell(c, S.cur.xs[i], f);
    });
    S.hist.push(avg(S.best.map((b) => b.f))); S.cur = null;
  }
}
const ref = JSON.parse(readFileSync("lab/results/optimizer-r3.json")), R = (n) => ref[`${map}${seed}|${n}`].map(score);
const cmp = (a, b) => { const d = a.map((x, i) => x - b[i]).filter((x) => !Number.isNaN(x)), m = avg(d); return `${Math.exp(m).toFixed(3)}±${Math.sqrt(avg(d.map((x) => (x - m) ** 2)) / (d.length - 1)).toFixed(3)}`; };
let extra = "";
if (S.c[0].g >= +gens && Date.now() - t0 < 40e3 && !S.fin) {
  const j = rich(J), best = S.best.map((b) => rich(b.u)), out = [];
  await runJobs([best, S.c.map((c) => rich(c.m)), best.map((b, i) => (i % 2 ? b : j)), best.map((b, i) => (i % 2 ? j : b))].map((seats) => ({ map, seed: +seed, seconds: 60, seats })), (i, r) => { out[i] = r; });
  const half = out[2].map((s, i) => (i % 2 ? s : out[3][i]));
  S.fin = { best: out[0].map(score), mean: out[1].map(score), half: half.map(score), tiles: out[0].map((s) => s[60][0]) };
}
writeFileSync(F, JSON.stringify(S));
if (S.fin) extra = Object.entries({ best: S.fin.best, mean: S.fin.mean, half: S.fin.half }).map(([n, a]) => `${n}: /J ${cmp(a, R("J40"))} /h15 ${cmp(a, R("h15"))}`).join(" | ");
console.log(map, seed, "gen", S.c[0].g, "in-search best /J", cmp(S.best.map((b) => b?.f ?? NaN), R("J40")), "/h15", cmp(S.best.map((b) => b?.f ?? NaN), R("h15")), extra);
