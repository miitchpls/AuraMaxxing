import { core } from "./economist-lib.mjs";
const w = { over: 2.5, war: 0.8, warFill: 0.8 };
export const policies = {
  keepWar: core({ ...w, keepOne: true }),
  soloWar: core({ ...w, ally: false }),
  lateKeepWar: core({ ...w, keepOne: true, allyLate: true }),
  strongWar: core({ ...w, allyOver: 1 }),
};
