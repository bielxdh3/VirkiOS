import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '/app');
const allowlistedTechnicalNames = new Set([
  'Base64', 'JSON', 'PDF', 'UUID',
  'Code 128', 'Code 39', 'Courier', 'Courier Bold', 'Courier Bold Oblique', 'Courier Oblique',
  'DataMatrix', 'EAN-13', 'Helvetica', 'Helvetica Bold', 'Helvetica Bold Oblique', 'Helvetica Oblique',
  'JPG', 'OCR', 'PDF417', 'PNG', 'SVG', 'UPC-A', 'URL', 'WebP',
]);
const normalize = (value) => value.trim().replace(/\s+/g, ' ');

function flatten(value, prefix = '', out = new Map()) {
  if (Array.isArray(value)) {
    value.forEach((child, index) => flatten(child, `${prefix}[${index}]`, out));
  }
  else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, out);
    }
  }
  else if (typeof value === 'string') {
    out.set(prefix, value);
  }
  return out;
}

function hasWordsOutsidePlaceholders(value) {
  const withoutPlaceholders = value.replace(/\{\{[^{}]+\}\}/g, '');
  return /[A-Za-zÀ-ÿ]/.test(withoutPlaceholders.replace(/(?:^|\s)k?B(?:$|\s)/gi, ''));
}

function readLocale(namespace, language) {
  const file = path.join(root, 'public', 'locales', language, `${namespace}.json`);
  return { file, data: JSON.parse(fs.readFileSync(file, 'utf8')) };
}

const errors = [];
for (const namespace of ['common', 'tools']) {
  const { data: en } = readLocale(namespace, 'en');
  const { file: ptFile, data: pt } = readLocale(namespace, 'pt');
  const enStrings = flatten(en);
  const ptStrings = flatten(pt);
  for (const [key, english] of enStrings) {
    const portuguese = ptStrings.get(key);
    if (typeof portuguese !== 'string' || !portuguese.trim()) {
      errors.push(`${ptFile}:${key}: missing Portuguese text`);
    }
    else if (
      normalize(english) === normalize(portuguese)
      && !allowlistedTechnicalNames.has(normalize(portuguese))
      && hasWordsOutsidePlaceholders(portuguese)
    ) {
      errors.push(`${ptFile}:${key}: identical to English (${portuguese})`);
    }
  }
}

const { file: uiFile, data: ui } = readLocale('ui', 'pt');
function checkUiObject(node, ancestors = []) {
  if (!node || typeof node !== 'object') return;
  for (const [english, portuguese] of Object.entries(node)) {
    if (typeof portuguese === 'string') {
      if (
        normalize(english) === normalize(portuguese)
        && !allowlistedTechnicalNames.has(normalize(portuguese))
        && hasWordsOutsidePlaceholders(portuguese)
      ) {
        errors.push(`${uiFile}:${[...ancestors, english].join('.')}: identical to English (${portuguese})`);
      }
    }
    else if (portuguese && typeof portuguese === 'object') {
      checkUiObject(portuguese, [...ancestors, english]);
    }
  }
}
checkUiObject(ui);

if (errors.length) {
  process.stderr.write(`Portuguese locale check failed with ${errors.length} issue(s):\n${errors.join('\n')}\n`);
  process.exitCode = 1;
}
else {
  process.stdout.write('BentoPDF Portuguese locale parity passed.\n');
}
