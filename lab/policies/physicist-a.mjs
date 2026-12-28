import { physicist as P } from "./physicist-lib.mjs";
import { policies as base } from "./baseline.mjs";
export const policies = {
  ref_20_every5: base.constant20_every5,
  h25: P(), h15: P({ lo: 0.15 }), h35: P({ lo: 0.35 }),
  botsafter: P({ bots: "after" }),
  nat50: P({ natFill: 0.5 }), 
  nat35: P({ natFill: 0.35 }), 
};
