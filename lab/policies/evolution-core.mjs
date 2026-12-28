// One parameterised human-playable opening. Every number in GENES is a rule a person can follow.
export const GENES = {
  first: [0, 2, 5, 8, 12, 18, 25], // second of the first click
  r0: [0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8], // its ratio
  T1: [20, 30, 45, 60, 80], // end of the early phase
  cad: [1, 2, 3, 5, 8], // seconds between decisions
  er: [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5], // early wild ratio
  lr: [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5], // late wild ratio
  em: [1000, 2000, 4000, 7000, 10000, 20000, 1e9], // early: click only if running wild attack is below
  lm: [1000, 2000, 4000, 7000, 10000, 20000, 1e9],
  ef: [0, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5], // early reserve floor (troops/max)
  lf: [0, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5],
  tb: [0, 15, 30, 45, 60, 80, 110], // tribes from this second
  tm: [0.6, 0.8, 1, 1.3, 1.7, 2.5], // attack size / tribe army
  tcap: [0.2, 0.3, 0.4, 0.5, 0.7, 0.9], // skip tribe if it would need more than this ratio
  tk: [1, 2, 3, 5, 8], // simultaneous tribes
  tf: [0, 0.1, 0.2, 0.3, 0.4, 0.5], // reserve floor to start a tribe
  tch: ["density", "troops", "shared", "tiles", "gold"],
  order: ["tribe", "wild"], // which gets the click when both apply
  city: [0, 1, 2, 9], // cities to buy as soon as affordable
  nt: [999, 60, 90, 120], // nations/humans from this second
  nm: [1, 1.3, 1.7], // attack size / their army
};
const key = {
  density: (n) => n.troops / n.tiles,
  troops: (n) => n.troops,
  shared: (n) => -n.shared,
  tiles: (n) => -n.tiles,
  gold: (n) => -n.gold,
};
export const make = (g) => () => {
  let opened = false;
  return (v) => {
    if (v.t < g.first * 10) return null;
    if (!opened) {
      opened = true;
      return { attack: "wild", ratio: g.r0 };
    }
    if ((v.t - g.first * 10) % (g.cad * 10)) return null;
    const acts = [];
    if (v.cities < g.city && v.gold >= v.cityCost) acts.push({ build: "City" });
    const early = v.seconds < g.T1;
    const wild = () =>
      v.wild.tiles > 0 &&
      v.fill > (early ? g.ef : g.lf) &&
      v.attacking("wild") < (early ? g.em : g.lm)
        ? { attack: "wild", ratio: early ? g.er : g.lr }
        : null;
    const hit = (types, mult) => {
      const out = new Set(v.attacks.map((a) => a.target).filter((t) => t !== "wild"));
      if (out.size >= g.tk || v.fill <= g.tf) return null;
      for (const n of v.neighbors
        .filter((n) => n.attackable && !n.allied && types.includes(n.type) && !out.has(n.id))
        .sort((a, b) => key[g.tch](a) - key[g.tch](b))) {
        const ratio = Math.ceil(((n.troops * mult) / v.troops) * 20) / 20;
        if (ratio <= g.tcap) return { attack: n.id, ratio: Math.max(0.05, ratio) };
      }
      return null;
    };
    const tribe = () =>
      (v.seconds >= g.tb && hit(["BOT"], g.tm)) ||
      (v.seconds >= g.nt && hit(["NATION", "HUMAN"], g.nm)) ||
      null;
    const a = g.order === "tribe" ? (tribe() ?? wild()) : (wild() ?? tribe());
    if (a) acts.push(a);
    return acts;
  };
};
