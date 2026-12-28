// Pure metronome: every I seconds, if fill > floor, send R% to free land, else to the
// softest tribe the click can overwhelm.
const target = (v, send) => {
  if (v.wild.tiles > 0) return "wild";
  const n = v.neighbors
    .filter((n) => n.attackable && !n.allied && n.type === "BOT" && send + v.attacking(n.id) > n.troops * 0.5)
    .sort((a, b) => a.troops / a.tiles - b.troops / b.tiles)[0];
  if (n) return n.id;
  // Nobody soft left: past 60% full the troops are idle, so lean on the thinnest nation.
  if (v.fill < 0.6) return undefined;
  return v.neighbors
    .filter((n) => n.attackable && !n.allied)
    .sort((a, b) => a.troops / a.tiles - b.troops / b.tiles)[0]?.id;
};
export const beat = (I, R, floor = 0) => () => (v) => {
  if (v.t % Math.round(I * 10) || v.fill <= floor) return null;
  const id = target(v, v.troops * R);
  return id === undefined ? null : { attack: id, ratio: R };
};
const p = {};
for (const I of [0.5, 1, 2, 4, 8, 12, 15])
  for (const R of [5, 10, 20, 25, 35, 50, 60])
    for (const F of [0, 20, 30, 40, 50, 60]) p[`i${I}_r${R}_f${F}`] = beat(I, R / 100, F / 100);
export const policies = p;
