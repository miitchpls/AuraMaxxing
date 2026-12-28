// node lab/optimizer-mix.mjs <name> <objective> <gens> [opts] : CMA-ES where every game seats all 12 candidates twice on rotating spawns.
// Fitness = mean over 24 seats of score minus that spawn's score under hold 10/15/20% (results/optimizer-base.json), so each generation covers all 12 training games.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { DIMS, decode, start } from "./policies/optimizer-core.mjs";
import { ask, init, tell } from "./optimizer-cma.mjs";
import { runJobs } from "./optimizer-pool.mjs";
const [name, obj, gens, optS = "{}"] = process.argv.slice(2), t0 = Date.now();
const F = `lab/results/optimizer-mix-${name}.json`, secs = +obj.slice(-2), K = 24, lam = 12;
const L = (x, f) => Math.log(Math.max(f, x));
const score = (s) => { const n = L(s[secs][0], 50), a = L(s[secs][1], 5000); return obj[0] === "t" ? n : obj[0] === "a" ? a : (n + a) / 2; };
const S = existsSync(F) ? JSON.parse(readFileSync(F)) : (() => {
  const o = JSON.parse(optS), m = o.from ? JSON.parse(readFileSync(`lab/results/optimizer-mix-${o.from}.json`)).m : start.map((x, i) => (DIMS[i][0] === "t0" ? 0.05 : DIMS[i][0][0] === "h" ? 0.28 : x));
  return { ...init(m, o.sigma ?? 0.15, 4242), hist: [], means: [], cur: null, empty: o.empty };
})();
const env = S.empty ? { bots: 0, nations: false } : {}, base = JSON.parse(readFileSync(`lab/results/optimizer-base${S.empty ? '0' : ''}.json`));
const games = [51, 52, 53, 54].flatMap((s) => ["World", "Europe", "Asia"].map((m) => [m, s]));
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
while (S.g < +gens && Date.now() - t0 < 44e3) {
  S.cur ??= { xs: ask(S, lam), res: {} };
  const seat = (gi, i) => (i + gi * 5 + S.g * 7) % lam, specs = S.cur.xs.map((u) => ({ k: "rich", p: decode(u) }));
  const jobs = games.map(([map, seed], gi) => ({ gi, map, seed, seconds: secs, ...env, seats: Array.from({ length: K }, (_, i) => specs[seat(gi, i)]) })).filter((j) => !S.cur.res[j.gi]);
  const ok = await runJobs(jobs, (i, r) => { if (r) S.cur.res[jobs[i].gi] = r.map(score); }, t0 + 58e3);
  if (ok) {
    const c = Array.from({ length: lam }, () => []);
    games.forEach(([m, s], gi) => S.cur.res[gi].forEach((y, i) => {
      const b = avg(["h10", "h15", "h20"].map((n) => score(base[`${m}${s}|${n}`][i])));
      c[seat(gi, i)].push(Math.max(-1.5, Math.min(1.5, y - b)));
    }));
    const f = c.map(avg);
    tell(S, S.cur.xs, f); S.hist.push(avg(f)); S.means.push(S.m); S.cur = null;
  }
  writeFileSync(F, JSON.stringify(S));
}
const p = decode(S.m);
console.log(name, "gen", S.g, "sig", S.sigma.toFixed(3), DIMS.map((d, i) => d[0] + "=" + (p[i] > 100 ? Math.round(p[i]) : p[i].toFixed(2))).join(" "), "| f", S.hist.slice(-8).map((h) => h.toFixed(3)).join(" "));
