// node lab/run.mjs <policy-file.mjs> [--maps World,Europe] [--seeds 1-6] [--seconds 180]
//   [--mode solo|arena] [--only a,b] [--jobs 4] [--out file.json] [--latency 2] [--sample 15]
// solo : each policy plays alone (vs 400 tribes + nations) on the same spawns.
// arena: all policies share each game; seats rotate so spawns even out.
import { fork } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const load = async (file) =>
  (await import(pathToFileURL(path.resolve(file)).href)).policies;

if (process.send) {
  const { play, print } = await import("./dist/engine.mjs");
  process.on("message", async (job) => {
    const policies = await load(job.file);
    try {
      process.send({
        ok: await play({
          ...job,
          root,
          players: job.names.map((policy) => ({
            policy,
            make: policies[policy],
          })),
        }),
      });
    } catch (e) {
      print(e);
      process.send({ error: `${job.map}/${job.seed}/${job.names}: ${e.message}` });
    }
  });
  process.send({ ready: true });
} else {
  const args = process.argv.slice(2);
  const file = args[0];
  const opt = (k, d) =>
    args.includes("--" + k) ? args[args.indexOf("--" + k) + 1] : d;
  const all = Object.keys(await load(file));
  const names = opt("only") ? opt("only").split(",") : all;
  const maps = opt("maps", "World,Europe").split(",");
  const [from, to] = opt("seeds", "1-4").split("-").map(Number);
  const seconds = Number(opt("seconds", 180));
  const base = {
    file,
    seconds,
    sample: Number(opt("sample", 15)),
    latency: Number(opt("latency", 2)),
  };
  const jobs = [];
  for (const map of maps)
    for (let seed = from; seed <= (to ?? from); seed++)
      if (opt("mode", "solo") === "arena")
        for (let rotate = 0; rotate < Math.min(names.length, Number(opt("rotations", names.length))); rotate++)
          jobs.push({ ...base, map, seed, names, rotate });
      else for (const n of names) jobs.push({ ...base, map, seed, names: [n] });
  const results = [], errors = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(Number(opt("jobs", 4)), jobs.length) }, () =>
      new Promise((resolve) => {
        const child = fork(fileURLToPath(import.meta.url), { stdio: "inherit" });
        child.on("message", (m) => {
          if (m.ok) results.push(m.ok);
          if (m.error) errors.push(m.error);
          if (next < jobs.length) child.send(jobs[next++]);
          else child.kill();
        });
        child.on("exit", resolve);
      }),
    ),
  );
  if (opt("out")) writeFileSync(opt("out"), JSON.stringify(results));
  const geo = (xs) => Math.exp(xs.reduce((a, x) => a + Math.log(Math.max(50, x)), 0) / xs.length);
  const by = new Map();
  for (const r of results)
    for (const s of r.seats) by.set(s.policy, [...(by.get(s.policy) ?? []), s.series]);
  const marks = [30, 60, 90, 120, 180, 240, 300].filter((s) => s <= seconds);
  const k = (n) => (n >= 1e4 ? Math.round(n / 1e3) + "k" : String(Math.round(n)));
  // sqrt(tiles * army), geometric mean over games and over the 120 s and end marks.
  const score = (ss) =>
    geo(ss.flatMap((s) => [s.find((p) => p.s === 120) ?? s.at(-1), s.at(-1)]).map((p) => Math.sqrt(p.tiles * p.army)));
  const rows = [...by].map(([name, ss]) => ({
    name,
    n: ss.length,
    at: marks.map((m) => {
      const pts = ss.map((s) => s.find((p) => p.s === m)).filter(Boolean);
      return pts.length ? `${k(geo(pts.map((p) => p.tiles)))}/${k(geo(pts.map((p) => p.army)))}` : "-";
    }),
    end: score(ss),
    worst: Math.min(...ss.map((s) => s.at(-1).tiles)),
    clicks: ss.reduce((a, s) => a + s.at(-1).clicks, 0) / ss.length,
    dead: ss.filter((s) => s.at(-1).tiles === 0).length,
  }));
  rows.sort((a, b) => b.end - a.end);
  console.log(`geomean tiles/army (home+attacking) at each time; ${results.length} games, ${errors.length} errors`);
  console.log(["policy".padEnd(26), "n", "score".padStart(7), ...marks.map((m) => (m + "s").padStart(11)), "worst".padStart(7), "clicks", "dead"].join(" "));
  for (const r of rows)
    console.log([r.name.padEnd(26), r.n, k(r.end).padStart(7), ...r.at.map((x) => x.padStart(11)), k(r.worst).padStart(7), String(Math.round(r.clicks)).padStart(6), r.dead].join(" "));
  for (const e of errors.slice(0, 5)) console.log("ERROR", e);
}
