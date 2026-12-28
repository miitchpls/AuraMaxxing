import { policies as finalists } from "./metronome.mjs";
import { beat } from "./metronome-sweep.mjs";
export const policies = { ...finalists, pure4s_25pct_nofloor: beat(4, 0.25) };
