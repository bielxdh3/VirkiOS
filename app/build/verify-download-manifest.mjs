import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function downloadManifestInventory(outputDir = resolve(import.meta.dirname, '../dist')) {
  const manifest = JSON.parse(readFileSync(resolve(outputDir, 'virki-download.json'), 'utf8'));
  const inventory = { totalTools: 0, packableTools: 0, excludedTools: 0, excludedByReason: {} };
  for (const tool of Object.values(manifest.tools)) {
    inventory.totalTools++;
    if (tool.packable) {
      inventory.packableTools++;
      continue;
    }
    inventory.excludedTools++;
    const reason = tool.reason?.type ?? 'unclassified';
    inventory.excludedByReason[reason] = (inventory.excludedByReason[reason] ?? 0) + 1;
  }
  return inventory;
}

export function verifyDownloadManifest(outputDir = resolve(import.meta.dirname, '../dist')) {
  const manifestPath = resolve(outputDir, 'virki-download.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const files = new Set([
    manifest.core.entry,
    ...manifest.core.files,
    ...Object.values(manifest.tools).flatMap((tool) => tool.files),
    ...Object.values(manifest.locales ?? {}).flatMap((locale) => locale.files),
    ...(manifest.moduleFiles ?? []),
  ]);
  const missing = [...files].filter((file) => !existsSync(resolve(outputDir, file)));
  if (missing.length) {
    throw new Error(`virki-download.json references missing build file(s): ${missing.join(', ')}`);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const outputDir = process.argv[2] ? resolve(process.argv[2]) : undefined;
  verifyDownloadManifest(outputDir);
  console.log('Verified virki-download.json files in dist.');
  console.log(`Download manifest inventory: ${JSON.stringify(downloadManifestInventory(outputDir))}`);
}
