import { policies as p } from "./blitz-s4.mjs";
const wrap = (f, name) => () => {
  const g = f(); let wildEnd = null; const log = [];
  return (v) => {
    const a = g(v);
    if (v.t % 50 === 0 && v.t <= 1000) log.push(`${v.seconds}s:wild${v.wild.tiles} fill${v.fill.toFixed(2)}`);
    if (a && a.attack) { const n = v.neighbors.find((n) => n.id === a.attack); log.push(`${v.seconds} ${n ? n.type + ":" + n.tiles + "t/" + Math.round(n.troops / 1e3) + "k" : "wild"}@${a.ratio}`); }
    if (a && a.build) log.push(`${v.seconds} CITY`);
    if (v.t === 1799) process.stderr.write(`\n### ${name}\n${log.join(" | ")}\n`);
    return a;
  };
};
export const policies = { steady30: wrap(p.steady30, "steady30") };
