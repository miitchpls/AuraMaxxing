import { core } from "./economist-lib.mjs";
export const policies = {
  econ_ally_all: core({ over: 2.5 }),
  econ_ally_keep_one_target: core({ over: 2.5, keepOne: true, war: 1.7, warFill: 0.85 }),
};
