import { physicist as P } from "./physicist-lib.mjs";
import { policies as base } from "./baseline.mjs";
const b = { bots: "after", lo: 0.3, botFloor: 0.3, natFill: 0.45, natMult: 1.7 };
export const policies = {
  ref_20_every5: base.constant20_every5,
  law30: P(b),
  weakest: P({ ...b, weakest: true }),
  weakest_f20: P({ ...b, weakest: true, botFloor: 0.2 }),
  simple3s: P({ ...b, weakest: true, period: 3, q: 0.25 }),
};
