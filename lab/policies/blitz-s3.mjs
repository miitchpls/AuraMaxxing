import { blitz } from "./blitz-lib.mjs";
const O = { r1: 0.2, reserve: 0.3, tribe: "late", max: 3, tr: 0.6, fight: 60, nat: true, tres: 0.3 };
export const policies = {
  R_tribesonly: blitz({ ...O, nat: false }),
  R_tres20: blitz({ ...O, tres: 0.2 }),
  R_tres40: blitz({ ...O, tres: 0.4 }),
  R_all40: blitz({ ...O, tres: 0.4, reserve: 0.4 }),
  R_max6: blitz({ ...O, max: 6 }),
  R_fight20: blitz({ ...O, fight: 20, tribe: "early" }),
  R_m12: blitz({ ...O, mult: 1.2 }),
  R_blitz20s: blitz({ ...O, r1: 0.35, reserve: 0, late: { at: 20, reserve: 0.3 } }),
};
