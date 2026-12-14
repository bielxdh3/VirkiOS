#!/usr/bin/env node
// Builds and validates the approval pointer. Usage: make-pointer.mjs --sha <40 hex> --run-id <n> --digests <file.json> --out <pointer.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { buildPointer } from './lib/pointer.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, item, index, all) => (item.startsWith('--') ? [...pairs, [item.slice(2), all[index + 1]]] : pairs), []));
try {
  const pointer = buildPointer({ sha: args.sha, runId: Number(args['run-id']), digests: JSON.parse(readFileSync(args.digests, 'utf8')) });
  writeFileSync(args.out, `${JSON.stringify(pointer, null, 2)}\n`);
  console.log(`Pointer for ${pointer.sha} written to ${args.out}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
