import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

// vite.config.ts swaps `fs` for an empty module in the browser build; getBuiltinModule asks the running Node instead.
const { existsSync, readFileSync, readdirSync } = globalThis.process.getBuiltinModule('node:fs');
const { join } = globalThis.process.getBuiltinModule('node:path');
const read = (name: string) => readFileSync(`${__dirname}/../../locales/${name}.yml`, 'utf8');

// Parse the raw files: a regular .yml import is compiled to message ASTs by the i18n plugin.
function flatten(node: unknown, prefix = '', out: string[] = []): string[] {
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      flatten(value, prefix ? `${prefix}.${key}` : key, out);
    }
  }
  else {
    out.push(prefix);
  }
  return out;
}

function flattenStrings(node: unknown, prefix = '', out = new Map<string, string>()): Map<string, string> {
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      flattenStrings(value, prefix ? `${prefix}.${key}` : key, out);
    }
  }
  else if (typeof node === 'string') {
    out.set(prefix, node);
  }
  return out;
}

const normalize = (value: string) => value.trim().replace(/\s+/g, ' ');
const UNTRANSLATED_BRANDS = new Set(['Base64', 'JSON', 'PDF', 'UUID']);
// These paths contain standards, file formats, font names, or measurement-unit names rather than prose.
const LANGUAGE_NEUTRAL_FIELDS = [
  'tools.image-to-pdf-pages.options.pageFormat.values.',
  'tools.font-compare.texts.label-',
  'tools.calendar-converter.texts.label-',
  'tools.calendar-converter.texts.tab-',
  'tools.pandoc-converter.options.from.values.',
  'tools.pandoc-converter.options.to.values.',
  'tools.data-storage-unit-converter.texts.label-',
  'tools.data-transfer-rate-converter.texts.label-',
  'tools.pressure-converter.texts.label-',
  'tools.force-converter.texts.label-',
  'tools.energy-converter.texts.label-',
  'tools.power-converter.texts.label-',
  'tools.si-prefixes-converter.texts.label-',
  'tools.mttdl-calculator.texts.label-raid-',
  'tools.mttdl-calculator.texts.tag-raid-',
  'tools.zpool-calculator.texts.tag-',
  'tools.dns-tester.options.provider.values.',
  'tools.sql-prettify.texts.label-',
  'tools.option43-generator.texts.label-',
  'tools.base64-string-converter.texts.label-utf-',
  'tools.iptables-generator.texts.tag-',
];
const isLanguageText = (key: string, value: string) => {
  if (value.startsWith('@:')) { return false; } // Vue I18n linked-message reference, not displayed copy.
  const withoutPlaceholders = value.replace(/\{[^{}]+\}/g, '').trim();
  if (!/[A-Za-zÀ-ÿ]/.test(withoutPlaceholders)) { return false; }
  if (/^https?:\/\//i.test(value.trim())) { return false; }
  if (/^\s*(?:const|let|import|export)\s/.test(value)) { return false; }
  if (key.endsWith('.input-placeholder') && /^[0-9a-f:./,\s-]+$/i.test(value)) { return false; }
  // Select option values are machine-readable standards, formats, enum names, or product names.
  if (/\.options\.[^.]+\.values\./.test(key)) { return false; }
  if (LANGUAGE_NEUTRAL_FIELDS.some(prefix => key.startsWith(prefix))) {
    if (key === 'tools.font-compare.texts.label-normal' || key === 'tools.font-compare.texts.label-serif') { return true; }
    if (key === 'tools.sql-prettify.texts.label-ibm-db2i-experimental') { return true; }
    if (key === 'tools.zpool-calculator.texts.tag-openzfs-2-0-7-slop' || key === 'tools.zpool-calculator.texts.tag-bytes') { return true; }
    return false;
  }
  if (/\.options\.(?:outputFormat|pageFormat)\.values\./.test(key)) { return false; }
  return true;
};
const enMessages = parse(read('en')) as Record<string, unknown>;
const ptMessages = parse(read('pt')) as Record<string, unknown>;
const enStrings = flattenStrings(enMessages);
const ptStrings = flattenStrings(ptMessages);

const getPath = (root: unknown, path: string[]) =>
  path.reduce<unknown>((value, key) => (value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined), root);

const externalCatalogTools = readdirSync(join(__dirname, '../external-tools'))
  .filter((name) => name.endsWith('.json'))
  .flatMap((name) => {
    const catalog = JSON.parse(readFileSync(join(__dirname, '../external-tools', name), 'utf8')) as {
      showcase?: boolean;
      tools?: Array<{ name: string; description?: string; path: string; category: string }>;
    };
    return catalog.showcase ? [] : (catalog.tools ?? []).map((tool) => ({ ...tool, catalog: name }));
  });

const toolLocaleDirectories = readdirSync(join(__dirname, '../tools'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => join(__dirname, '../tools', entry.name, 'locales'))
  .filter((directory) => existsSync(join(directory, 'en.yml')));

const toolLocaleValues = toolLocaleDirectories.map((directory) => ({
  directory,
  en: parse(readFileSync(join(directory, 'en.yml'), 'utf8')) as Record<string, unknown>,
  ptPath: join(directory, 'pt.yml'),
  pt: existsSync(join(directory, 'pt.yml')) ? (parse(readFileSync(join(directory, 'pt.yml'), 'utf8')) as Record<string, unknown>) : null,
}));

// addFileKind is keyed by the translated noun of the file kind ("image" / "imagem"), so its keys differ per language by design.
const LANGUAGE_SPECIFIC_KEYS = /^vkParts.action.addFileKind./;
const keysOf = (name: string) => new Set(flatten(parse(read(name))).filter((k) => !LANGUAGE_SPECIFIC_KEYS.test(k)));

describe('locale parity (en <-> pt)', () => {
  const enKeys = keysOf('en');
  const ptKeys = keysOf('pt');

  it('every en key exists in pt', () => {
    expect([...enKeys].filter((k) => !ptKeys.has(k))).toEqual([]);
  });

  it('every pt key exists in en', () => {
    expect([...ptKeys].filter((k) => !enKeys.has(k))).toEqual([]);
  });

  it('does not leave Portuguese strings identical to English except allowlisted technical names', () => {
    const duplicates = [...enStrings].flatMap(([key, en]) => {
      const pt = ptStrings.get(key);
      return pt !== undefined && normalize(en) === normalize(pt) && isLanguageText(key, pt) && !UNTRANSLATED_BRANDS.has(normalize(pt)) ? [`${key}: ${pt}`] : [];
    });
    expect(duplicates).toEqual([]);
  });

  it('has Portuguese names, descriptions, and categories for root and external catalog entries', () => {
    const incomplete: string[] = [];
    const untranslated: string[] = [];
    const englishTools = getPath(enMessages, ['tools']) as Record<string, unknown>;
    const portugueseTools = getPath(ptMessages, ['tools']) as Record<string, unknown>;

    const checkToolText = (catalogPath: string, localeKey: string, englishEntry: unknown, fallback: { name: string; description?: string }) => {
      const englishTitle = getPath(englishEntry, ['title']);
      const englishDescription = getPath(englishEntry, ['description']);
      const portugueseEntry = getPath(portugueseTools, [localeKey]);
      const title = getPath(portugueseEntry, ['title']);
      const description = getPath(portugueseEntry, ['description']);
      if (typeof title !== 'string' || !title.trim() || typeof description !== 'string' || !description.trim()) {
        incomplete.push(`${catalogPath} (${!title ? 'title' : ''}${!title && !description ? ', ' : ''}${!description ? 'description' : ''})`);
      }

      const englishCatalogTitle = typeof englishTitle === 'string' ? englishTitle : fallback.name;
      const englishCatalogDescription = typeof englishDescription === 'string' ? englishDescription : fallback.description;
      if (typeof title === 'string' && normalize(title) === normalize(englishCatalogTitle) && !UNTRANSLATED_BRANDS.has(normalize(title))) {
        untranslated.push(`${catalogPath} title: ${title}`);
      }
      if (typeof description === 'string' && typeof englishCatalogDescription === 'string' && normalize(description) === normalize(englishCatalogDescription) && !UNTRANSLATED_BRANDS.has(normalize(description))) {
        untranslated.push(`${catalogPath} description: ${description}`);
      }
    };

    const checkedCategories = new Set<string>();
    const checkCategory = (rawCategory: string) => {
      const categoryKey = rawCategory.toLowerCase();
      if (checkedCategories.has(categoryKey)) { return; }
      checkedCategories.add(categoryKey);
      const translatedCategory = getPath(portugueseTools, ['categories', categoryKey]);
      const englishCategory = getPath(englishTools, ['categories', categoryKey]);
      if (typeof translatedCategory !== 'string' || !translatedCategory.trim()) {
        incomplete.push(`category: ${rawCategory}`);
      }
      const englishCategoryValue = typeof englishCategory === 'string' ? englishCategory : rawCategory;
      if (typeof translatedCategory === 'string' && normalize(translatedCategory) === normalize(englishCategoryValue) && !UNTRANSLATED_BRANDS.has(normalize(translatedCategory))) {
        untranslated.push(`category ${rawCategory}: ${translatedCategory}`);
      }
    };

    for (const [localeKey, englishEntry] of Object.entries(englishTools)) {
      if (localeKey === 'categories') { continue; }
      const title = getPath(englishEntry, ['title']);
      const description = getPath(englishEntry, ['description']);
      if (typeof title === 'string' || typeof description === 'string') {
        checkToolText(localeKey, localeKey, englishEntry, {
          name: typeof title === 'string' ? title : '',
          description: typeof description === 'string' ? description : '',
        });
      }
    }

    const englishCategories = getPath(englishTools, ['categories']) as Record<string, unknown>;
    for (const categoryKey of Object.keys(englishCategories)) {
      checkCategory(categoryKey);
    }

    for (const tool of externalCatalogTools) {
      const localeKey = tool.path.replace(/\//g, '');
      const englishEntry = getPath(englishTools, [localeKey]);
      checkToolText(`${tool.catalog}:${tool.path}`, localeKey, englishEntry, tool);
      checkCategory(tool.category || 'Development');
    }

    expect({ incomplete, untranslated }).toEqual({ incomplete: [], untranslated: [] });
  });

  it('has Portuguese files and translations for each tool-specific English locale', () => {
    const missing: string[] = [];
    const duplicates: string[] = [];

    for (const { directory, en, pt, ptPath } of toolLocaleValues) {
      if (!pt) {
        missing.push(ptPath);
        continue;
      }
      const enStrings = flattenStrings(en);
      const ptStrings = flattenStrings(pt);
      const toolName = directory.replace(/[\\/]locales$/, '').split(/[\\/]/).at(-1);
      for (const [key, value] of enStrings) {
        const translated = ptStrings.get(key);
        if (translated === undefined || !translated.trim()) {
          missing.push(`${ptPath}:${key}`);
        }
        else if (normalize(value) === normalize(translated)
          && !UNTRANSLATED_BRANDS.has(normalize(translated))
          && isLanguageText(`tools.${toolName}.${key}`, translated)) {
          duplicates.push(`${ptPath}:${key}: ${translated}`);
        }
      }
    }

    expect({ missing, duplicates }).toEqual({ missing: [], duplicates: [] });
  });
});
