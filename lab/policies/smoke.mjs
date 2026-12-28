const base = (city) => () => (v) => {
  if (city && v.gold >= v.cityCost && v.t % 10 === 0) return { build: "City" };
  if (v.t % 20) return null;
  if (v.wild.tiles) return { attack: "wild", ratio: 0.2 };
  const n = v.neighbors.filter((n) => n.attackable && !n.allied && n.type === "BOT").sort((a, b) => a.troops - b.troops)[0];
  return n ? { attack: n.id, ratio: 0.3 } : null;
};
export const policies = { nocity: base(false), city: base(true) };
