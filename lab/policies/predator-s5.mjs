import { hunter as h, metronome } from "./predator-lib.mjs";
const b = (o) => h({ home: 0.25, k: 2.5, kLow: 1.2, pick: "thin", ...o });
export const policies = {
  C: b(), beat3: b({ beat: 3 }), N60: b({ nations: true, nationK: 1.7, nationFill: 0.6, extraAt: 0.6 }),
  h30_w20: b({ home: 0.3, wildHome: 0.2 }), hunts3: b({ hunts: 3 }), ref20_2s_city: metronome(2, 0.2, true),
};
