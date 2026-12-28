// Closed-form "arc + final dump" vs brute-force optimum when rivals shrink the land.
import { sim, optimum, singular, candidates, c } from "./theorist-ode.mjs";
const races = [[3000, 40], [8000, 60], [8000, 30], [20000, 90], [20000, 45], [4000, 1e9], [12000, 1e9]];
const every = (s, f) => (t, ...a) => (t % (s * 10) ? 0 : f(t, ...a));
for (const [L, shut] of races) {
  const cap = (t) => L * Math.max(0, 1 - t / shut);
  const dump = (k, base, s = 1) => every(s, (t, T, A, N, m) => (T + A >= k * c * (cap(t / 10) - N) ? T : T - (base ?? singular(N)) * m));
  // Buy-out: once the army covers what is still ours to win, send exactly the missing part.
  const buy = (base, s = 1, k = 1) => every(s, (t, T, A, N, m) => { const need = k * c * (cap(t / 10) - N) - A; return T >= need ? Math.max(0, need) : T - (base ?? singular(N)) * m; });
  for (const H of [60, 90]) {
    const o = optimum(cap, H, (r) => r.S, 3);
    const list = { ...candidates, dump1: dump(1), dump_early: dump(0.7), "dump_late": dump(1.4), dump_2x: dump(2), buy: buy(), buy_h15: buy(0.15), buy_h10: buy(0.1), buy_half: buy(undefined, 1, 0.5), buy_dbl: buy(undefined, 1, 2), buy_5s: buy(undefined, 5), dump_h30: dump(1, 0.3), dump_h20: dump(1, 0.2), dump_2s: dump(1, undefined, 2), dump_5s: dump(1, undefined, 5) };
    console.log(`L=${L} shut=${shut} H=${H} opt S=${Math.round(o.v)} gone=${sim(o.pol, cap, H).gone}: ` + ["r10_1s", "r20_5s", "hold30", "hold15", "hold10", "singular", "buy", "buy_h15", "buy_h10", "buy_half", "buy_dbl", "buy_5s", "dump1"].map((k) => `${k} ${((100 * sim(list[k], cap, H).S) / o.v).toFixed(1)}`).join("  "));
  }
}
