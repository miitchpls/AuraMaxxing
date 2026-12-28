import { hunter as h } from "./predator-lib.mjs";
const b = (o) => h({ home: 0.2, ...o });
export const policies = {
  h20: b(), h10: b({ home: 0.1 }), h15: b({ home: 0.15 }), h27: b({ home: 0.27 }),
  h30_w10: b({ home: 0.3, wildHome: 0.1 }),
  h20_w10: b({ wildHome: 0.1 }),
  h20_cap20k: b({ wildCap: 20000 }), h20_cap6k: b({ wildCap: 6000 }),
  h20_k1: b({ k: 1.1, kLow: 0.6 }), h20_k25: b({ k: 2.5, kLow: 1.2 }), h20_hunts1: b({ hunts: 1 }), h20_hunts4: b({ hunts: 4, perBeat: 3 }),
  h20_thin: b({ pick: "thin" }), h20_wide: b({ pick: "wide" }), h20_fast: b({ pick: "fast" }), h20_tribes: b({ order: "tribes" }),
};
