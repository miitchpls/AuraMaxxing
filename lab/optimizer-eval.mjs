// node lab/optimizer-eval.mjs <plan.json> : plan {out, seconds, maps, seeds:[a,b], K, bots?, nations?, specs:{name:spec}}; resumable, ~55 s a call
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { runJobs } from "./optimizer-pool.mjs";
const plan = JSON.parse(readFileSync(process.argv[2]));
const db = existsSync(plan.out) ? JSON.parse(readFileSync(plan.out)) : {};
const jobs = [];
for (let seed = plan.seeds[0]; seed <= plan.seeds[1]; seed++) for (const map of plan.maps) for (const [n, s] of Object.entries(plan.specs)) {
  const key = `${map}${seed}|${n}`;
  if (!db[key]) jobs.push({ key, map, seed, seconds: plan.seconds, bots: plan.bots, nations: plan.nations, seats: Array(plan.K ?? 8).fill(s) });
}
const ok = await runJobs(jobs, (i, r) => { if (r) db[jobs[i].key] = r; }, Date.now() + 55e3);
writeFileSync(plan.out, JSON.stringify(db));
console.log(ok ? "DONE" : "more", Object.keys(db).length);
