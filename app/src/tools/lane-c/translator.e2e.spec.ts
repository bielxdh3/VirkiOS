import { readFileSync } from 'node:fs';
import { type Page, type Route, expect, test } from '@playwright/test';
import { parse } from 'yaml';
import { TRANSLATOR_MODEL_FILES, brokenDecoder } from './translator-model.fixture';

const en = parse(readFileSync('locales/en.yml', 'utf8')).tools as Record<string, any>;
const texts = en.translator.texts as Record<string, string>;

const CORS = {
  'access-control-allow-origin': '*',
  'cross-origin-resource-policy': 'cross-origin',
};

const LABEL_KEYS: Record<string, string> = {
  af: 'label-afrikaans',
  ar: 'label-arabic',
  cs: 'label-czech',
  da: 'label-danish',
  de: 'label-german',
  en: 'label-english',
  es: 'label-spanish',
  et: 'label-estonian',
  fi: 'label-finnish',
  fr: 'label-french',
  hi: 'label-hindi',
  hu: 'label-hungarian',
  id: 'label-indonesian',
  it: 'label-italian',
  ja: 'label-japanese',
  ko: 'label-korean',
  nl: 'label-dutch',
  no: 'label-norwegian',
  pl: 'label-polish',
  ro: 'label-romanian',
  ru: 'label-russian',
  sv: 'label-swedish',
  th: 'label-thai',
  tr: 'label-turkish',
  uk: 'label-ukrainian',
  vi: 'label-vietnamese',
  zh: 'label-chinese',
};

// Xhosa is offered by the tool but has no translated label, so it falls back to its code.
const LANG_LABELS: Record<string, string> = Object.fromEntries(
  [...Object.keys(LABEL_KEYS), 'xh'].map((code) => [code, LABEL_KEYS[code] ? texts[LABEL_KEYS[code]!] : code]),
);

// The language pairs the tool offers, in menu order. Japanese is `ja` in the UI,
// but Marian's model repository uses `jap` in the model ID.
const LANG_PAIRS: Record<string, string[]> = {
  af: ['en'],
  ar: ['en'],
  cs: ['en'],
  da: ['de', 'en'],
  de: ['en', 'es', 'fr'],
  en: ['af', 'ar', 'cs', 'da', 'de', 'es', 'fi', 'fr', 'hi', 'hu', 'id', 'it', 'ja', 'nl', 'ro', 'ru', 'sv', 'uk', 'vi', 'xh', 'zh'],
  es: ['de', 'en', 'fr', 'it', 'ru'],
  et: ['en'],
  fi: ['de', 'en'],
  fr: ['de', 'en', 'es', 'ro', 'ru'],
  hi: ['en'],
  hu: ['en'],
  id: ['en'],
  it: ['en', 'es', 'fr'],
  ja: ['en'],
  ko: ['en'],
  nl: ['en', 'fr'],
  no: ['de'],
  pl: ['en'],
  ro: ['fr'],
  ru: ['en', 'es', 'fr', 'uk'],
  sv: ['en'],
  th: ['en'],
  tr: ['en'],
  uk: ['en', 'ru'],
  vi: ['en'],
  xh: ['en'],
  zh: ['en'],
};

const ALL_PAIRS = Object.entries(LANG_PAIRS).flatMap(([source, targets]) =>
  targets.map((target) => ({ source, target })),
);

const MODEL_CODE_BY_LANGUAGE: Record<string, string> = { ja: 'jap' };
const modelIdForPair = (source: string, target: string) =>
  `Xenova/opus-mt-${source}-${MODEL_CODE_BY_LANGUAGE[target] ?? target}`;
const SUPPORTED_MODEL_IDS = new Set(ALL_PAIRS.map(({ source, target }) => modelIdForPair(source, target)));

const MODEL_FILES = [
  'tokenizer.json',
  'tokenizer_config.json',
  'config.json',
  'onnx/encoder_model.onnx',
  'onnx/decoder_model_merged.onnx',
  'generation_config.json',
];

const OUTPUT_HELLO = 'fr-hello fr-le fr-world';
const OUTPUT_GOODBYE = 'fr-bye fr-again';
const OUTPUT_ALPHA = 'fr-alpha fr-end';
const OUTPUT_UNKNOWN = 'fr-unknown';

