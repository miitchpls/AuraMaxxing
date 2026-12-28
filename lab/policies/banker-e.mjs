import { banker } from "./banker-lib.mjs";
const f = { hi: 0.3, lo: 0.2, nations: 1.7, tlo: 0.35, open: 0.4, push: 0.6, pushR: 1 };
export const policies = {
  now_floor35: banker(f),
  now_floor25: banker({ ...f, tlo: 0.25 }),
  now_floor15: banker({ ...f, tlo: 0.15 }),
  save5_floor35: banker({ ...f, saveS: 5 }),
  save10_floor35: banker({ ...f, saveS: 10 }),
  save15_floor35: banker({ ...f, saveS: 15 }),
  save20_floor35: banker({ ...f, saveS: 20 }),
  save15_open90: banker({ ...f, saveS: 15, open: 0.9 }),
  save30_floor35: banker({ ...f, saveS: 30 }),
};
