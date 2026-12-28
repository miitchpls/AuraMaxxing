// Free land this player can still win: every free tile we reach no later than any rival
// (simultaneous flood from all fronts through free land). Returns tiles and their troop cost.
const COST = [16, 20, 24];
export const winnable = (v, limit = 40000) => {
  const g = v.game, me = v.me, mine = me.smallID();
  const free = (t) => g.isLand(t) && !g.isImpassable(t) && !g.hasOwner(t);
  const comp = new Set();
  let front = [];
  me.borderTiles().forEach((b) => {
    for (const n of g.neighbors(b)) if (!comp.has(n) && free(n)) { comp.add(n); front.push(n); }
  });
  const ours = [...front];
  while (front.length && comp.size < limit) {
    const next = [];
    for (const t of front) for (const n of g.neighbors(t)) if (!comp.has(n) && free(n)) { comp.add(n); next.push(n); }
    front = next;
  }
  // 1 = ours, 2 = a rival's; ties go to us.
  const claim = new Map(ours.map((t) => [t, 1]));
  let wave = [...ours];
  for (const t of comp)
    if (!claim.has(t) && g.neighbors(t).some((n) => g.hasOwner(n) && g.ownerID(n) !== mine)) { claim.set(t, 2); wave.push(t); }
  while (wave.length) {
    const next = [];
    for (const t of wave) for (const n of g.neighbors(t)) if (comp.has(n) && !claim.has(n)) { claim.set(n, claim.get(t)); next.push(n); }
    wave = next;
  }
  const type = (t) => { const m = g.magnitude(t); return m < 10 ? 0 : m < 20 ? 1 : 2; };
  let tiles = 0, cost = 0, all = 0;
  for (const t of comp) { const k = COST[type(t)]; all += k; if (claim.get(t) === 1) { tiles++; cost += k; } }
  return { tiles, cost, component: comp.size, componentCost: all };
};
