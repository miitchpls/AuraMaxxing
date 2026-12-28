import { blitz } from "./blitz-lib.mjs";
const O = { r1: 0.2, reserve: 0.3, tribe: "late", max: 3, tr: 0.6, fight: 60, nat: true, tres: 0.3 };
const L = (at) => ({ reserve: 0, late: { at, reserve: 0.3 } });
export const policies = {
  steady30: blitz(O),
  blitz20s: blitz({ ...O, r1: 0.35, ...L(20) }),
  blitz45s: blitz({ ...O, r1: 0.35, ...L(45) }),
  wait5_open50: blitz({ ...O, first: 5, r1: 0.5 }),
  wait10_open50: blitz({ ...O, first: 10, r1: 0.5 }),
  landonly_blitz: blitz({ r1: 0.35, tribe: "none" }),
};
