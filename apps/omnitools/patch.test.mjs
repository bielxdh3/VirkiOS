import assert from 'node:assert/strict';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const patch = fileURLToPath(new URL('./patch.mjs', import.meta.url));
const upstreamRoot = process.cwd();
const patchedFiles = [
  'vite.config.ts',
  'src/components/App.tsx',
  'src/components/ToolHeader.tsx',
  'src/components/ToolLayout.tsx',
  'src/i18n/index.ts',
  'src/pages/home/index.tsx',
  'src/pages/tools/string/hidden-character-detector/index.tsx',
  'src/pages/tools/image/generic/editor/index.tsx',
  'src/lib/ffmpeg.ts',
  'src/lib/ghostscript/gs-worker.js',
  'src/pages/tools/image/generic/compress/service.ts',
  'src/pages/tools/pdf/form-pdf/index.tsx',
];

test('OmniTools patch script parses before applying upstream replacements', () => {
  const result = spawnSync(process.execPath, ['--check', patch], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('OmniTools patch applies its markers to the pinned upstream source', () => {
  const fixture = mkdtempSync(path.join(tmpdir(), 'virki-omnitools-patch-'));

  try {
    for (const file of patchedFiles) {
      const sourceFile = path.join(upstreamRoot, file);
      const fixtureFile = path.join(fixture, file);
      assert.ok(existsSync(sourceFile), `pinned upstream source is missing ${file}`);
      mkdirSync(path.dirname(fixtureFile), { recursive: true });
      copyFileSync(sourceFile, fixtureFile);
    }

    const result = spawnSync(process.execPath, [patch, 'test'], {
      cwd: fixture,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);

    const toolHeader = readFileSync(path.join(fixture, 'src/components/ToolHeader.tsx'), 'utf8');
    assert.match(toolHeader, /i18n\.language\.toLowerCase\(\)\.startsWith\('pt'\)/);
    assert.match(toolHeader, /Usar esta ferramenta/);
    assert.doesNotMatch(toolHeader, /ToolBreadcrumb|All tools/);
    const i18n = readFileSync(path.join(fixture, 'src/i18n/index.ts'), 'utf8');
    assert.match(i18n, /else if \(!window\.localStorage\.getItem\('lang'\)\) \{[\s\S]*browserLanguage = window\.navigator\.language/);
    assert.match(i18n, /portalLanguage\?\.startsWith\('pt'\)[\s\S]*window\.localStorage\.setItem\('lang', 'pt'\)/);
    const hiddenCharacterTool = readFileSync(path.join(fixture, 'src/pages/tools/string/hidden-character-detector/index.tsx'), 'utf8');
    assert.match(hiddenCharacterTool, /getGroups=\{getGroups\}/);
    assert.match(hiddenCharacterTool, /updateField\('showUnicodeCodes', checked\)/);
    assert.match(hiddenCharacterTool, /updateField\('highlightRTL', checked\)/);
    assert.match(hiddenCharacterTool, /updateField\('showInvisibleChars', checked\)/);
    assert.match(hiddenCharacterTool, /updateField\('includeZeroWidthChars', checked\)/);
    const virkiHeader = readFileSync(new URL('./virki-header.tsx', import.meta.url), 'utf8');
    assert.match(virkiHeader, /if \(portalLanguage\) void i18n\.changeLanguage\(portalLanguage\)/);
    assert.doesNotMatch(virkiHeader, /void i18n\.changeLanguage\(language\)/);
    assert.match(virkiHeader, /normalizeLanguage\(navigator\.language\)/);
  }
  finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
