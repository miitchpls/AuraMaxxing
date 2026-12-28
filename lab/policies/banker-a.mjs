import { banker } from "./banker-lib.mjs";
const flow = { hi: 0.3, lo: 0.2 };
export const policies = {
  save0: banker(flow),
  save5: banker({ saveS: 5, ...flow }),
  save10: banker({ saveS: 10, ...flow }),
  save20: banker({ saveS: 20, ...flow }),
  save40: banker({ saveS: 40, ...flow }),
  save60: banker({ saveS: 60, ...flow }),
  fill42_dump: banker({ saveFill: 0.42, hi: 0.42, lo: 0.1 }),
  fill60_dump: banker({ saveFill: 0.6, hi: 0.6, lo: 0.1 }),
  fill80_dump: banker({ saveFill: 0.8, hi: 0.8, lo: 0.1 }),
  now50_pump42_20: banker({ open: 0.5, hi: 0.42, lo: 0.2 }),
  flow15: banker({ hi: 0.15, lo: 0.1 }),
  flow42: banker({ hi: 0.45, lo: 0.38 }),
};
