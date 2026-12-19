import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function verifyDownloadManifest(outputDir = resolve(import.meta.dirname, '../dist')) {
  const manifestPath = resolve(outputDir, 'virki-download.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const files = new Set([
    manifest.core.entry,
    ...manifest.core.files,
    ...Object.values(manifest.tools).flatMap((tool) => tool.files),
    ...Object.values(manifest.locales ?? {}).flatMap((locale) => locale.files),
  ]);
  const missing = [...files].filter((file) => !existsSync(resolve(outputDir, file)));
  if (missing.length) {
    throw new Error(`virki-download.json references missing build file(s): ${missing.join(', ')}`);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  verifyDownloadManifest(process.argv[2] ? resolve(process.argv[2]) : undefined);
  console.log('Verified virki-download.json files in dist.');
}
