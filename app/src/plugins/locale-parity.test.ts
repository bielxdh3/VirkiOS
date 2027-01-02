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
const normalizeLocaleValue = (value: string) => normalize(value).toLocaleLowerCase('en-US');
const UNTRANSLATED_BRANDS = new Set(['base64', 'cyberchef', 'json', 'pdf', 'uuid']);
const isUntranslatedCatalogCopy = (translated: string, english: string) => {
  const normalized = normalizeLocaleValue(translated);
  return normalized === normalizeLocaleValue(english) && !UNTRANSLATED_BRANDS.has(normalized);
};
// Language-neutral examples, technical terms, and Portuguese words shared with English.
const ALLOWED_IDENTICAL_TOOL_LOCALE_VALUES = new Set([
  'api',
  'base64',
  'csv',
  'docker',
  'github',
  'html',
  'http',
  'https',
  'ip',
  'ipv4',
  'ipv6',
  'json',
  'jwt',
  'linux',
  'markdown',
  'nfs',
  'oauth',
  'pdf',
  'postgresql',
  'regex',
  'sql',
  'sqlite',
  'tcp',
  'tls',
  'tsv',
  'udp',
  'url',
  'utf-8',
  'uuid',
  'xml',
  '192.168.1.0/24, 10.0.0.1, 2001:db8::1...',
  'broadcast',
  'hexadecimal',
  'octal',
  'nat64 (64:ff9b::/96)',
  'loopback',
  'link-local',
  'multicast',
  'global',
  'total',
]);
const isUntranslatedToolLocaleValue = (english: string, translated: string) =>
  normalizeLocaleValue(english) === normalizeLocaleValue(translated)
  && !ALLOWED_IDENTICAL_TOOL_LOCALE_VALUES.has(normalizeLocaleValue(translated));
const SUBAPP_PREFIXES = new Set(['/pdf/', '/cyberchef/', '/omni/', '/whisper/']);
const enMessages = parse(read('en')) as Record<string, unknown>;
const ptMessages = parse(read('pt')) as Record<string, unknown>;

const getPath = (root: unknown, path: string[]) =>
  path.reduce<unknown>((value, key) => (value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined), root);

const externalCatalogTools = readdirSync(join(__dirname, '../external-tools'))
  .filter((name) => name.endsWith('.json'))
  .flatMap((name) => {
    const catalog = JSON.parse(readFileSync(join(__dirname, '../external-tools', name), 'utf8')) as {
      showcase?: boolean;
      prefix?: string;
      tools?: Array<{ name: string; description?: string; path: string; category: string }>;
    };
    const showcasedSubapp = catalog.showcase && SUBAPP_PREFIXES.has(catalog.prefix ?? '');
    return catalog.showcase && !showcasedSubapp ? [] : (catalog.tools ?? []).map((tool) => ({ ...tool, catalog: name }));
  });

