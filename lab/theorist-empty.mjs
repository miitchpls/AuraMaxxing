// Real engine with no tribes and no nations: hazard is 0, so the pure singular arc should win.
// node lab/theorist-empty.mjs World 21 24
import { writeFileSync } from "node:fs";
import path from "node:path";
import { wildOnly, hold, controls } from "./policies/theorist-controls.mjs";
import { policies as final } from "./policies/theorist.mjs";
const { play, print } = await import("./dist/engine.mjs");
const [map, from, to] = process.argv.slice(2);
const list = { formula: final.formula, formula_5s: final.formula_5s, formula_10s: final.formula_10s, ...Object.fromEntries([0.06, 0.1, 0.15, 0.2, 0.4].map((f) => ["hold" + f * 100, wildOnly("h", hold(f))])), ...Object.fromEntries(Object.entries(controls).map(([k, f]) => [k, wildOnly(k, f)])) };
const results = [];
for (let seed = +from; seed <= +to; seed++)
  for (const [policy, make] of Object.entries(list))
    results.push(await play({ root: path.resolve(import.meta.dirname, "../.."), map, seed, seconds: 90, sample: 5, bots: 0, nations: false, players: [{ policy, make }] }));
writeFileSync(`lab/results/theorist-empty-${map}.json`, JSON.stringify(results));
print(map, "done", results.length);
