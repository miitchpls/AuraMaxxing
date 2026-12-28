import { blitz } from "./blitz-lib.mjs";
const R = { reserve: 0.3, tribe: "late", max: 3, tr: 0.6, fight: 60, nat: true, tres: 0.3 };
export const policies = {
  blitz_open20_reserve30: blitz({ ...R, r1: 0.2 }),
  blitz_wait5_open50_reserve30: blitz({ ...R, first: 5, r1: 0.5 }),
  blitz_relaxed_weakest_3s: blitz({ ...R, r1: 0.2, every: 3, tevery: 3, max: 2, pick: "troops" }),
};
