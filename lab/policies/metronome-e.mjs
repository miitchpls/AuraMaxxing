import { beat, policies as p } from "./metronome-sweep.mjs";
// + every 5 s ask the biggest not-yet-allied nation on the border (not one we are attacking) for an alliance.
const ally = (make) => () => {
  const act = make(), asked = {};
  return (v) => {
    const a = act(v);
    if (v.t % 50 !== 25) return a;
    const n = v.neighbors
      .filter((n) => n.type === "NATION" && !n.allied && !v.attacking(n.id) && v.t - (asked[n.id] ?? -999) > 300)
      .sort((a, b) => b.troops - a.troops)[0];
    if (!n) return a;
    asked[n.id] = v.t;
    return [a, { ally: n.id }].flat().filter(Boolean);
  };
};
// Sloppy hands: gap 2-6 s, ratio 25-45 %, floor misread by +-8 points.
const sloppy = () => {
  let next = 0, x = 7;
  const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  return (v) => {
    if (v.t < next) return null;
    next = v.t + 20 + Math.round(rnd() * 40);
    return beat(0.1, 0.25 + 0.05 * Math.round(rnd() * 4), 0.22 + rnd() * 0.16)()(v);
  };
};
export const policies = {
  i4_r35_f30: p.i4_r35_f30,
  i2_r50_f40: p.i2_r50_f40,
  i1_r20_f30: p.i1_r20_f30,
  i8_r50_f30: p.i8_r50_f30,
  i2_r25_f30: beat(2, 0.25, 0.3),
  sloppy,
  i4_r35_f30_ally: ally(p.i4_r35_f30),
  i2_r50_f40_ally: ally(p.i2_r50_f40),
};
