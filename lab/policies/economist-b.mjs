import { core } from "./economist-lib.mjs";
export const policies = {
  warNoAlly: core({ ally: false, war: 1.2 }),
  warAllyStrong: core({ allyOver: 0.6, war: 1.2 }),
  warAllyStrong35: core({ allyOver: 0.6, war: 0.8, floor: 0.35, tribeFloor: 0.3 }),
  wild40k: core({ wild: 40000 }),
};
