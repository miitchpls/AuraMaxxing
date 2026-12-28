import { blitz } from "./blitz-lib.mjs";
export const policies = {
  base: blitz({}),
  first5: blitz({ first: 5 }),
  first10: blitz({ first: 10 }),
  open20: blitz({ r1: 0.2 }),
  open60: blitz({ r1: 0.6 }),
  open100: blitz({ r1: 1 }),
  allin50: blitz({ r: 0.5 }),
  slow_r10: blitz({ r: 0.1 }),
  top10k: blitz({ top: 7000 }),
  reserve30: blitz({ reserve: 0.3 }),
  tribelate: blitz({ tribe: "late" }),
  notribe_nocity: blitz({ tribe: "none", city: false }),
};
