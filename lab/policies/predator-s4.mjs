import { hunter as h } from "./predator-lib.mjs";
const b = (o) => h({ home: 0.25, k: 2.5, kLow: 1.2, pick: "thin", ...o });
export const policies = {
  C: b(), extra40: b({ extraAt: 0.4 }), extra50: b({ extraAt: 0.5 }), late40: b({ homeLate: 0.4, extraAt: 0.4 }),
  rich: b({ pick: "rich" }), gold: b({ pick: "gold" }), wide: b({ pick: "wide" }), beat3: b({ beat: 3 }),
};
