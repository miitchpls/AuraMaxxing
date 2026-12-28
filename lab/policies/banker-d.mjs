import { banker } from "./banker-lib.mjs";
const f = { hi: 0.3, lo: 0.2, nations: 1.7, tlo: 0.35 };
export const policies = {
  t35: banker(f),
  t25: banker({ ...f, tlo: 0.25 }),
  t30: banker({ ...f, tlo: 0.3 }),
  t35_push60: banker({ ...f, push: 0.6 }),
  t30_push60_R1: banker({ ...f, tlo: 0.3, push: 0.6, pushR: 1 }),
  t35_early15: banker({ ...f, early: 0.15 }),
  t30_early45: banker({ ...f, tlo: 0.3, early: 0.45, earlyS: 60 }),
  t35_open40: banker({ ...f, open: 0.4 }),
  t35_R13: banker({ ...f, tribeR: 1.3, nations: 1.3 }),
  t35_flow15: banker({ ...f, hi: 0.15, lo: 0.1 }),
};
