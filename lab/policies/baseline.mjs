// A policy factory returns (view) => action(s); view is documented in lab/engine.ts.
const land = (v, ratio, reserve = 0) =>
  v.wild.tiles > 0 && v.fill > reserve ? { attack: "wild", ratio } : null;
const weakest = (v) =>
  v.neighbors
    .filter((n) => n.attackable && !n.allied && n.type === "BOT")
    .sort((a, b) => a.troops / a.tiles - b.troops / b.tiles)[0];
const every = (seconds, ratio, { reserve = 0, first = 0 } = {}) => () => (v) => {
  if (v.t < first * 10 || (v.t - first * 10) % (seconds * 10)) return null;
  const a = land(v, ratio, reserve);
  if (a) return a;
  const n = weakest(v);
  return n && v.troops * ratio > n.troops * 0.5 ? { attack: n.id, ratio } : null;
};
export const policies = {
  idle: () => () => null,
  constant20_every5: every(5, 0.2),
  constant20_every2: every(2, 0.2),
  constant10_every1: every(1, 0.1),
  constant50_every10: every(10, 0.5),
  save20_then60: every(10, 0.6, { first: 20 }),
  save40_then60: every(10, 0.6, { first: 40 }),
  reserve40_every2: every(2, 0.25, { reserve: 0.4 }),
};
