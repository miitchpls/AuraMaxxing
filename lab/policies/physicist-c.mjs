import { physicist as P } from "./physicist-lib.mjs";
const b = { bots: "after", lo: 0.3, botFloor: 0.3, natFill: 0.6 };
export const policies = {
  nat60: P(b),
  nat45: P({ ...b, natFill: 0.45 }),
  nat45_m17: P({ ...b, natFill: 0.45, natMult: 1.7 }),
  bot12: P({ ...b, mult: 1.2 }),
  p4q30: P({ ...b, period: 4, q: 0.3 }),
  early20: P({ ...b, early: 20 }),
  nocity: P({ ...b, city: false }),
};
