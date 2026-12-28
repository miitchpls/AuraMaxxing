import { hunter as h, simple } from "./predator-lib.mjs";
const b = (o) => h({ home: 0.25, k: 2.5, kLow: 1.2, pick: "thin", nations: true, nationK: 1.7, nationFill: 0.6, extraAt: 0.6, ...o });
export const policies = {
  N60: b(), N45: b({ nationFill: 0.45, extraAt: 0.45 }), N60_b3_h30w20: b({ beat: 3, home: 0.3, wildHome: 0.2 }),
  C: b({ nations: false, extraAt: 9 }), simple: simple(),
};