const toolLocaleDirectories = readdirSync(join(__dirname, '../tools'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => join(__dirname, '../tools', entry.name, 'locales'))
  .filter((directory) => existsSync(join(directory, 'en.yml')));

const toolLocaleValues = toolLocaleDirectories.map((directory) => ({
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

  it('detects catalog copy that differs only by case or spacing while allowing brand names', () => {
    expect(isUntranslatedCatalogCopy('PDF Multi Tool', ' pdf   multi tool ')).toBe(true);
    expect(isUntranslatedCatalogCopy('cyberchef', 'CyberChef')).toBe(false);
  });

  it('detects case-only tool locale copies and permits explicit unchanged terms', () => {
    expect(isUntranslatedToolLocaleValue('Mount filesystem as read-only.', ' mount FILESYSTEM as read-only.')).toBe(true);
    expect(isUntranslatedToolLocaleValue('Hexadecimal', ' HEXADECIMAL ')).toBe(false);
  });

  it('every en key exists in pt', () => {
    expect([...enKeys].filter((k) => !ptKeys.has(k))).toEqual([]);
  });

  it('every pt key exists in en', () => {
    expect([...ptKeys].filter((k) => !enKeys.has(k))).toEqual([]);
  });

  it('warns users that legacy Office conversions keep text only', () => {
    const warning = {
      en: "Only text is kept. Drawings, images, and layout are lost. Some characters may appear as '?'.",
      pt: "Somente o texto é mantido. Desenhos, imagens e o layout são perdidos. Alguns caracteres podem aparecer como '?'.",
    };
    for (const tool of ['pdfwpd-to-pdf', 'pdfwps-to-pdf', 'pdfpub-to-pdf', 'pdfvsd-to-pdf']) {
      expect(getPath(enMessages, ['tools', tool, 'description'])).toContain(warning.en);
      expect(getPath(ptMessages, ['tools', tool, 'description'])).toContain(warning.pt);
    }
  });

  it('has Portuguese names, descriptions, and categories for root and external catalog entries', () => {
    const incomplete: string[] = [];
    const untranslated: string[] = [];
    const englishTools = getPath(enMessages, ['tools']) as Record<string, unknown>;
    const portugueseTools = getPath(ptMessages, ['tools']) as Record<string, unknown>;

    const checkToolText = (catalogPath: string, localeKey: string, englishEntry: unknown, fallback: { name: string; description?: string }, requireEnglishLocale = false) => {
      const englishTitle = getPath(englishEntry, ['title']);
      const englishDescription = getPath(englishEntry, ['description']);
      if (requireEnglishLocale && (typeof englishTitle !== 'string' || !englishTitle.trim() || typeof englishDescription !== 'string' || !englishDescription.trim())) {
        incomplete.push(`${catalogPath} (English title/description)`);
      }
      const portugueseEntry = getPath(portugueseTools, [localeKey]);
      const title = getPath(portugueseEntry, ['title']);
      const description = getPath(portugueseEntry, ['description']);
      if (typeof title !== 'string' || !title.trim() || typeof description !== 'string' || !description.trim()) {
        incomplete.push(`${catalogPath} (${!title ? 'title' : ''}${!title && !description ? ', ' : ''}${!description ? 'description' : ''})`);
      }

      const englishCatalogTitle = typeof englishTitle === 'string' ? englishTitle : fallback.name;
      const englishCatalogDescription = typeof englishDescription === 'string' ? englishDescription : fallback.description;
      if (typeof title === 'string' && isUntranslatedCatalogCopy(title, englishCatalogTitle)) {
        untranslated.push(`${catalogPath} title: ${title}`);
      }
      if (typeof description === 'string' && typeof englishCatalogDescription === 'string' && isUntranslatedCatalogCopy(description, englishCatalogDescription)) {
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
      if (typeof translatedCategory === 'string' && isUntranslatedCatalogCopy(translatedCategory, englishCategoryValue)) {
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
      checkToolText(`${tool.catalog}:${tool.path}`, localeKey, englishEntry, tool, true);
      checkCategory(tool.category || 'Development');
    }

    expect({ incomplete, untranslated }).toEqual({ incomplete: [], untranslated: [] });
  });

  it('has Portuguese files and translations for each tool-specific English locale', () => {
    const missing: string[] = [];
    const untranslated: string[] = [];

    for (const { en, pt, ptPath } of toolLocaleValues) {
      if (!pt) {
        missing.push(ptPath);
        continue;
      }
      const enStrings = flattenStrings(en);
      const ptStrings = flattenStrings(pt);
      for (const key of enStrings.keys()) {
        const english = enStrings.get(key) ?? '';
        const translated = ptStrings.get(key);
        if (translated === undefined || !translated.trim()) {
          missing.push(`${ptPath}:${key}`);
        } else if (isUntranslatedToolLocaleValue(english, translated)) {
          untranslated.push(`${ptPath}:${key}: ${translated}`);
        }
      }
    }

    expect({ missing, untranslated }).toEqual({ missing: [], untranslated: [] });
  });
});
