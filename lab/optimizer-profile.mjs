// Per-map ratios, realised fill (home troops / max) by time, end of the land race, oracle medians.
import { readFileSync } from "node:fs";
const rd = (f) => JSON.parse(readFileSync(`lab/results/optimizer-${f}.json`)), L = (x) => Math.log(Math.max(50, x));
const sc = (s) => (L(s[60][0]) + L(s[60][1])) / 2, med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
for (const [f, names, refs] of [["r3", ["J40", "h15", "T", "m18"], "h15"], ["r5", ["J", "J2", "m18"], "h15"], ["r6", ["E", "m18"], "m18"]]) {
  const db = rd(f);
  for (const map of ["World", "Europe", "Asia"]) {
    const gs = Object.keys(db).filter((k) => k.startsWith(map) && k.endsWith("|" + refs)).map((k) => k.split("|")[0]);
    for (const n of names) {
      const ss = gs.flatMap((g) => db[`${g}|${n}`] ?? []), rf = gs.flatMap((g) => (db[`${g}|${n}`] ? db[`${g}|${refs}`] : []));
      const fill = [5, 10, 15, 20, 30, 45, 60].map((t) => med(ss.map((s) => s[t][2] / (2 * (s[t][0] ** 0.6 * 1000 + 5e4)))).toFixed(2));
      const end = med(ss.map((s) => [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60].find((t) => s[t][0] >= 0.97 * Math.max(...Object.values(s).map((x) => x[0]))) ?? 60));
      console.log(f, map.padEnd(7), n.padEnd(4), "vs", refs, Math.exp(avg(ss.map((s, i) => sc(s) - sc(rf[i])))).toFixed(3), "median fill@5,10,15,20,30,45,60", fill.join(" "), "median race end s", end, "N", med(ss.map((s) => s[60][0])));
    }
  }
}
const r3 = rd("r3");
const all = { bJ: [], bh: [], mJ: [] };
for (const m of ["World", "Europe", "Asia"]) { const o = rd(`oracle-${m}61`), J = r3[`${m}61|J40`].map(sc), h = r3[`${m}61|h15`].map(sc);
  const x = { bJ: o.fin.best.map((v, i) => v - J[i]), bh: o.fin.best.map((v, i) => v - h[i]), mJ: o.fin.mean.map((v, i) => v - J[i]) };
  for (const k in x) all[k].push(...x[k]);
  console.log("oracle", m, "replayed best/J median", Math.exp(med(x.bJ)).toFixed(3), "mean", Math.exp(avg(x.bJ)).toFixed(3), "best/h15 median", Math.exp(med(x.bh)).toFixed(3)); }
for (const k in all) { const d = all[k], mu = avg(d), se = Math.sqrt(avg(d.map((x) => (x - mu) ** 2)) / (d.length - 1)); console.log("oracle all", k, d.length, Math.exp(mu).toFixed(3), "±" + se.toFixed(3), "median", Math.exp(med(d)).toFixed(3)); }
