// Shared machine: every banker policy differs only in how long / how full it saves.
const step5 = (r) => Math.floor(r * 20 + 1e-6) / 20;

/**
 * saveS    seconds with no click at all
 * saveFill first click waits until troops/max reaches this (whichever of the two is later)
 * open     ratio of the first click (null = follow the pump)
 * hi, lo   pump: when troops/max >= hi send land down to lo. hi close to lo = steady flow
 * cap      do not feed the land attack while it already holds this many troops
 * tribeR   attack stack wanted per defender troop
 * tlo      troops/max kept home when attacking tribes
 * thi      burst: after dropping to tlo, no player attack until troops/max is back at thi (0 = off)
 * early    replaces tlo during the first earlyS seconds
 * push     above this troops/max the bank is full: accept stacks of only pushR per defender troop
 * nations  attack stack wanted per defender troop of a nation (0 = never attack nations)
 * snipe    stack per defender troop used on tribes under 100 tiles, which fall whole to one lost tile
 */
export const banker =
  ({ saveS = 0, saveFill = 0, open = null, hi = 0.3, lo = 0.2, cap = Infinity,
     every = 1, tribeR = 1.7, tlo = 0.15, thi = 0, early = tlo, earlyS = 30, push = 0, pushR = 0.8, tribesWithLand = true, nations = 0, snipe = 0, city = true, max = 0.95 } = {}) =>
  () => {
    let opened = false, bursting = true;
    return (v) => {
      if (v.t % 10) return null;
      if (city && v.gold >= v.cityCost) return { build: "City" };
      if (!opened) {
        if (v.seconds < saveS || v.fill < saveFill) return null;
        opened = true;
        if (open) return { attack: "wild", ratio: open };
      }
      if (v.seconds % every) return null;
      const wild = v.wild.tiles > 0;
      if (wild && v.fill >= hi && v.attacking("wild") < cap) {
        const ratio = Math.min(max, step5(1 - lo / v.fill));
        if (ratio >= 0.05) return { attack: "wild", ratio };
      }
      if (wild && !tribesWithLand) return null;
      const floor = v.seconds < earlyS ? early : tlo;
      const spare = v.troops - floor * v.maxTroops;
      if (thi) {
        if (v.fill >= thi) bursting = true;
        else if (v.fill < tlo + 0.05) bursting = false;
        if (!bursting) return null;
      }
      const full = push && v.fill >= push && !v.attacks.length;
      const want = (n) =>
        full && !(n.troops * (n.type === "NATION" ? nations : tribeR) <= spare) ? pushR :
        n.type === "NATION" ? nations : snipe && n.tiles < 90 ? snipe : tribeR;
      const n = v.neighbors
        .filter((n) => n.type === "BOT" || (nations && n.type === "NATION" && !wild))
        .filter((n) => n.attackable && !n.allied && !v.attacking(n.id))
        .filter((n) => n.troops * want(n) <= spare)
        .sort((a, b) => a.troops / a.tiles / (want(a) === snipe ? 100 : 1) - b.troops / b.tiles / (want(b) === snipe ? 100 : 1))[0];
      if (!n) return null;
      return { attack: n.id, ratio: Math.min(max, Math.max(0.05, Math.ceil((n.troops * want(n) * 20) / v.troops) / 20)) };
    };
  };
