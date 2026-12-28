import { readFileSync } from "node:fs";
import { make } from "./evolution-core.mjs";
const C = JSON.parse(readFileSync("lab/results/evolution-state.json")).cand;
const B = C.g3_7;
const v = (o) => make({ ...B, ...o });
export const policies = {
  g3_7: v({}), g0_4: make(C.g0_4), g4_3: make(C.g4_3), g5_9: make(C.g5_9),
  first8: v({ first: 8 }), cad1: v({ cad: 1 }), cad8: v({ cad: 8 }),
  tm1: v({ tm: 1 }), tm2p5: v({ tm: 2.5 }), tk1: v({ tk: 1 }), tk8: v({ tk: 8 }),
  tribes15: v({ tb: 15 }), tribes80: v({ tb: 80 }), fill10: v({ tf: 0.1 }), fill45: v({ tf: 0.45 }),
  nocity: v({ city: 0 }), nonation: v({ nt: 999 }), big: v({ r0: 0.6, er: 0.3 }),
};
