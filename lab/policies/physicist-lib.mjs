// Attack ratio as a human sets it: 5% steps, rounded up.
const step = (x) => Math.min(1, Math.max(0.05, Math.ceil(x * 20 - 1e-9) / 20));
const costPerTile = (n, a) => 56 * Math.min(2, Math.max(0.6, n.troops / a)) * (0.463 + 0.0039 * (n.troops / n.tiles));
export const physicist = (o = {}) => () => {
  const p = { first: 0.2, start: 0, period: 2, lo: 0.25, q: 0.2, bots: "always", mult: 1.7, botFloor: 0.1, city: true, early: 0, natFill: 9, natFloor: 0.3, natMult: 1.3, ally: false, maxCost: 60, ...o };
  const asked = new Set();
  let opened = false;
  return (v) => {
    if (process.env.TRACE && v.t % 100 === 0) {
      const nb = v.neighbors;
      process.stderr.write(`${v.seconds}s N${v.tiles} T${Math.round(v.troops / 1e3)}k/${Math.round(v.maxTroops / 1e3)}k out ${v.attacks.map((a) => a.target.slice(0, 4) + ":" + Math.round(a.troops / 1e3) + "k/b" + a.border)} wild${v.wild.tiles} gold${Math.round(v.gold / 1e3)}k c${v.cities} in${v.incoming.map((i) => Math.round(i.troops / 1e3) + "k")} nb ${nb.map((n) => n.type[0] + n.tiles + "/" + Math.round(n.troops / 1e3) + "k" + (n.allied ? "A" : ""))}\n`);
    }
    if (v.seconds < p.start) return null;
    if (!opened) { opened = true; return { attack: "wild", ratio: p.first }; }
    const tick = v.t % (p.period * 10);
    if (p.city && v.t % 10 === 5 && v.gold >= v.cityCost) return { build: "City" };
    if (p.ally && v.t % 20 === 15) {
      const n = v.neighbors.find((n) => n.type !== "BOT" && !n.allied && !asked.has(n.id + Math.floor(v.seconds / 60)));
      if (n) { asked.add(n.id + Math.floor(v.seconds / 60)); return { ally: n.id }; }
    }
    if (tick === (p.period * 5) && p.bots !== "never") {
      const spare = (n) => v.troops - (n.tiles < 100 ? 0.05 : n.type === "BOT" ? p.botFloor : p.natFloor) * v.maxTroops;
      const smallOnly = p.bots === "after" && v.wild.tiles;
      const n = v.neighbors
        .filter((n) => (!smallOnly || n.tiles < 100) && n.attackable && !n.allied && (n.type === "BOT" || v.fill > p.natFill) && !v.attacking(n.id))
        .map((n) => ({ ...n, need: n.tiles < 100 ? Math.max(1500, n.troops * 0.3) : Math.max(n.troops * (n.type === "BOT" ? p.mult : p.natMult), Math.min(n.tiles * 20, v.troops * 0.5)) }))
        .filter((n) => n.need <= spare(n) && (n.tiles < 100 || costPerTile(n, n.need) <= p.maxCost))
        .sort((a, b) => p.weakest ? a.troops - b.troops : a.troops / a.tiles - b.troops / b.tiles)[0];
      if (n) return { attack: n.id, ratio: step(n.need / v.troops) };
    }
    const lo = v.seconds < p.early ? 0.2 : p.lo;
    if (tick === 0 && v.fill > lo && v.wild.tiles) return { attack: "wild", ratio: p.q };
    return null;
  };
};
