import { hunter as h } from "./predator-lib.mjs";
const b = (o) => h({ home: 0.25, k: 2.5, kLow: 1.2, pick: "thin", nations: true, nationK: 1.7, ...o });
export const policies = {
  N: b(), noNations: b({ nations: false }), k35: b({ k: 3.5, kLow: 1.5 }), k18: b({ k: 1.8, kLow: 0.9 }),
  hunts1: b({ hunts: 1 }), h33_w20: b({ home: 0.33, wildHome: 0.2 }), natK1: b({ nationK: 1 }),
  from45: b({ from: 45 }),
};