function selectFor(page: Page, label: string) {
  return page.getByText(label, { exact: true }).locator('..');
}

function triggerFor(page: Page, label: string) {
  return selectFor(page, label).locator('.c-select-input');
}

async function chooseOption(page: Page, label: string, option: string) {
  const select = selectFor(page, label);
  const trigger = select.locator('.c-select-input');
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await trigger.click();
  const search = select.getByPlaceholder('Search...', { exact: true });
  await expect(search).toBeVisible();
  await search.fill(option);
  const entry = select.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await expect(trigger).toContainText(option, { useInnerText: true });
}

async function optionLabels(page: Page, label: string) {
  const select = selectFor(page, label);
  const trigger = select.locator('.c-select-input');
  await trigger.click();
  const options = select.locator('.c-select-dropdown-option:visible');
  await expect(options.first()).toBeVisible();
  const labels = (await options.allInnerTexts()).map((text) => text.trim());
  await trigger.click();
  await expect(options).toHaveCount(0);
  return labels;
}

interface ModelFixtureOptions {
  delayFirst?: number;
  failFirst?: { file: string; status: number };
  brokenPairs?: string[];
}

async function installModelFixture(page: Page, options: ModelFixtureOptions = {}) {
  const requested: string[] = [];
  const handler = async (route: Route) => {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    const url = request.url();
    requested.push(url);
    const match = url.match(/Xenova\/opus-mt-([a-z]+)-([a-z]+)\/resolve\/main\/(.+)$/);
    if (!match) {
      await route.fulfill({ status: 404, headers: CORS, body: 'missing model path' });
      return;
    }
    const pair = `${match[1]}-${match[2]}`;
    if (!SUPPORTED_MODEL_IDS.has(`Xenova/opus-mt-${pair}`)) {
      await route.fulfill({ status: 404, headers: CORS, body: 'unsupported model' });
      return;
    }
    const file = match[3];
    if (requested.length === 1 && options.delayFirst) {
      await new Promise((resolve) => setTimeout(resolve, options.delayFirst));
    }
    if (options.failFirst && options.failFirst.file === file) {
      await route.fulfill({ status: options.failFirst.status, headers: CORS, body: 'fixture failure' });
      return;
    }
    const bytes = file === 'onnx/decoder_model_merged.onnx' && options.brokenPairs?.includes(pair)
      ? brokenDecoder()
      : TRANSLATOR_MODEL_FILES[file];
    if (bytes === undefined) {
      await route.fulfill({ status: 404, headers: CORS, body: 'missing file' });
      return;
    }
    const body = typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : bytes;
    await route.fulfill({
      status: 200,
      headers: {
        ...CORS,
        'content-type': file.endsWith('.json') ? 'application/json' : 'application/octet-stream',
        'content-length': String(body.length),
      },
      body,
    });
  };
  await page.route('**/resolve/main/**', handler);
  return requested;
}

function modelsIn(requested: string[], modelId: string) {
  return requested.filter((url) => url.includes(`/${modelId}/resolve/main/`));
}

async function waitForTranslation(page: Page, expected: string) {
  await expect(page.getByTestId('area-content')).toHaveText(expected);
}

