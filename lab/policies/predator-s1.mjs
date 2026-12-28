import { hunter as h, metronome } from "./predator-lib.mjs";
export const policies = {
  ref20_2s: metronome(), ref20_2s_city: metronome(2, 0.2, true),
  base: h(), nocity: h({ city: false }),
  tribesFirst: h({ order: "tribes" }),
  tribesFrom60: h({ from: 60 }), tribesFrom90: h({ from: 90 }),
  home20: h({ home: 0.2 }), home50: h({ home: 0.5 }), wild20_home40: h({ home: 0.4, wildHome: 0.15 }),
  cap20k: h({ wildCap: 20000 }),
  k1: h({ k: 1, kLow: 0.6 }), hunts1: h({ hunts: 1 }), hunts4: h({ hunts: 4, perBeat: 3 }),
};
