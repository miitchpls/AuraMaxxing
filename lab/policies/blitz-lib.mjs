// first: seconds of the first click, r1: its ratio
// every/r/reserve: later land clicks, only while home fill > reserve and the running attack is under `top`
// tribe: 'early' = hit tribes whenever cheap, 'late' = only when no free land touches us
// fight: from this second hit tribes even if free land is left; nat/natfrom: nations too
// mult: tribe attack must be mult x tribe troops; tr: max tribe ratio; tres: fill that must remain
export const blitz = (o) => () => {
  const p = { first: 0, r1: 0.35, every: 2, r: 0.2, reserve: 0, top: Infinity, tribe: "early", mult: 1.7, tr: 0.4, tres: 0, tevery: 1, city: true, tfrom: 0, max: 1, late: null, nat: false, natfrom: 60, fight: 0, pick: "density", ...o };
  let lastLand = -1e9, opened = false, lastTribe = -1e9;
  return (v) => {
    if (v.t < p.first * 10 || v.t % 5) return null;
    if (p.late && v.seconds >= p.late.at) Object.assign(p, p.late);
    if (!opened) { opened = true; lastLand = v.t; return p.r1 ? { attack: "wild", ratio: p.r1 } : null; }
    if (p.city && v.t % 10 === 0 && v.gold >= v.cityCost) return { build: "City" };
    const landTurn = v.t - lastLand >= p.every * 10;
    const tribeTurn = v.t - lastTribe >= p.tevery * 10 && v.seconds >= p.tfrom;
    if (!landTurn && !tribeTurn) return null;
    const wild = v.wild.tiles > 0;
    if (tribeTurn && (p.tribe === "early" || !wild || v.seconds >= p.fight && p.fight)) {
      const out = v.attacks;
      if (out.filter((a) => a.target !== "wild").length < p.max) {
        const n = v.neighbors
          .filter((n) => (n.type === "BOT" || (p.nat && v.seconds >= p.natfrom)) && n.attackable && !n.allied && n.shared >= 3 && !out.some((a) => a.target === n.id))
          .sort((a, b) => p.pick === "density" ? a.troops / a.tiles - b.troops / b.tiles : a.troops - b.troops)
          .find((n) => n.troops * p.mult <= v.troops * p.tr && v.fill * (1 - (n.troops * p.mult) / v.troops) >= p.tres);
        if (n) {
          lastTribe = v.t;
          return { attack: n.id, ratio: Math.max(0.05, Math.ceil(((n.troops * p.mult) / v.troops) * 20) / 20) };
        }
      }
    }
    if (landTurn && wild && v.fill > p.reserve && v.attacking("wild") < p.top) {
      lastLand = v.t;
      return { attack: "wild", ratio: p.r };
    }
    return null;
  };
};
