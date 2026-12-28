const picks = {
  small: (n) => n.troops,
  thin: (n) => n.troops / n.tiles,
  wide: (n) => -n.shared,
  big: (n) => -n.tiles,
  // cheap in troops, long front: what falls soonest
  rich: (n) => -n.gold / n.troops,
  gold: (n) => -n.gold,
  fast: (n) => n.tiles / n.shared,
};
/**
 * start: first click (s). beat: seconds between decisions. home: keep this share of max at home.
 * wildCap: troops kept running into free land. k: attack size / tribe army. hunts: tribes at once.
 * order: land | tribes (who gets the surplus first). from: first second tribes may be hit.
 */
export const hunter = ({
  start = 0, beat = 1, home = 0.35, wildHome = home, wildCap = 10000, k = 1.7, kLow = 0.9,
  hunts = 2, order = "land", from = 0, pick = "small", city = true, topUp = true,
  nations = false, nationK = k, min = 0.05, extraAt = 9, nationFill = 0, homeLate = home, lateFrom = 60, perBeat = 2, partial = false,
} = {}) => () => {
  let lastCity = -99;
  return (v) => {
    if (v.seconds < start || (v.t - start * 10) % Math.round(beat * 10)) return null;
    const out = [];
    const keep = v.seconds < lateFrom ? home : homeLate;
    let left = v.troops;
    const click = (target, want, floor) => {
      if (out.length >= perBeat) return false;
      const spare = left - floor * v.maxTroops;
      const send = Math.min(want, spare);
      // 5% steps of the troops shown; a click in the same beat does not see the previous one
      const steps = want <= spare ? Math.ceil((want / v.troops) * 20 - 1e-6) : Math.floor((send / v.troops) * 20);
      const ratio = Math.min(20, steps) / 20;
      if (ratio < min) return false;
      out.push({ attack: target, ratio });
      left -= v.troops * ratio;
      return true;
    };
    if (city && v.gold >= v.cityCost && v.seconds - lastCity > 3) {
      lastCity = v.seconds;
      out.push({ build: "City" });
    }
    const land = () => {
      if (!v.wild.tiles) return;
      const now = v.attacking("wild");
      if (now < wildCap * 0.6) click("wild", wildCap - now, wildHome);
    };
    const tribes = () => {
      if (v.seconds < from) return;
      const near = v.neighbors.filter((n) => n.attackable && !n.allied && (n.type === "BOT" || (nations && n.type === "NATION")));
      let running = 0;
      for (const n of near) {
        const a = v.attacking(n.id);
        if (!a) continue;
        running++;
        if (topUp && a < n.troops * kLow) click(n.id, n.troops * (n.type === "BOT" ? k : nationK) - a, keep);
      }
      const spare = left - keep * v.maxTroops;
      const rank = (n) => (n.type === "BOT" ? 0 : 1);
      const free = near.filter((n) => !v.attacking(n.id)).sort((a, b) => rank(a) - rank(b) || picks[pick](a) - picks[pick](b));
      for (const n of free) {
        if (n.type !== "BOT" && left < nationFill * v.maxTroops) break;
        if (running >= hunts && left < extraAt * v.maxTroops) break;
        const kk = n.type === "BOT" ? k : nationK;
        const want = Math.max(n.troops * kk, 2000);
        if (n.troops * (partial ? kLow : kk) > spare) continue;
        if (click(n.id, want, keep)) running++;
        else break;
      }
    };
    if (order === "land") (land(), tribes());
    else (tribes(), land());
    return out;
  };
};
/** The reference: 20% every 2 s, free land first, then the thinnest tribe. */
export const metronome = (seconds = 2, ratio = 0.2, city = false) => () => (v) => {
  if (v.t % (seconds * 10)) return null;
  if (city && v.gold >= v.cityCost) return { build: "City" };
  if (v.wild.tiles) return { attack: "wild", ratio };
  const n = v.neighbors.filter((n) => n.attackable && !n.allied && n.type === "BOT").sort((a, b) => a.troops / a.tiles - b.troops / b.tiles)[0];
  return n && v.troops * ratio > n.troops * 0.5 ? { attack: n.id, ratio } : null;
};
/**
 * The same hunt with fixed ratios, one look every 3 s, at most one attack per look:
 * home under 35% of max -> wait. Tribe whose army is under half of a 50% click -> 50% on the thinnest one
 * (two running at most). Otherwise free land, 20%, if fewer than 6k are out there. Home over 60% -> a nation.
 */
export const simple = ({ beat = 3, floor = 0.35, ratio = 0.5, over = 2, nationFill = 0.6 } = {}) => () => (v) => {
  if (v.t % (beat * 10)) return null;
  const out = v.gold >= v.cityCost ? [{ build: "City" }] : [];
  if (v.wild.tiles && v.attacking("wild") < 6000 && v.fill > 0.2) return [...out, { attack: "wild", ratio: 0.2 }];
  if (v.fill < floor) return out;
  const near = v.neighbors.filter((n) => n.attackable && !n.allied);
  if (near.filter((n) => v.attacking(n.id)).length >= 2) return out;
  const prey = (type, over) => near.filter((n) => n.type === type && !v.attacking(n.id) && n.troops * over < v.troops * ratio).sort((a, b) => a.troops / a.tiles - b.troops / b.tiles)[0];
  const n = prey("BOT", over) ?? (v.fill > nationFill ? prey("NATION", 1.2) : undefined);
  return n ? [...out, { attack: n.id, ratio }] : out;
};
