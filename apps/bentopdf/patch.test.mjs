import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const patch = fileURLToPath(new URL('./patch.mjs', import.meta.url));
const sourceRoot = process.env.BENTO_PDF_SOURCE_ROOT;

test('BentoPDF patch applies PDF/A XMP generation to the upstream source', () => {
  assert.ok(sourceRoot, 'BENTO_PDF_SOURCE_ROOT must point to the extracted BentoPDF source');

  const result = spawnSync(process.execPath, [patch, sourceRoot, path.dirname(patch)], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const ghostscript = readFileSync(path.join(sourceRoot, 'src/js/utils/ghostscript-loader.ts'), 'utf8');
  assert.ok(
    ghostscript.includes('[{XMP_PDFA} <${xmpHex}> /PUT pdfmark'),
    'the PDF/A Ghostscript output must interpolate the generated XMP bytes',
  );
});
