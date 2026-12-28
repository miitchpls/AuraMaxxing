// Minimal serialisable CMA-ES (maximises).
export const rng = (s) => () => { s.s = (s.s + 0x6d2b79f5) | 0; let t = Math.imul(s.s ^ (s.s >>> 15), 1 | s.s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const eig = (A) => { // Jacobi
  const n = A.length, a = A.map((r) => [...r]), V = a.map((_, i) => a.map((_, j) => +(i === j)));
  for (let sw = 0; sw < 30; sw++) for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
    if (Math.abs(a[p][q]) < 1e-14) continue;
    const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = (Math.sign(th) || 1) / (Math.abs(th) + Math.hypot(th, 1)), c = 1 / Math.hypot(t, 1), s = t * c;
    for (let k = 0; k < n; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
    for (let k = 0; k < n; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
    for (let k = 0; k < n; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - s * y; V[k][q] = s * x + c * y; }
  }
  return { V, d: a.map((r, i) => Math.sqrt(Math.max(1e-12, r[i]))) };
};
export const init = (m, sigma, seed) => ({ m: [...m], sigma, C: m.map((_, i) => m.map((_, j) => +(i === j))), ps: m.map(() => 0), pc: m.map(() => 0), g: 0, r: { s: seed } });
export const ask = (S, lam) => {
  const n = S.m.length, r = rng(S.r), { V, d } = eig(S.C);
  return Array.from({ length: lam }, () => {
    const z = S.m.map(() => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()));
    return S.m.map((m, i) => { let y = 0; for (let k = 0; k < n; k++) y += V[i][k] * d[k] * z[k]; return m + S.sigma * y; });
  });
};
export const tell = (S, xs, f) => {
  const n = S.m.length, lam = xs.length, mu = lam >> 1, order = f.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  let w = Array.from({ length: mu }, (_, i) => Math.log(mu + 0.5) - Math.log(i + 1)); const sw = w.reduce((a, b) => a + b); w = w.map((x) => x / sw);
  const me = 1 / w.reduce((a, x) => a + x * x, 0), cc = (4 + me / n) / (n + 4 + (2 * me) / n), cs = (me + 2) / (n + me + 5);
  const c1 = 2 / ((n + 1.3) ** 2 + me), cmu = Math.min(1 - c1, (2 * (me - 2 + 1 / me)) / ((n + 2) ** 2 + me)), ds = 1 + 2 * Math.max(0, Math.sqrt((me - 1) / (n + 1)) - 1) + cs;
  const { V, d } = eig(S.C), old = S.m, ys = w.map((_, k) => xs[order[k]].map((x, i) => (x - old[i]) / S.sigma));
  const y = old.map((_, i) => w.reduce((a, wk, k) => a + wk * ys[k][i], 0));
  S.m = old.map((m, i) => m + S.sigma * y[i]);
  const Vy = d.map((dk, k) => y.reduce((a, yi, i) => a + V[i][k] * yi, 0) / dk), cy = y.map((_, i) => Vy.reduce((a, q, k) => a + V[i][k] * q, 0));
  S.ps = S.ps.map((p, i) => (1 - cs) * p + Math.sqrt(cs * (2 - cs) * me) * cy[i]);
  S.g++;
  const pn = Math.hypot(...S.ps), chi = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n)), hs = pn / Math.sqrt(1 - (1 - cs) ** (2 * S.g)) < (1.4 + 2 / (n + 1)) * chi ? 1 : 0;
  S.pc = S.pc.map((p, i) => (1 - cc) * p + hs * Math.sqrt(cc * (2 - cc) * me) * y[i]);
  S.C = S.C.map((r, i) => r.map((c, j) => (1 - c1 - cmu) * c + c1 * (S.pc[i] * S.pc[j] + (1 - hs) * cc * (2 - cc) * c) + cmu * w.reduce((a, wk, k) => a + wk * ys[k][i] * ys[k][j], 0)));
  S.sigma = Math.min(0.5, S.sigma * Math.exp((cs / ds) * (pn / chi - 1)));
};
