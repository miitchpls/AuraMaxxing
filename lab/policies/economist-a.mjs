import { core } from "./economist-lib.mjs";
import { policies as b } from "./baseline.mjs";
export const policies = {
  base5: b.constant20_every5,
  core: core(),
  noCity: core({ cities: 0 }),
  noAlly: core({ ally: false }),
  floor15: core({ floor: 0.15, tribeFloor: 0.1 }),
  floor42: core({ floor: 0.42, tribeFloor: 0.35 }),
  wait10: core({ start: 10 }),
};
