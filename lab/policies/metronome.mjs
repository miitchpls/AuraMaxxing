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
export const policies = {
  beat4s_35pct_floor30: steady(4, 0.35, 0.3),
  beat4s_35pct_floor30_ally_city: withAlliesAndCities(steady(4, 0.35, 0.3)),
  sloppy_beat_floor30_ally_city: withAlliesAndCities(sloppy),
};
