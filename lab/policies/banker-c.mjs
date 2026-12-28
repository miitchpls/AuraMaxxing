import { banker } from "./banker-lib.mjs";
const f = { hi: 0.3, lo: 0.2, nations: 1.7, tlo: 0.35 };
export const policies = {
  t35: banker(f),
  t35_r25: banker({ ...f, tribeR: 2.5, nations: 2.5 }),
  t35_land42: banker({ ...f, hi: 0.42, lo: 0.35 }),
  t45: banker({ ...f, tlo: 0.45 }),
  t45_r25_land42: banker({ ...f, tlo: 0.45, tribeR: 2.5, nations: 2.5, hi: 0.42, lo: 0.35 }),
  t45_land42: banker({ ...f, tlo: 0.45, hi: 0.42, lo: 0.35 }),
  t55: banker({ ...f, tlo: 0.55 }),
  burst60_20: banker({ ...f, thi: 0.6, tlo: 0.2 }),
  burst75_35: banker({ ...f, thi: 0.75, tlo: 0.35 }),
  t45_landfirst: banker({ ...f, tlo: 0.45, tribesWithLand: false }),
  t45_save20: banker({ ...f, tlo: 0.45, saveS: 20 }),
};
