// node lab/optimizer-plan.mjs <planfile> <out> <seconds> <a-b> <specs> [K] : specs like h20 m18 cma:J, or JSON name={...}
import { readFileSync, writeFileSync } from "node:fs";
import { decode } from "./policies/optimizer-core.mjs";
const [file, out, seconds, seeds, list, K = 8, bots, nations] = process.argv.slice(2);
const specs = {};
for (const s of list.split(";")) {
  if (s.startsWith("cma:")) {  specs[s.slice(4)] = { k: "rich", p: decode(JSON.parse(readFileSync(`lab/results/optimizer-mix-${s.slice(4)}.json`)).m) }; }
  else if (s.includes("=")) specs[s.split("=")[0]] = JSON.parse(s.slice(s.indexOf("=") + 1));
  else specs[s] = s[0] === "h" ? { k: "hold", h: +s.slice(1) / 100 } : { k: "marg", C: +s.slice(1) };
}
writeFileSync(file, JSON.stringify({ out, seconds: +seconds, maps: ["World", "Europe", "Asia"], seeds: seeds.split("-").map(Number), K: +K, ...(bots !== undefined && { bots: +bots, nations: nations !== "0" }), specs }, null, 1));
