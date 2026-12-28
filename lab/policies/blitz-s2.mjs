import { blitz } from "./blitz-lib.mjs";
const O = { r1: 0.2, reserve: 0.3, tribe: "late" };
export const policies = {
  o20r30late: blitz(O),
  o20late: blitz({ ...O, reserve: 0 }),
  max3: blitz({ ...O, max: 3 }),
  max3tr60: blitz({ ...O, max: 3, tr: 0.6, fight: 60 }),
  max3nat: blitz({ ...O, max: 3, tr: 0.6, fight: 60, nat: true }),
  max3nat_m12: blitz({ ...O, max: 3, tr: 0.6, fight: 60, nat: true, mult: 1.2 }),
  max3nat_res30: blitz({ ...O, max: 3, tr: 0.6, fight: 60, nat: true, tres: 0.3 }),
};
