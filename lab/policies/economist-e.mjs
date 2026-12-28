import { core } from "./economist-lib.mjs";
export const policies = {
  core: core(),
  oneCity: core({ cities: 1 }),
  city120: core({ cityFrom: 120 }),
  over25: core({ over: 2.5 }),
  keepOne85: core({ keepOne: true, war: 1.7, warFill: 0.85 }),
};
