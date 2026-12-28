// Runs games on 3 workers. job = {map, seed, seconds, seats:[spec], bots?, nations?, only?}; result = per seat {second:[tiles,army,troops]}
import { fork } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
const me = fileURLToPath(import.meta.url), root = path.resolve(path.dirname(me), "../..");
if (process.send && process.argv[1] === me) {
  const { play } = await import("./dist/engine.mjs");
  const { make } = await import("./policies/optimizer-core.mjs");
  process.on("message", async (j) => {
    try {
      const r = await play({ root, sample: 5, ...j, players: j.seats.map((s, i) => ({ policy: "s" + i, make: make(s) })) });
      process.send({ ok: r.seats.map((s) => Object.fromEntries(s.series.map((p) => [p.s, [p.tiles, p.army, p.troops, p.clicks]]))) });
    } catch (e) { process.send({ error: e.message }); }
  });
  process.send({ ready: true });
}
/** Runs jobs in order until done or the deadline; onDone(index, result). Returns true if all ran. */
export const runJobs = async (jobs, onDone, deadline = Infinity) => {
  let next = 0, slow = 0, done = 0;
  await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, () => new Promise((res) => {
    const c = fork(me); let cur = -1, t = 0;
    c.on("message", (m) => {
      if (cur >= 0) { slow = Math.max(slow, Date.now() - t); if (m.error) console.log("ERR", m.error); done++; onDone(cur, m.ok ?? null); }
      if (next < jobs.length && Date.now() + slow < deadline) { cur = next++; t = Date.now(); c.send(jobs[cur]); } else c.kill();
    });
    c.on("exit", res);
  })));
  return done === jobs.length;
};
