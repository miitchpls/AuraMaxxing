import { core } from "./economist-lib.mjs";
export const policies = {
  core: core(),
  over25: core({ over: 2.5 }),
  over35: core({ over: 3.5 }),
  over25_keep: core({ over: 2.5, keepOne: true, war: 1.7, warFill: 0.85 }),
  over25_floor25: core({ over: 2.5, floor: 0.25, tribeFloor: 0.2 }),
};
