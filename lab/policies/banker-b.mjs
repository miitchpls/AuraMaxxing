import { banker } from "./banker-lib.mjs";
const f = { hi: 0.3, lo: 0.2, nations: 1.7, snipe: 0.4 };
export const policies = {
  tribesOnly: banker({ hi: 0.3, lo: 0.2 }),
  nat: banker({ ...f, snipe: 0 }),
  base: banker(f),
  save10: banker({ ...f, saveS: 10 }),
  flow15: banker({ ...f, hi: 0.15, lo: 0.1 }),
  flow45: banker({ ...f, hi: 0.45, lo: 0.38 }),
  pump42: banker({ ...f, hi: 0.42, lo: 0.1 }),
  cap15k: banker({ ...f, cap: 15000 }),
  r1: banker({ ...f, tribeR: 1, nations: 1.2 }),
  r25: banker({ ...f, tribeR: 2.5, nations: 2.5 }),
  tlo05: banker({ ...f, tlo: 0.05 }),
  tlo35: banker({ ...f, tlo: 0.35 }),
};
