// Wild-only expansion factorial. o: every (s), floor (fraction of max, or v => fraction), first (s),
// cap (v => max troops in flight), until (stop clicking after s), ratio (send a share instead of all above floor).
export const wild = (o) => () => {
  const p = { every: 2, floor: 0.3, first: 0, cap: null, until: Infinity, ratio: null, ...o };
  return (v) => {
    const dt = v.t - p.first * 10;
    if (dt < 0 || dt % Math.round(p.every * 10) || v.seconds > p.until) return null;
    const floor = typeof p.floor === "function" ? p.floor(v) : p.floor;
    let send = v.troops - floor * v.maxTroops;
    if (p.ratio) send = Math.min(send, v.troops * p.ratio);
    if (p.cap) send = Math.min(send, p.cap(v) - v.attacking("wild"));
    if (send < 200 || !v.wild.tiles) return null;
    return { attack: "wild", troops: Math.floor(send) };
  };
};
const ramp = (a, b, T) => (v) => a + (b - a) * Math.min(1, v.seconds / T);
const step = (a, b, T) => (v) => (v.seconds < T ? a : b);
export const satur = (k) => (v) => {
  const w = v.wild;
  return (k * (6600 * w.plains + 8000 * w.highland + 10000 * w.mountain)) / Math.max(1, w.tiles);
};
const flat = (n) => () => n;
export const policies = { idle: () => () => null };
for (const c of [0.5, 1, 2, 5, 10])
  for (const f of [0, 10, 20, 30, 42, 50]) policies[`c${c}_f${f}`] = wild({ every: c, floor: f / 100 });
for (const d of [5, 10, 20, 40]) {
  policies[`first${d}_f0`] = wild({ first: d, floor: 0 });
  policies[`first${d}_f30`] = wild({ first: d, floor: 0.3 });
  policies[`single_at${d}`] = wild({ first: d, floor: 0, until: d });
}
Object.assign(policies, {
  single_at0: wild({ floor: 0, until: 0 }),
  burst_every20: wild({ every: 20, floor: 0 }),
  burst_every30: wild({ every: 30, floor: 0 }),
  rise0to50_60s: wild({ floor: ramp(0, 0.5, 60) }),
  rise10to42_30s: wild({ floor: ramp(0.1, 0.42, 30) }),
  fall50to0_60s: wild({ floor: ramp(0.5, 0, 60) }),
  fall42to10_30s: wild({ floor: ramp(0.42, 0.1, 30) }),
  early0_20s_then42: wild({ floor: step(0, 0.42, 20) }),
  early0_40s_then_stop: wild({ floor: 0, until: 40 }),
  early42_20s_then0: wild({ floor: step(0.42, 0, 20) }),
  cap0_5sat: wild({ every: 1, floor: 0, cap: satur(0.5) }),
  cap1sat: wild({ every: 1, floor: 0, cap: satur(1) }),
  cap2sat: wild({ every: 1, floor: 0, cap: satur(2) }),
  cap4sat: wild({ every: 1, floor: 0, cap: satur(4) }),
  cap1sat_f30: wild({ every: 1, floor: 0.3, cap: satur(1) }),
  cap2sat_f30: wild({ every: 1, floor: 0.3, cap: satur(2) }),
  cap2sat_f20: wild({ every: 1, floor: 0.2, cap: satur(2) }),
  tiny3pct_0_5s: wild({ every: 0.5, floor: 0, ratio: 0.03 }),
  tiny5pct_1s: wild({ every: 1, floor: 0, ratio: 0.05 }),
  tiny10pct_1s: wild({ every: 1, floor: 0, ratio: 0.1 }),
  tiny1pct_0_5s: wild({ every: 0.5, floor: 0, ratio: 0.01 }),
  pct25_5s: wild({ every: 5, floor: 0, ratio: 0.25 }),
});
for (const f of [5, 12, 15, 25]) policies[`c2_f${f}`] = wild({ floor: f / 100 });
for (const d of [5, 10, 20]) policies[`first${d}_f15`] = wild({ first: d, floor: 0.15 });
Object.assign(policies, {
  rise5to25_30s: wild({ floor: ramp(0.05, 0.25, 30) }),
  rise10to20_30s: wild({ floor: ramp(0.1, 0.2, 30) }),
  fall25to5_30s: wild({ floor: ramp(0.25, 0.05, 30) }),
  fall20to10_30s: wild({ floor: ramp(0.2, 0.1, 30) }),
  cap2sat_f15: wild({ every: 1, floor: 0.15, cap: satur(2) }),
  cap1sat_f15: wild({ every: 1, floor: 0.15, cap: satur(1) }),
  cap4sat_f15: wild({ every: 1, floor: 0.15, cap: satur(4) }),
  pct25_5s_f15: wild({ every: 5, floor: 0.15, ratio: 0.25 }),
  pct50_3s_f15: wild({ every: 3, floor: 0.15, ratio: 0.5 }),
});
for (const c of [0.5, 5, 10]) policies[`c${c}_f15`] = wild({ every: c, floor: 0.15 });
