// node lab/experiment-agg.mjs <file.jsonl> [--control c2_f30] [--sort s60] [--only regex] [--maps World]
// Paired log-ratios vs the control on the same map/seed/latency (arena: same seat rotation set, averaged per map/seed).
import { readFileSync } from "node:fs";
const args = process.argv.slice(2);
const opt = (k, d) => (args.includes("--" + k) ? args[args.indexOf("--" + k) + 1] : d);
const control = opt("control", "c2_f30"), marks = [15, 30, 45, 60, 90, 120];
const rows = args[0].split(",").flatMap((f) => readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)));
const cells = new Map();
for (const r of rows) {
  if (opt("maps") && !opt("maps").split(",").includes(r.map)) continue;
  r.seats.forEach((s, i) => {
    const k = `${r.map}/${r.seed}/${r.latency}`;
    const p = cells.get(s.policy) ?? cells.set(s.policy, new Map()).get(s.policy);
    const m = {};
    for (const t of marks) {
      const x = s.series.find((q) => q.s === t);
      if (!x) continue;
      const T = Math.max(50, x.tiles), A = Math.max(50, x.army);
      m["t" + t] = Math.log(T); m["a" + t] = Math.log(A); m["s" + t] = Math.log(T * A) / 2;
    }
    m.out = r.out[i].at ?? s.series.at(-1).s; m.ended = r.out[i].at ? 1 : 0; m.clicks = s.series.at(-1).clicks;
    p.set(k, [...(p.get(k) ?? []), m]);
  });
}
const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
const flat = new Map([...cells].map(([n, p]) => [n, new Map([...p].map(([k, ms]) => [k, Object.fromEntries(Object.keys(ms.reduce((a, b) => (Object.keys(b).length < Object.keys(a).length ? b : a))).map((f) => [f, mean(ms.map((m) => m[f]))]))]))]));
const C = flat.get(control);
const cmp = (P, f) => {
  const d = [...P].filter(([k, m]) => C.has(k) && f in m && f in C.get(k)).map(([k, m]) => m[f] - C.get(k)[f]);
  const mu = mean(d), se = Math.sqrt(mean(d.map((x) => (x - mu) ** 2)) / Math.max(1, d.length - 1));
  return { mu, se, n: d.length };
};
const sort = opt("sort", "s60"), re = new RegExp(opt("only", "."));
const pc = ({ mu, se }) => `${(100 * Math.exp(mu)).toFixed(0)}±${(100 * Math.exp(mu) * se).toFixed(0)}`.padStart(7);
const names = [...flat].filter(([n]) => re.test(n)).sort((a, b) => cmp(b[1], sort).mu - cmp(a[1], sort).mu);
console.log(`control ${control}=100; geomean control: ` + marks.map((t) => `${t}s ${Math.exp(mean([...C.values()].map((m) => m["t" + t]).filter((x) => x !== undefined))).toFixed(0)}/${(Math.exp(mean([...C.values()].map((m) => m["a" + t]).filter((x) => x !== undefined))) / 1000).toFixed(0)}k`).join("  "));
console.log("policy".padEnd(24), "n".padStart(3), ...["t", "a", "s"].flatMap((x) => marks.map((t) => (x + t).padStart(7))), " d_out ended clicks");
for (const [n, P] of names)
  console.log(n.padEnd(24), String(cmp(P, sort).n).padStart(3), ...["t", "a", "s"].flatMap((x) => marks.map((t) => pc(cmp(P, x + t)))),
    `${cmp(P, "out").mu.toFixed(0)}±${cmp(P, "out").se.toFixed(0)}`.padStart(6), mean([...P.values()].map((m) => m.ended)).toFixed(2), mean([...P.values()].map((m) => m.clicks)).toFixed(0).padStart(5));
