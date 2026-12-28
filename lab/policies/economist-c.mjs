import { core } from "./economist-lib.mjs";
export const policies = {
  core: core(),
  keepOne: core({ keepOne: true, war: 1.2 }),
  keepOneFill70: core({ keepOne: true, war: 1.2, warFill: 0.7 }),
  warNoAlly70: core({ ally: false, war: 1.2, warFill: 0.7 }),
};
