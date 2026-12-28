// Wild-only controls. TLOG=file logs one line per second of state (for the ODE fit).
import { appendFileSync } from "node:fs";
export const wildOnly = (name, send) => () => {
  let gone = 0;
  return (v) => {
    const log = process.env.TLOG && v.t % 10 === 0;
    const wantsScan = log || send.wantsScan?.(v);
    if (log) {
      const w = v.wild, a = v.attacks.find((a) => a.target === "wild");
      appendFileSync(process.env.TLOG, JSON.stringify([name, v.seconds, v.tiles, Math.round(v.troops), Math.round(v.maxTroops), Math.round(a?.troops ?? 0), a?.border ?? 0, w.tiles, w.plains, w.highland, w.mountain, v.incoming.reduce((s, i) => s + i.troops, 0) | 0]) + "\n");
    }
    const x = send(v);
    if (!(x >= 1) || v.wild.tiles === 0) return null;
    return { attack: "wild", troops: x };
  };
};
export const every = (s, q, from = 0) => (v) => v.t >= from * 10 && (v.t - from * 10) % (s * 10) === 0 ? v.troops * q : 0;
export const hold = (f, s = 1) => (v) => v.t % (s * 10) === 0 ? v.troops - f * v.maxTroops : 0;
const save = (s, q) => (v) => v.t === s * 10 ? v.troops * q : 0;
export const controls = {
  r10_1s: every(1, 0.1),
  r20_5s: every(5, 0.2),
  r50_10s: every(10, 0.5),
  save20_60: save(20, 0.6),
  all_once: save(0, 1),
  hold30: hold(0.3),
};
export const policies = Object.fromEntries(Object.entries(controls).map(([k, f]) => [k, wildOnly(k, f)]));
