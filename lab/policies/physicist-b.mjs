import { physicist as P } from "./physicist-lib.mjs";
import { policies as base } from "./baseline.mjs";
const b = { bots: "after", lo: 0.3, botFloor: 0.3 };
export const policies = {
  ref_20_every5: base.constant20_every5,
  b20: P({ ...b, botFloor: 0.2 }), b30: P(b), b40: P({ ...b, lo: 0.35, botFloor: 0.4 }),
  b30always: P({ ...b, bots: "always" }),
  b30nat: P({ ...b, natFill: 0.6 }),
  b30ally: P({ ...b, ally: true }),
};
