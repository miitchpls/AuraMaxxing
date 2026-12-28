// node lab/optimizer-show.mjs <db.json> <ref> [refs...] : geomeans and paired ratios (cluster = game)
import { readFileSync } from "node:fs";
const [f, ...refs] = process.argv.slice(2);
const db = JSON.parse(readFileSync(f)), by = {};
for (const [k, r] of Object.entries(db)) { const [g, n] = k.split("|"); (by[n] ??= {})[g] = r; }
const L = (x) => Math.log(Math.max(50, x ?? 50));
const M = { sq60: (s) => (L(s[60][0]) + L(s[60][1])) / 2, sq90: (s) => (L(s[90]?.[0]) + L(s[90]?.[1])) / 2, t30: (s) => L(s[30][0]), t60: (s) => L(s[60][0]), a60: (s) => L(s[60][1]), a90: (s) => L(s[90]?.[1]), clk: (s) => L(s[60][3]) };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const row = (n, ref) => Object.entries(M).filter(([m]) => m[m.length - 1] !== "0" || !m.endsWith("90") || Object.values(by[n])[0][0][90]).map(([m, fn]) => {
  const gs = Object.keys(by[n]).filter((g) => !ref || by[ref][g]);
  const d = gs.map((g) => mean(by[n][g].map((s, i) => fn(s) - (ref ? fn(by[ref][g][i]) : 0))));
  if (!ref) return `${m} ${Math.round(Math.exp(mean(d)))}`;
  const mu = mean(d), se = Math.sqrt(mean(d.map((x) => (x - mu) ** 2)) / (d.length - 1));
  return `${m} ${Math.exp(mu).toFixed(3)}±${se.toFixed(3)}`;
}).join("  ");
for (const n in by) console.log(n.padEnd(12), Object.keys(by[n]).length, row(n));
for (const ref of refs) { console.log("--- ratio to", ref); for (const n in by) if (n !== ref) console.log(n.padEnd(12), row(n, ref)); }
