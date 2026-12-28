// node lab/experiment-run.mjs --out results/x.jsonl --only a,b --maps World,Europe,Asia --seeds 31-33
//   [--seconds 120] [--latency 2] [--budget 60] [--jobs 3] [--arena N] [--file policies/experiment.mjs] [--bots 400]
// Same games as run.mjs, plus: resumable JSONL, stops after --budget seconds, logs when free land ran out.
// --arena N: groups of N seats per game, seats rotate; --only must list N names (repeats allowed).
import { fork } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const load = async (f) => (await import(pathToFileURL(path.join(here, f)).href)).policies;
if (process.send) {
  const { play } = await import("./dist/engine.mjs");
  process.on("message", async (job) => {
    const all = await load(job.file);
    const out = job.names.map(() => ({ at: null, tiles: null, army: null, path: [] }));
    const players = job.names.map((policy, i) => ({
      policy,
      make: () => {
        const act = all[policy](), o = out[i];
        let zero = null;
        return (v) => {
          if (v.t % 5 === 0) {
            const army = v.troops + v.attacking("wild");
            if (v.wild.tiles) zero = null;
            else zero ??= { at: v.seconds, tiles: v.tiles, army };
            if (!o.at && zero && v.seconds - zero.at >= 3) Object.assign(o, zero);
            if (v.t % 50 === 0) o.path.push([v.seconds, v.tiles, Math.round(v.troops), Math.round(v.maxTroops), Math.round(v.attacking("wild")), v.wild.tiles, v.incoming.length]);
          }
          return act(v);
        };
      },
    }));
    try {
      const r = await play({ ...job, root: path.resolve(here, "../.."), players });
      process.send({ ok: { key: job.key, ...r, latency: job.latency, out } });
    } catch (e) {
      process.send({ error: `${job.key}: ${e.message}` });
    }
  });
  process.send({ ready: true });
} else {
  const args = process.argv.slice(2);
  const opt = (k, d) => (args.includes("--" + k) ? args[args.indexOf("--" + k) + 1] : d);
  const file = opt("file", "policies/experiment.mjs"), outFile = path.join(here, opt("out"));
  const names = opt("only") ? opt("only").split(",") : Object.keys(await load(file));
  const [from, to] = opt("seeds", "31-33").split("-").map(Number);
  const base = { file, seconds: +opt("seconds", 120), latency: +opt("latency", 2), sample: 15, bots: +opt("bots", 400) };
  const done = new Set(existsSync(outFile) ? readFileSync(outFile, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l).key) : []);
  const jobs = [];
  const add = (j) => { j.key = [j.map, j.seed, j.latency, j.rotate ?? "", j.names.join("+")].join("/"); if (!done.has(j.key)) jobs.push(j); };
  for (let seed = from; seed <= (to ?? from); seed++)
    for (const map of opt("maps", "World,Europe,Asia").split(","))
      if (opt("arena")) for (let rotate = 0; rotate < +opt("arena"); rotate++) add({ ...base, map, seed, names, rotate });
      else for (const n of names) add({ ...base, map, seed, names: [n] });
  const t0 = Date.now();
  let next = 0, ok = 0;
  await Promise.all(Array.from({ length: Math.min(+opt("jobs", 3), jobs.length) }, () => new Promise((res) => {
    const c = fork(fileURLToPath(import.meta.url), { stdio: "inherit" });
    c.on("message", (m) => {
      if (m.ok) { appendFileSync(outFile, JSON.stringify(m.ok) + "\n"); ok++; }
      if (m.error) console.log("ERROR", m.error);
      if (next < jobs.length && Date.now() - t0 < +opt("budget", 60) * 1000) c.send(jobs[next++]);
      else c.kill();
    });
    c.on("exit", res);
  })));
  console.log(`${ok} done, ${jobs.length - ok} left, ${Math.round((Date.now() - t0) / 1000)} s`);
}
