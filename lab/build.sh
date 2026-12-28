#!/bin/sh
cd "$(dirname "$0")/../.." && node_modules/.bin/esbuild AuraMaxxing/lab/engine.ts --bundle --platform=node --format=esm --outfile=AuraMaxxing/lab/dist/engine.mjs --log-level=warning
