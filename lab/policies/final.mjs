// The researchers' winners against each other, on games none of them has seen.
import { policies as t } from "./theorist.mjs";
import { policies as x } from "./experiment.mjs";
const pick = (from, ...names) => Object.fromEntries(names.map((n) => [n, from[n]]));
export const policies = {
  ...pick(t, "formula", "formula_2s"),
  ...pick(x, "c2_f20", "c2_f30", "tiny10pct_1s", ...Object.keys(x).filter((n) => /fall2/.test(n))),
};