test.describe('translator', () => {
  test('lists every source and target language option, auto-corrects invalid targets and ignores empty input', async ({ page }) => {
    test.setTimeout(180_000);
    const requested = await installModelFixture(page);
    await page.route('**/tools-settings.json', (route) => route.fulfill({ json: {} }));
    await page.goto('/translator');
    await expect(page.locator('.c-alert')).toHaveCount(0);
    await expect(page.getByTestId('area-content')).toHaveCount(0);

    await expect(triggerFor(page, texts['label-from'])).toContainText(LANG_LABELS.en, { useInnerText: true });
    await expect(triggerFor(page, texts['label-to'])).toContainText(LANG_LABELS.fr, { useInnerText: true });

    const sourceLabels = await optionLabels(page, texts['label-from']);
    expect(sourceLabels).toEqual(Object.keys(LANG_PAIRS).map((code) => LANG_LABELS[code]));
    expect(sourceLabels).not.toContain('jap');
    expect(sourceLabels).toContain('Japanese');

    const input = page.getByPlaceholder(texts['placeholder-enter-text-to-translate'], { exact: true });
    await expect(input).toBeVisible();
    await page.getByRole('button', { name: texts['tag-translate'], exact: true }).click();
    await expect(page.locator('.c-alert')).toHaveCount(0);
    await expect(page.getByTestId('area-content')).toHaveCount(0);
    expect(requested).toHaveLength(0);

    let currentTarget = 'fr';
    for (const [source, targets] of Object.entries(LANG_PAIRS)) {
      await chooseOption(page, texts['label-from'], LANG_LABELS[source]);
      const expectedLabels = targets.map((code) => LANG_LABELS[code]);
      const targetLabels = await optionLabels(page, texts['label-to']);
      expect(targetLabels).toEqual(expectedLabels);
      if (!targets.includes(currentTarget)) {
        currentTarget = targets[0]!;
      }
      await expect(triggerFor(page, texts['label-to'])).toContainText(LANG_LABELS[currentTarget], { useInnerText: true });
      // The router omits a query parameter when it equals the tool's default (en -> fr).
      await expect.poll(() => new URL(page.url()).searchParams.get('from')).toBe(source === 'en' ? null : source);
      await expect.poll(() => new URL(page.url()).searchParams.get('to')).toBe(currentTarget === 'fr' ? null : currentTarget);
    }

    // Invalid target query parameter falls back to the first target for the source.
    // Clear storage first: the default source `en` only comes from the query when storage has no earlier choice.
    await page.evaluate(() => localStorage.clear());
    await page.goto('/translator?from=en&to=zzz');
    await expect(triggerFor(page, texts['label-from'])).toContainText(LANG_LABELS.en, { useInnerText: true });
    await expect(triggerFor(page, texts['label-to'])).toContainText(LANG_LABELS.af, { useInnerText: true });
    await expect.poll(() => new URL(page.url()).searchParams.get('to')).toBe('af');

    // A ceiling target (English -> Japanese) round-trips through URL parameters and storage.
    await page.goto('/translator?from=en&to=ja');
    await expect(triggerFor(page, texts['label-from'])).toContainText(LANG_LABELS.en, { useInnerText: true });
    await expect(triggerFor(page, texts['label-to'])).toContainText(LANG_LABELS.ja, { useInnerText: true });
    await chooseOption(page, texts['label-from'], LANG_LABELS.de);
    await expect(triggerFor(page, texts['label-to'])).toContainText(LANG_LABELS.en, { useInnerText: true });
    await expect.poll(() => new URL(page.url()).searchParams.get('from')).toBe('de');
    await expect.poll(() => new URL(page.url()).searchParams.get('to')).toBe('en');
    expect(await page.evaluate(() => localStorage.getItem('translator:from'))).toBe('de');
    expect(await page.evaluate(() => localStorage.getItem('translator:to'))).toBe('en');

    await page.goto('/translator');
    await expect(triggerFor(page, texts['label-from'])).toContainText(LANG_LABELS.de, { useInnerText: true });
    await expect(triggerFor(page, texts['label-to'])).toContainText(LANG_LABELS.en, { useInnerText: true });
    expect(requested).toHaveLength(0);
  });

  for (const [index, pairs] of [ALL_PAIRS.slice(0, 23), ALL_PAIRS.slice(23, 46), ALL_PAIRS.slice(46)].entries()) {
    test(`translates real text through the browser ONNX pipeline for language pairs group ${index + 1}`, async ({ page }) => {
      test.setTimeout(180_000);
      const requested = await installModelFixture(page);
      await page.route('**/tools-settings.json', (route) => route.fulfill({ json: {} }));
      await page.goto('/translator');
      const input = page.getByPlaceholder(texts['placeholder-enter-text-to-translate'], { exact: true });
      const translate = page.getByRole('button', { name: texts['tag-translate'], exact: true });
      await input.fill('hello world');

      let source = 'en';
      let target = 'fr';
      for (const pair of pairs) {
        if (pair.source !== source) {
          await chooseOption(page, texts['label-from'], LANG_LABELS[pair.source]);
          source = pair.source;
          const targets = LANG_PAIRS[source]!;
          if (!targets.includes(target)) {
            target = targets[0]!;
          }
        }
        await chooseOption(page, texts['label-to'], LANG_LABELS[pair.target]);
        target = pair.target;
        const modelId = modelIdForPair(pair.source, pair.target);
        const previous = modelsIn(requested, modelId);
        expect(previous).toHaveLength(0);
        await translate.click();
        await expect(page.getByTestId('area-content')).toHaveCount(0);
        await expect.poll(() => modelsIn(requested, modelId).length).toBe(MODEL_FILES.length);
        if (pair.source === 'en' && pair.target === 'ja') {
          expect(modelsIn(requested, 'Xenova/opus-mt-en-ja')).toHaveLength(0);
          expect(modelsIn(requested, 'Xenova/opus-mt-en-jap')).toHaveLength(MODEL_FILES.length);
        }
        const requestedFiles = (modelsIn(requested, modelId))
          .map((url) => url.split('/resolve/main/')[1])
          .sort();
        expect(requestedFiles).toEqual([...MODEL_FILES].sort());
        await waitForTranslation(page, OUTPUT_HELLO);
        await expect(translate).toBeEnabled();
        await expect(page.locator('.c-alert')).toHaveCount(0);
      }
      expect(requested).toHaveLength(pairs.length * MODEL_FILES.length);
    });
  }

  test('shows loading, reuses the loaded model and produces every deterministic decoder output', async ({ page }) => {
    const requested = await installModelFixture(page, { delayFirst: 1500 });
    await page.route('**/tools-settings.json', (route) => route.fulfill({ json: {} }));
    await page.goto('/translator');
    const input = page.getByPlaceholder(texts['placeholder-enter-text-to-translate'], { exact: true });
    const translate = page.getByRole('button', { name: texts['tag-translate'], exact: true });

    await input.fill('hello world');
    await translate.click();
    await expect(page.getByText('Loading translation model...', { exact: true })).toBeVisible();
    await expect(translate).toBeDisabled();
    await waitForTranslation(page, OUTPUT_HELLO);
    await expect(translate).toBeEnabled();
    await expect(page.getByText('Loading translation model...', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Translating...', { exact: true })).toHaveCount(0);
    expect((modelsIn(requested, 'Xenova/opus-mt-en-fr'))
      .map((url) => url.split('/resolve/main/')[1])
      .sort()).toEqual([...MODEL_FILES].sort());

    // Same model is reused for the rest of the outputs; no more model downloads happen.
    const cases: [string, string][] = [
      ['goodbye', OUTPUT_GOODBYE],
      ['alpha', OUTPUT_ALPHA],
      ['beta test world', OUTPUT_UNKNOWN],
      ['unknownword', OUTPUT_UNKNOWN],
      ['hello world', OUTPUT_HELLO],
      ['goodbye alpha hello', OUTPUT_HELLO],
    ];
    for (const [text, expected] of cases) {
      await input.fill(text);
      await translate.click();
      await waitForTranslation(page, expected);
      await expect(translate).toBeEnabled();
      await expect(page.locator('.c-alert')).toHaveCount(0);
    }
    expect(requested).toHaveLength(MODEL_FILES.length);

    // Empty text returns before clearing or translating.
    await input.fill('');
    await translate.click();
    await expect(page.getByTestId('area-content')).toHaveText(OUTPUT_HELLO);
    await expect(page.locator('.c-alert')).toHaveCount(0);
    expect(requested).toHaveLength(MODEL_FILES.length);
  });

  test('reports model loading failure, retries after recovery and reports translation failure', async ({ page }) => {
    let fail = true;
    const requested: string[] = [];
    await page.route('**/resolve/main/**', async (route) => {
      const url = route.request().url();
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: CORS });
        return;
      }
      requested.push(url);
      const file = url.split('/resolve/main/')[1]!;
      if (fail && file === 'tokenizer.json') {
        await route.fulfill({ status: 404, headers: CORS, body: 'missing tokenizer' });
        return;
      }
      const bytes = TRANSLATOR_MODEL_FILES[file]!;
      const body = typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : bytes;
      await route.fulfill({
        status: 200,
        headers: {
          ...CORS,
          'content-type': file.endsWith('.json') ? 'application/json' : 'application/octet-stream',
        },
        body,
      });
    });
    await page.route('**/tools-settings.json', (route) => route.fulfill({ json: {} }));
    await page.goto('/translator');
    const input = page.getByPlaceholder(texts['placeholder-enter-text-to-translate'], { exact: true });
    const translate = page.getByRole('button', { name: texts['tag-translate'], exact: true });
    const tokenizerUrl = 'https://huggingface.co/Xenova/opus-mt-en-fr/resolve/main/tokenizer.json';

    await input.fill('hello world');
    await translate.click();
    await expect(page.locator('.c-alert')).toHaveText(
      `Model loading failed: Error: Could not locate file: "${tokenizerUrl}".`,
    );
    await expect(page.getByTestId('area-content')).toHaveCount(0);
    await expect(translate).toBeEnabled();
    expect(requested).toContain(tokenizerUrl);

    fail = false;
    await translate.click();
    await waitForTranslation(page, OUTPUT_HELLO);
    await expect(page.locator('.c-alert')).toHaveCount(0);

    // A model that loads but fails during inference is reported as a translation failure.
    await page.unroute('**/resolve/main/**');
    await page.goto('/translator?from=en&to=es');
    const requestedBroken = await installModelFixture(page, { brokenPairs: ['en-es'] });
    await chooseOption(page, texts['label-from'], LANG_LABELS.en);
    await chooseOption(page, texts['label-to'], LANG_LABELS.es);
    await input.fill('hello world');
    await translate.click();
    await expect(page.locator('.c-alert')).toHaveText(
      "Translation failed: TypeError: Cannot read properties of undefined (reading 'slice')",
    );
    await expect(page.getByTestId('area-content')).toHaveCount(0);
    await expect(translate).toBeEnabled();
    expect((modelsIn(requestedBroken, 'Xenova/opus-mt-en-es')).length).toBe(MODEL_FILES.length);
  });

  test('loads models from an absolute models mirror configured in tools-settings', async ({ page }) => {
    const requested = await installModelFixture(page);
    await page.route('**/tools-settings.json', (route) =>
      route.fulfill({ json: { transformers: { 'models-url': 'https://mirror.test/hub/' } } }),
    );
    await page.goto('/translator');
    const input = page.getByPlaceholder(texts['placeholder-enter-text-to-translate'], { exact: true });
    const translate = page.getByRole('button', { name: texts['tag-translate'], exact: true });
    await input.fill('hello world');
    await translate.click();
    await waitForTranslation(page, OUTPUT_HELLO);
    expect(requested).toHaveLength(MODEL_FILES.length);
    expect(requested.every((url) => url.startsWith('https://mirror.test/hub/Xenova/opus-mt-en-fr/resolve/main/'))).toBe(true);
    expect(requested.map((url) => url.split('/resolve/main/')[1]).sort()).toEqual([...MODEL_FILES].sort());
  });

  test('loads models from a relative models mirror configured in tools-settings', async ({ page }) => {
    await page.route('**/tools-settings.json', (route) =>
      route.fulfill({ json: { transformers: { 'models-url': '/mirror-models/' } } }),
    );
    const relativeRequested: string[] = [];
    await page.unroute('**/resolve/main/**');
    await page.route('**/resolve/main/**', async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: CORS });
        return;
      }
      const url = route.request().url();
      relativeRequested.push(url);
      const file = url.split('/resolve/main/')[1]!;
      const bytes = TRANSLATOR_MODEL_FILES[file];
      if (bytes === undefined) {
        await route.fulfill({ status: 404, headers: CORS, body: 'missing' });
        return;
      }
      const body = typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : bytes;
      await route.fulfill({
        status: 200,
        headers: {
          ...CORS,
          'content-type': file.endsWith('.json') ? 'application/json' : 'application/octet-stream',
        },
        body,
      });
    });
    await page.goto('/translator');
    const input = page.getByPlaceholder(texts['placeholder-enter-text-to-translate'], { exact: true });
    const translate = page.getByRole('button', { name: texts['tag-translate'], exact: true });
    await input.fill('hello world');
    await translate.click();
    await waitForTranslation(page, OUTPUT_HELLO);
    expect(relativeRequested).toHaveLength(MODEL_FILES.length);
    expect(
      relativeRequested.every((url) =>
        url.startsWith('http://localhost:5050/mirror-models/Xenova/opus-mt-en-fr/resolve/main/'),
      ),
    ).toBe(true);
    expect(relativeRequested.map((url) => url.split('/resolve/main/')[1]).sort()).toEqual([...MODEL_FILES].sort());
  });
});
