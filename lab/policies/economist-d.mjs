import { core } from "./economist-lib.mjs";
export const policies = {
  core: core(),
  small: core({ small: true }),
  many6: core({ many: 6 }),
  over12: core({ over: 1.2 }),
  floor36: core({ floor: 0.36, tribeFloor: 0.3 }),
};
