// Wild-only expansion policies. A spec is {k:"hold",h} | {k:"marg",C} | {k:"rich",p:[...]}.
export const KNOTS = [0, 4, 8, 13, 20, 30, 60]; // seconds
// name, low, high, start, log-scaled. Reserve = lerp(h0..h6, t) + b*ln(N/1000), as fraction of max troops.
export const DIMS = [
  ...KNOTS.map((s) => [`h${s}`, -0.1, 0.8, 0.25]),
  ["b", -0.15, 0.15, 0],
  ["spend", 0.1, 1, 0.8],
  ["cap", 2e3, 3e5, 4e4, 1], // in-flight cap at 1000 tiles
  ["capg", -0.5, 1.5, 0.3], // cap * (N/1000)^capg
  ["cad", 0.5, 5, 1, 1], // seconds between clicks
  ["t0", 0, 8, 1], // second of first click
  ["r0", 0.02, 0.95, 0.3], // its ratio
  ["w", -0.15, 0.15, 0], // reserve += w * ln(free border / sqrt(tiles)): how open the surroundings are
];
export const decode = (u) =>
  DIMS.slice(0, u.length).map(([, lo, hi, , lg], i) => {
    let x = Math.abs(u[i] % 2); // reflect into [0,1]
    if (x > 1) x = 2 - x;
    return lg ? lo * (hi / lo) ** x : lo + (hi - lo) * x;
  });
export const start = DIMS.map(([, lo, hi, s, lg]) => (lg ? Math.log(s / lo) / Math.log(hi / lo) : (s - lo) / (hi - lo)));
const lerp = (h, t) => {
  let i = 0;
  while (i < KNOTS.length - 2 && t > KNOTS[i + 1]) i++;
  const f = Math.min(1, (t - KNOTS[i]) / (KNOTS[i + 1] - KNOTS[i]));
  return h[i] + f * (h[i + 1] - h[i]);
};
/** T* where dg/dT = dg/dM * M'(N) / C */
export const marginal = (N, C) => {
  const M = 2 * (N ** 0.6 * 1000 + 50000), dM = 1200 * N ** -0.4;
  let lo = 1, hi = M;
  for (let i = 0; i < 40; i++) {
    const T = (lo + hi) / 2, u = 10 + T ** 0.73 / 4;
    if (0.1825 * T ** -0.27 * (1 - T / M) - u / M > (u * T) / M / M * (dM / C)) lo = T;
    else hi = T;
  }
  return lo;
};
const every = (cad, reserve) => () => (v) => {
  if (v.t % cad) return null;
  const x = v.troops - reserve(v);
  return x > 200 && v.wild.tiles ? { attack: "wild", troops: x } : null;
};
export const make = (s) => {
  if (s.k === "hold") return every(s.cad ?? 10, (v) => s.h * v.maxTroops);
  if (s.k === "marg") return every(s.cad ?? 10, (v) => marginal(v.tiles, s.C) * (s.x ?? 1));
  const [b, spend, cap, capg, cad, t0, r0, w = 0] = s.p.slice(KNOTS.length);
  const first = Math.round(t0 * 10), step = Math.max(5, Math.round(cad * 10));
  return () => (v) => {
    if (v.t < first || (v.t - first) % step) return null;
    if (v.t === first) return { attack: "wild", ratio: r0 };
    const h = Math.min(0.95, Math.max(0, lerp(s.p, v.seconds) + b * Math.log(v.tiles / 1000) + (w && w * Math.log((v.wild.tiles + 1) / Math.sqrt(v.tiles)))));
    const x = Math.min(
      (v.troops - h * v.maxTroops) * spend,
      cap * (v.tiles / 1000) ** capg - v.attacking("wild"),
    );
    return x > 200 && v.wild.tiles ? { attack: "wild", troops: x } : null;
  };
};
