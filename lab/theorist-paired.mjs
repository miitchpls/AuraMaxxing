// node lab/theorist-paired.mjs <reference policy> <result.json...> : per-game paired comparison.
import { readFileSync } from "node:fs";
const [ref, ...files] = process.argv.slice(2);
const by = {};
for (const f of files) for (const r of JSON.parse(readFileSync(f))) by[r.seats[0].policy] = { ...by[r.seats[0].policy], [r.map + r.seed]: r.seats[0].series };
const at = (s, t) => s.find((p) => p.s === t);
const score = { tiles30: (s) => at(s, 30).tiles, tiles60: (s) => at(s, 60).tiles, tiles90: (s) => at(s, 90).tiles, army60: (s) => at(s, 60).army, army90: (s) => at(s, 90).army, S60: (s) => Math.sqrt(at(s, 60).tiles * at(s, 60).army), S90: (s) => Math.sqrt(at(s, 90).tiles * at(s, 90).army) };
const rows = Object.keys(by).map((p) => {
  const keys = Object.keys(by[ref]).filter((k) => by[p][k]);
  const cells = Object.entries(score).map(([, f]) => {
    const g = Math.exp(keys.reduce((a, k) => a + Math.log(Math.max(50, f(by[p][k]))), 0) / keys.length);
    return g >= 1e4 ? Math.round(g / 1e3) + "k" : Math.round(g);
  });
  const paired = ["tiles60", "S90"].map((m) => {
    const d = keys.map((k) => Math.log(Math.max(50, score[m](by[p][k])) / Math.max(50, score[m](by[ref][k]))));
    const mean = d.reduce((a, x) => a + x, 0) / d.length, sd = Math.sqrt(d.reduce((a, x) => a + (x - mean) ** 2, 0) / Math.max(1, d.length - 1));
    const half = (2.07 * sd) / Math.sqrt(d.length), pc = (x) => ((Math.exp(x) - 1) * 100).toFixed(0);
    return `${pc(mean)}% [${pc(mean - half)},${pc(mean + half)}] w${d.filter((x) => x > 0.005).length}/l${d.filter((x) => x < -0.005).length}`;
  });
  const clicks = keys.reduce((a, k) => a + at(by[p][k], 90).clicks, 0) / keys.length;
  return { p, n: keys.length, cells, paired, clicks: Math.round(clicks), s: cells[6] };
});
console.log(["policy", "n", ...Object.keys(score), "clicks", `tiles60 vs ${ref}`, `S90 vs ${ref}`].join(" | "));
for (const r of rows.sort((a, b) => parseFloat(b.s) - parseFloat(a.s))) console.log([r.p, r.n, ...r.cells, r.clicks, ...r.paired].join(" | "));
