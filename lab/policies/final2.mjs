// The formula against the optimizer's yardstick: a flat 15% reserve.
import { policies as t } from "./theorist.mjs";
import { policies as x } from "./experiment.mjs";
export const policies = { formula_2s: t.formula_2s, c2_f15: x.c2_f15 ?? x.f15 ?? null, c2_f20: x.c2_f20, fall20to10_30s: x.fall20to10_30s };
for (const k of Object.keys(policies)) if (!policies[k]) delete policies[k];
