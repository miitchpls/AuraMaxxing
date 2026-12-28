import { physicist } from "./physicist-lib.mjs";
const law = { first: 0.2, bots: "after", lo: 0.3, botFloor: 0.3, mult: 1.7, natFill: 0.45, natFloor: 0.3, natMult: 1.7 };
export const policies = {
  physicist_law30: physicist(law),
  physicist_simple3s: physicist({ ...law, weakest: true, period: 3, q: 0.25 }),
};
