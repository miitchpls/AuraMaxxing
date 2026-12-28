import { core } from "./economist-lib.mjs";
import { policies as f } from "./economist.mjs";
export const policies = { ...f, ctl_over17: core(), ctl_no_city: core({ over: 2.5, cities: 0 }) };
