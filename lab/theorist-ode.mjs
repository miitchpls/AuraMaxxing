// node lab/theorist-ode.mjs : wild-only expansion model + brute-force optimal control.
// State T home, A in the attack, N tiles; engine rules of Config/EngineConfig per tick.
// free land: cap(t) tiles are ever reachable for us; cap falls while rivals eat (race).
export const c = 17.5, tc = 18, K = 3; // plains/highland mix; front = K*sqrt(N) (measured)
export const M = (n) => 2 * (n ** 0.6 * 1000 + 50000);
export const g = (T, m) => Math.min(m - T, (10 + T ** 0.73 / 4) * (1 - T / m));
export const singular = (N, cost = c) => 1.46 / (1.73 + Math.sqrt(1.73 ** 2 + 2.92 * ((1200 * N ** -0.4) / cost)));
// policy(t, T, A, N, M) -> troops to send, called every tick.
export const sim = (policy, cap, secs, trace) => {
  let T = 25000, A = 0, N = 52, gone = null;
  for (let t = 0; t < secs * 10; t++) {
    const m = M(N), end = cap(t / 10);
    if (gone === null && N >= end - 1) { gone = t / 10; T += A; A = 0; }
    if (gone === null) {
      const x = Math.min(T, Math.max(0, policy(t, T, A, N, m) || 0));
      T -= x; A += x;
    }
    T += g(T, m);
    if (A > 1) {
      const front = K * Math.sqrt(N) + 2;
      const dn = Math.min((2 * front) / Math.min(100, Math.max(5, (2000 * tc) / A)), A / c, Math.max(0, end - N));
      N += dn; A -= dn * c;
    }
    if (trace && t % 50 === 0) trace.push([t / 10, Math.round(N), Math.round(T), Math.round(A), +(T / m).toFixed(2)]);
  }
  return { N, Y: T + A, S: Math.sqrt(N * (T + A)), gone };
};
// Direct method: one send fraction per `step` seconds, coordinate search from several starts.
export const optimum = (cap, secs, value, step = 2, starts = [0.05, 0.2, 0.5]) => {
  let best = { v: -1 };
  for (const s of [...starts, "singular"]) {
    const n = Math.ceil(secs / step), u = Array(n).fill(0);
    const pol = (t, T) => (t % (step * 10) ? 0 : T * u[t / (step * 10)]);
    if (s === "singular") sim((t, T, A, N, m) => { if (t % (step * 10)) return 0; const x = Math.max(0, T - singular(N) * m); u[t / (step * 10)] = x / T; return x; }, cap, secs);
    else u.fill(s);
    let v = value(sim(pol, cap, secs));
    for (let d = 0.25; d > 0.015; d /= 2)
      for (let round = 0, moved = true; moved && round < 12; round++) {
        moved = false;
        for (let i = 0; i < n; i++)
          for (const e of [d, -d]) {
            const old = u[i], nu = Math.min(1, Math.max(0, old + e));
            if (nu === old) continue;
            u[i] = nu;
            const w = value(sim(pol, cap, secs));
            if (w > v * (1 + 1e-6)) { v = w; moved = true; break; }
            u[i] = old;
          }
      }
    if (v > best.v) best = { v, u: [...u], pol };
  }
  return best;
};
const every = (s, f) => (t, ...a) => (t % (s * 10) ? 0 : f(t, ...a));
const hold = (f, s = 1) => every(s, (t, T, A, N, m) => T - f * m);
export const candidates = {
  r10_1s: every(1, (t, T) => T * 0.1),
  r20_5s: every(5, (t, T) => T * 0.2),
  r50_10s: every(10, (t, T) => T * 0.5),
  save20_60: (t, T) => (t === 200 ? T * 0.6 : 0),
  all_once: (t, T) => (t === 0 ? T : 0),
  hold30: hold(0.3), hold25: hold(0.25), hold20: hold(0.2), hold15: hold(0.15), hold10: hold(0.1), hold6: hold(0.06), hold3: hold(0.03),
  singular: every(1, (t, T, A, N, m) => T - singular(N) * m),
  singular_5s: every(5, (t, T, A, N, m) => T - singular(N) * m),
  singular_10s: every(10, (t, T, A, N, m) => T - singular(N) * m),
};
if (import.meta.url === "file://" + process.argv[1]) {
  const races = {
    "L=1500 static": () => 1500,
    "L=4000 static": () => 4000,
    "L=12000 static": () => 12000,
    "open": () => 1e6,
    "race 3000, shut 40s": (t) => 3000 * Math.max(0, 1 - t / 40),
    "race 8000, shut 60s": (t) => 8000 * Math.max(0, 1 - t / 60),
    "race 20000, shut 90s": (t) => 20000 * Math.max(0, 1 - t / 90),
  };
  const only = process.argv[2];
  for (const [name, cap] of Object.entries(races).filter(([n]) => !only || n.startsWith(only)))
    for (const H of [30, 60, 90, 120]) {
      const o = optimum(cap, H, (r) => r.S, H > 60 ? 3 : 2);
      const r = sim(o.pol, cap, H), tr = [];
      sim(o.pol, cap, H, tr);
      console.log(`\n${name} H=${H}: optimum S=${Math.round(o.v)} N=${Math.round(r.N)} Y=${Math.round(r.Y)} gone=${r.gone} | fill by 5s: ${tr.map((x) => x[4]).join(" ")}`);
      console.log(Object.entries(candidates).map(([k, p]) => { const s = sim(p, cap, H); return `${k} ${((100 * s.S) / o.v).toFixed(0)}%`; }).join("  "));
    }
}
