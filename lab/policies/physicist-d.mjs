import { physicist as P } from "./physicist-lib.mjs";
const b = { bots: "after", lo: 0.3, botFloor: 0.3, natFill: 0.45, natMult: 1.7 };
export const policies = {
  p5q30: P({ ...b, period: 5, q: 0.3 }),
  early20: P({ ...b, early: 25 }),
  nocity: P({ ...b, city: false }),
  m24: P({ ...b, mult: 2.4, natMult: 2.4 }),
  wild35: P({ ...b, lo: 0.4 }),
};
