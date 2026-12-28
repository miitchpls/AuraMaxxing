// node evolution-search.mjs <gen> <nChildren> <nElite> <seedFrom-seedTo> <seconds> : one generation.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { GENES } from "./evolution-core.mjs";
const [gen, nc, ne, seeds, secs, maps = "World,Europe,Asia"] = process.argv.slice(2);
const R = "lab/results/evolution-", S = R + "state.json";
const st = existsSync(S) ? JSON.parse(readFileSync(S)) : { cand: {}, obs: [] };
let s = 777 + 1000 * Number(gen);
const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const random = () => Object.fromEntries(Object.entries(GENES).map(([k, v]) => [k, pick(v)]));
const fit = () => { // log score = candidate + game + noise, candidate shrunk to 0 by 1 pseudo-game
  const c = {}, g = {};
  for (let i = 0; i < 60; i++) {
    const G = {}, C = {};
    for (const [n, k, y] of st.obs) (G[k] ??= []).push(y - (c[n] ?? 0));
    for (const k in G) g[k] = G[k].reduce((a, b) => a + b) / G[k].length;
    for (const [n, k, y] of st.obs) (C[n] ??= []).push(y - g[k]);
    for (const n in C) c[n] = (C[n].reduce((a, b) => a + b) + (n.startsWith("g0_") ? 0 : 0.35)) / (C[n].length + 1);
  }
  const cnt = {}; for (const [n] of st.obs) cnt[n] = (cnt[n] ?? 0) + 1;
  return Object.entries(c).map(([n, e]) => ({ n, e, k: cnt[n] })).sort((a, b) => b.e - a.e);
};
const mutate = (g, n) => { g = { ...g }; for (let i = 0; i < n; i++) { const k = pick(Object.keys(GENES)), a = GENES[k], at = a.indexOf(g[k]);
  g[k] = typeof a[0] === "number" && rnd() < 0.7 ? a[Math.max(0, Math.min(a.length - 1, at + pick([-1, 1])))] : pick(a); } return g; };
let job = st.job;
if (!job || job.gen !== gen) {
const rank = fit(), names = rank.slice(0, Number(ne)).map((x) => x.n);
const seen = new Set(Object.values(st.cand).map((g) => JSON.stringify(g)));
for (let i = 0; i < Number(nc); ) {
  let g;
  if (!rank.length) g = random();
  else { const P = () => st.cand[rank[Math.floor(rnd() ** 1.5 * Math.min(4, rank.length))].n]; const a = P(), b = P();
    g = mutate(Object.fromEntries(Object.keys(GENES).map((k) => [k, (rnd() < 0.65 ? a : b)[k]])), 2 + Math.floor(rnd() * 3)); }
  if (seen.has(JSON.stringify(g))) continue;
  seen.add(JSON.stringify(g)); const n = `g${gen}_${i++}`; st.cand[n] = g; names.push(n);
}
  const [f, t] = seeds.split("-").map(Number);
  job = st.job = { gen, names, todo: [] };
  for (let sd = f; sd <= t; sd++) for (const m of maps.split(",")) for (let i = 0; i < names.length; i += 4) job.todo.push([m, sd, names.slice(i, i + 4)]);
  writeFileSync(S, JSON.stringify(st));
}
const F = "lab/policies/evolution-gen.mjs", O = `${R}chunk.json`;
const names = job.names, t0 = Date.now();
let slow = 0;
writeFileSync(F, `import { make } from "./evolution-core.mjs";\nconst G = ${JSON.stringify(Object.fromEntries(names.map((n) => [n, st.cand[n]])))};\nexport const policies = Object.fromEntries(Object.entries(G).map(([n, g]) => [n, make(g)]));\n`);
while (job.todo.length && Date.now() - t0 + slow * 1.1 < 585e3) {
  if (job.on !== job.todo[0][0] + job.todo[0][1]) { // new spawn: halve the field
    if (job.on) {
      const done = {}, avg = {};
      for (const [n, k, y] of st.obs) if (job.games.includes(k) && job.names.includes(n)) (done[k] ??= {})[n] = y;
      for (const k in done) { const ys = Object.values(done[k]), mid = ys.reduce((a, b) => a + b) / ys.length;
        for (const n in done[k]) (avg[n] ??= []).push(done[k][n] - mid); }
      const alive = Object.entries(done[job.games.at(-1)]).map(([n]) => [n, avg[n].reduce((a, b) => a + b) / avg[n].length]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
      const keep = alive.slice(0, Math.max(4, Math.ceil(alive.length * 0.6)));
      const spots = [...new Set(job.todo.map(([m, s]) => m + " " + s))];
      job.todo = spots.flatMap((q) => { const [m, sd] = q.split(" "), out = []; for (let i = 0; i < keep.length; i += 4) out.push([m, Number(sd), keep.slice(i, i + 4)]); return out; });
      console.log("kept", keep.join());
    }
    job.on = job.todo[0][0] + job.todo[0][1];
    (job.games ??= []).push(`${job.on}@${secs}`);
  }
  const [m, sd, ns] = job.todo[0], t1 = Date.now();
  execFileSync("node", ["lab/run.mjs", F, "--only", ns.join(), "--maps", m, "--seeds", `${sd}-${sd}`, "--seconds", secs, "--jobs", "2", "--out", O]);
  for (const r of JSON.parse(readFileSync(O))) for (const x of r.seats) {
    const at = (s) => x.series.find((p) => p.s === s) ?? x.series.at(-1);
    st.obs.push([x.policy, `${r.map}${r.seed}@${secs}`, [at(120), x.series.at(-1)].reduce((a, q) => a + Math.log(Math.max(50, Math.sqrt(q.tiles * q.army))), 0) / 2, [60, 120, 180].map((s) => [at(s).tiles, at(s).army, at(s).cities]), x.series.at(-1).clicks]);
  }
  job.todo.shift();
  writeFileSync(S, JSON.stringify(st));
  slow = Math.max(slow, Date.now() - t1);
}
console.log("chunks left", job.todo.length);
for (const x of fit().slice(0, 6)) console.log(x.n, x.k, "x" + Math.exp(x.e).toFixed(2), JSON.stringify(st.cand[x.n]));
