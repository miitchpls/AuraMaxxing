// THE METRONOME: a fixed beat gated by a reserve floor. On each beat, if the troop bar is
// above FLOOR of max, send RATIO to free land; once there is none, to the softest tribe the
// click can overwhelm; past 60% full with nothing soft left, to the thinnest nation.
const target = (v, send) => {
  if (v.wild.tiles > 0) return "wild";
  const thin = (a, b) => a.troops / a.tiles - b.troops / b.tiles;
  const open = v.neighbors.filter((n) => n.attackable && !n.allied).sort(thin);
  const tribe = open.find((n) => n.type === "BOT" && send + v.attacking(n.id) > n.troops * 0.5);
  return (tribe ?? (v.fill < 0.6 ? undefined : open[0]))?.id;
};
const strike = (v, ratio, floor) => {
  if (v.fill <= floor) return null;
  const id = target(v, v.troops * ratio);
  return id === undefined ? null : { attack: id, ratio };
};
const steady = (seconds, ratio, floor) => () => (v) =>
  v.t % (seconds * 10) ? null : strike(v, ratio, floor);
// Human hands: gap 2-6 s, ratio 25-45%, floor misread by +-8 points.
const sloppy = () => {
  let next = 0, x = 7;
  const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  return (v) => {
    if (v.t < next) return null;
    next = v.t + 20 + Math.round(rnd() * 40);
    return strike(v, 0.25 + 0.05 * Math.round(rnd() * 4), 0.22 + rnd() * 0.16);
  };
};
// Every 5 s: a city if affordable, and an alliance request to the strongest bordering nation
// we are not fighting (each nation asked at most every 30 s).
const withAlliesAndCities = (make) => () => {
  const act = make(), asked = {};
  return (v) => {
    const out = [act(v)];
    if (v.t % 50 === 25) {
      if (v.gold >= v.cityCost) out.push({ build: "City" });
      const n = v.neighbors
        .filter((n) => n.type === "NATION" && !n.allied && !v.attacking(n.id) && v.t - (asked[n.id] ?? -999) > 300)
        .sort((a, b) => b.troops - a.troops)[0];
      if (n) {
        asked[n.id] = v.t;
        out.push({ ally: n.id });
      }
    }
    return out.filter(Boolean);
  };
};
const m = (i, r, f) => withAlliesAndCities(steady(i, r, f));
export const policies = {
  g4_35_30: m(4, 0.35, 0.3),
  g4_35_0: m(4, 0.35, 0),
  g4_35_50: m(4, 0.35, 0.5),
  g1_10_30: m(1, 0.1, 0.3),
  g2_20_30: m(2, 0.2, 0.3),
  g2_50_40: m(2, 0.5, 0.4),
  g8_35_30: m(8, 0.35, 0.3),
  g15_60_0: m(15, 0.6, 0),
};
