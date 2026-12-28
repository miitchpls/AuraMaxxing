import { banker } from "./banker-lib.mjs";
const f = { hi: 0.3, lo: 0.2, nations: 1.7, open: 0.4, push: 0.6, pushR: 1 };
export const policies = {
  banker_now40_keep35home: banker({ ...f, tlo: 0.35 }),
  banker_now40_keep25home: banker({ ...f, tlo: 0.25 }),
  banker_save10s_keep35home: banker({ ...f, tlo: 0.35, saveS: 10 }),
};
