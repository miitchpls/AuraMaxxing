// Shared core for the economist experiments. One decision per second at most.
export const core = (o = {}) => {
  const p = {
    start: 0,          // seconds before the first click
    floor: 0.3,        // home fill kept when attacking free land
    tribeFloor: 0.25,  // home fill kept when attacking tribes
    wild: 10000,       // free-land attack is topped up to this size
    ratio: 0.25,       // free-land click
    over: 1.7,         // tribe attack size as a multiple of its troops
    small: false,      // hit the tribe with the smallest army first (else fewest troops per tile)
    many: 3,           // tribes attacked at once
    tribeFrom: 0,      // seconds before the first tribe attack
    cities: 99, cityFrom: 0, cityTiles: 0,
    ally: true,
    keepOne: false,    // leave the weakest neighbouring nation unallied, as the next target
    allyLate: false,   // ask nobody while free land or a tribe still touches the border
    allyOver: 0,       // only ask nations with more than this share of my troops
    war: 0,            // once no tribe is left to hit: attack a nation when a click of warMax covers war x its troops
    warFill: 0.5,      // home fill needed to start or feed a nation war
    warMax: 0.6,       // largest share of home troops sent to a war in one click
    defend: true,
    ...o,
  };
  return () => {
    const asked = new Map();
    const step = (x) => Math.ceil(x * 20) / 20;
    return (v) => {
      if (v.t % 10 || v.seconds < p.start) return null;
      const s = v.seconds, N = v.neighbors, out = v.attacks;
      if (v.cities < p.cities && s >= p.cityFrom && v.tiles >= p.cityTiles && v.gold >= v.cityCost) return { build: "City" };
      if (p.ally && !(p.allyLate && (v.wild.tiles || N.some((n) => n.type === "BOT")))) {
        const open = N.filter((n) => n.type === "NATION" && !n.allied).sort((a, b) => b.troops - a.troops);
        const n = (p.keepOne ? open.slice(0, -1) : open).find((n) => n.type === "NATION" && !n.allied && n.troops > v.troops * p.allyOver && s - (asked.get(n.id) ?? -99) >= 35 && !out.some((a) => a.target === n.id));
        if (n) { asked.set(n.id, s); return { ally: n.id }; }
      }
      if (p.defend) {
        const big = v.incoming.sort((a, b) => b.troops - a.troops)[0];
        if (big && big.troops > v.troops * 0.15 && N.some((n) => n.id === big.from && n.attackable)) {
          const r = step((big.troops * 1.05) / v.troops);
          if (r <= 0.6) return { attack: big.from, ratio: r };
        }
      }
      const spare = (f) => 1 - f / v.fill; // share of home troops above the floor
      const inWild = v.attacking("wild");
      if (v.wild.tiles && inWild < p.wild && spare(p.floor) >= 0.05)
        return { attack: "wild", ratio: Math.max(0.05, Math.floor(Math.min(p.ratio, spare(p.floor)) * 20) / 20) };
      if (s < p.tribeFrom) return null;
      const busy = out.filter((a) => a.target !== "wild");
      if (busy.length < p.many) {
        const c = N.filter((n) => n.attackable && !n.allied && !busy.some((a) => a.target === n.id) &&
            n.type === "BOT")
          .map((n) => ({ ...n, r: step((n.troops * p.over) / v.troops) }))
          .filter((n) => n.r <= spare(p.tribeFloor) && n.shared >= 3)
          .sort((a, b) => p.small ? a.troops - b.troops : a.troops / a.tiles - b.troops / b.tiles)[0];
        if (c) return { attack: c.id, ratio: Math.max(0.05, c.r) };
      }
      if (p.war && v.fill >= p.warFill) {
        const feed = busy.find((a) => N.some((n) => n.id === a.target && n.type === "NATION" && a.troops < n.troops * p.war));
        if (feed) return { attack: feed.target, ratio: 0.3 };
        const at = busy.some((a) => N.some((n) => n.id === a.target && n.type === "NATION"));
        const n = N.filter((n) => !at && n.type === "NATION" && n.attackable && !n.allied && n.shared >= 10 && n.troops * p.war <= v.troops * p.warMax)
          .sort((a, b) => a.troops / a.tiles - b.troops / b.tiles)[0];
        if (n) return { attack: n.id, ratio: step(Math.max(0.3, (n.troops * p.war) / v.troops)) };
      }
      return null;
    };
  };
};
