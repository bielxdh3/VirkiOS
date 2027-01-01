import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const loremLanguages = JSON.parse(
  readFileSync('src/tools/lorem-ipsum-generator/lorem-ipsum.i18n.json', 'utf8'),
) as Array<{ languages: string[]; loremIpsum: string }>;

function vocabularyFor(language: string) {
  const entry = loremLanguages.find(item => item.languages.includes(language));
  if (!entry) {
    throw new Error(`No lorem vocabulary for ${language}`);
  }
  return entry.loremIpsum.split(' ');
}

function sentenceCandidates(language: string) {
  return new Set(
    vocabularyFor(language).map(word => `${word.charAt(0).toUpperCase()}${word.slice(1)}.`),
  );
}

async function mockClipboard(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as unknown as { copiedText: string }).copiedText = text;
        },
      },
    });
  });
}

test.describe('Text - rune-converter', () => {
  const tool = texts('rune-converter');
  const layouts = [
    { option: 'YoungerFutharkLong', input: 'futhark', runes: 'ᚠᚢᛏᚼᛅᚱᚴ', reverse: 'futhark' },
    { option: 'YoungerFutharkShort', input: 'futhark', runes: 'ᚠᚢᛐᚽᛆᚱᚴ', reverse: 'futhark' },
    { option: 'ElderFuthark', input: 'futhark', runes: 'ᚠᚢᛏᚻᚨᚱᚲ', reverse: 'futhark' },
    { option: 'MedievalFuthork', input: 'futhark', runes: 'ᚠᚢᛏᚼᛆᚱᚴ', reverse: 'futhark' },
    { option: 'Futhorc', input: 'futharc', runes: 'ᚠᚢᛏᚻᚪᚱᚳ', reverse: 'futharc' },
    { option: 'StavelessFuthark', input: 'futhark', runes: 'ᛙ╮⸍ᚽ⸝◟ᛍ', reverse: 'futhark' },
  ];

  test('converts text and runes for all six layouts, keeps punctuation, and copies both directions', async ({ page }) => {
    await mockClipboard(page);
    await page.goto('/rune-converter');
    const textInput = page.getByPlaceholder(tool['placeholder-e-g-hello-avengers']);
    const runesInput = page.getByPlaceholder(tool['placeholder-input-runes']);
    const runesOutput = page.getByTestId('text-to-runes-output');
    const textOutput = page.getByTestId('runes-to-text-output');
    const runeSelect = page.locator('.tool-content .c-select-input');

    await expect(runesOutput).toHaveValue('');
    await expect(textOutput).toHaveValue('');
    await expect(page.getByRole('button', { name: tool['tag-copy-runes-to-clipboard'], exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: tool['tag-copy-text-to-clipboard'], exact: true })).toBeDisabled();

    for (const [index, layout] of layouts.entries()) {
      await runeSelect.click();
      const menu = page.locator('.c-select-dropdown-option:visible');
      if (index === 0) {
        await expect.poll(() => menu.allTextContents()).toEqual(layouts.map(item => item.option));
      }
      await menu.getByText(layout.option, { exact: true }).click();
      await expect(menu).toHaveCount(0);

      await textInput.fill(layout.input);
      await expect(runesOutput).toHaveValue(layout.runes);
      await runesInput.fill(layout.runes);
      await expect(textOutput).toHaveValue(layout.reverse);
    }

    await runeSelect.click();
    await page.locator('.c-select-dropdown-option:visible').getByText('YoungerFutharkLong', { exact: true }).click();
    await textInput.fill('futhark a!');
    await expect(runesOutput).toHaveValue('ᚠᚢᛏᚼᛅᚱᚴ:ᛅ!');
    await runesInput.fill('ᚠᚢᛏᚼᛅᚱᚴ:ᛅ!');
    await expect(textOutput).toHaveValue('futhark a!');

    await page.getByRole('button', { name: tool['tag-copy-runes-to-clipboard'], exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { copiedText: string }).copiedText)).toBe('ᚠᚢᛏᚼᛅᚱᚴ:ᛅ!');
    await page.getByRole('button', { name: tool['tag-copy-text-to-clipboard'], exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { copiedText: string }).copiedText)).toBe('futhark a!');

    await textInput.fill('');
    await runesInput.fill('');
    await expect(runesOutput).toHaveValue('');
    await expect(textOutput).toHaveValue('');
  });
});

test.describe('Text - lorem-ipsum-generator', () => {
  const tool = texts('lorem-ipsum-generator');
  const firstSentence = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
  const output = (page: Page) => page.getByPlaceholder(tool['placeholder-your-lorem-ipsum']);

  test('generates exact fixed and HTML paragraphs, and accepts a second paragraph', async ({ page }) => {
    await page.goto('/lorem-ipsum-generator?paragraphs=1&sentences=[1,1]&words=[1,1]');
    await expect(output(page)).toHaveValue(firstSentence);

    const htmlSwitch = page.locator('.n-form-item').filter({ hasText: tool['label-as-html'] }).getByRole('switch');
    await htmlSwitch.click();
    await expect(output(page)).toHaveValue(`<p>${firstSentence}</p>`);
    await htmlSwitch.click();
    await expect(output(page)).toHaveValue(firstSentence);

    await page.goto('/lorem-ipsum-generator?paragraphs=2&sentences=[1,1]&words=[1,1]');
    const paragraphs = (await output(page).inputValue()).split('\n\n');
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toBe(firstSentence);
    expect(sentenceCandidates('English').has(paragraphs[1]!)).toBe(true);
  });

  test('builds sentences in French and Chinese without the fixed Latin opener', async ({ page }) => {
    await page.goto('/lorem-ipsum-generator?paragraphs=1&sentences=[1,1]&words=[1,1]&lang=French');
    await page.locator('.n-form-item').filter({ hasText: tool['label-start-with-lorem-ipsum'] }).getByRole('switch').click();
    const french = await output(page).inputValue();
    expect(french).not.toBe(firstSentence);
    expect(sentenceCandidates('French').has(french)).toBe(true);

    await page.goto('/lorem-ipsum-generator?paragraphs=1&sentences=[1,1]&words=[1,1]&lang=Chinese');
    await page.locator('.n-form-item').filter({ hasText: tool['label-start-with-lorem-ipsum'] }).getByRole('switch').click();
    const chinese = await output(page).inputValue();
    expect(chinese).toMatch(/\p{Script=Han}/u);
    expect(chinese).not.toMatch(/[A-Za-z]/);
  });

  test('moves the paragraph slider, copies the exact output, and refreshes', async ({ page }) => {
    await mockClipboard(page);
    await page.goto('/lorem-ipsum-generator');
    const sliders = page.getByRole('slider');
    await expect(sliders).toHaveCount(5);
    await expect(sliders.nth(0)).toHaveAttribute('aria-valuenow', '1');
    await expect(sliders.nth(1)).toHaveAttribute('aria-valuenow', '3');
    await expect(sliders.nth(2)).toHaveAttribute('aria-valuenow', '8');
    await expect(sliders.nth(3)).toHaveAttribute('aria-valuenow', '8');
    await expect(sliders.nth(4)).toHaveAttribute('aria-valuenow', '15');

    await sliders.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(sliders.nth(0)).toHaveAttribute('aria-valuenow', '2');
    const value = await output(page).inputValue();
    const paragraphs = value.split('\n\n');
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toMatch(new RegExp(`^${firstSentence.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));

    await page.getByRole('button', { name: tool['tag-copy'], exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { copiedText: string }).copiedText)).toBe(value);

    await page.getByRole('button', { name: tool['tag-refresh'], exact: true }).click();
    const refreshed = await output(page).inputValue();
    expect(refreshed.startsWith(firstSentence)).toBe(true);
    expect(refreshed.split('\n\n')).toHaveLength(2);
  });
});

test.describe('Text - text-diff', () => {
  const tool = texts('text-diff');
  const editors = (page: Page) =>
    page.locator('.monaco-diff-editor .editor.original .monaco-editor, .monaco-diff-editor .editor.modified .monaco-editor');
  const diffDecorations = (page: Page) =>
    page.locator('.monaco-diff-editor .char-insert, .monaco-diff-editor .char-delete, .monaco-diff-editor .line-insert, .monaco-diff-editor .line-delete');

  async function replaceSide(page: Page, side: number, value: string) {
    const editor = editors(page).nth(side);
    await expect(editor.locator('.view-lines')).toBeVisible();
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.evaluate((text) => navigator.clipboard.writeText(text), value);
    await editor.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Control+V');
    await expect
      .poll(async () => (await editor.locator('.view-line').allInnerTexts()).join('\n').replace(/\u00a0/g, ' '))
      .toBe(value);
  }

  test('shows the edited text and exact change decorations', async ({ page }) => {
    await page.goto('/text-diff');
    await expect(editors(page)).toHaveCount(2);
    await expect(page.getByText(tool['tag-word-wrap'], { exact: true })).toBeVisible();
    await expect(page.getByText(tool['tag-ignore-whitespaces'], { exact: true })).toBeVisible();

    await replaceSide(page, 0, 'alpha\nbeta');
    await replaceSide(page, 1, 'alpha\nbeta');
    await expect(diffDecorations(page)).toHaveCount(0);

    await replaceSide(page, 1, 'alpha\nBETA');
    await expect.poll(() => diffDecorations(page).count()).toBeGreaterThan(0);
    await expect(editors(page).nth(0).locator('.view-line').nth(1)).toHaveText('beta');
    await expect(editors(page).nth(1).locator('.view-line').nth(1)).toHaveText('BETA');
  });

  test('toggles trailing whitespace and word wrap options', async ({ page }) => {
    await page.goto('/text-diff');
    await expect(editors(page)).toHaveCount(2);
    await replaceSide(page, 0, 'alpha \nbeta');
    await replaceSide(page, 1, 'alpha\nbeta');
    await expect.poll(() => diffDecorations(page).count()).toBeGreaterThan(0);

    const ignore = page.locator('.n-checkbox').filter({ hasText: tool['tag-ignore-whitespaces'] });
    await ignore.click();
    await expect.poll(() => diffDecorations(page).count()).toBe(0);
    await ignore.click();
    await expect.poll(() => diffDecorations(page).count()).toBeGreaterThan(0);

    const longLine = 'x'.repeat(600);
    await replaceSide(page, 0, longLine);
    await replaceSide(page, 1, longLine);
    const modifiedLines = () => editors(page).nth(1).locator('.view-line');
    await expect.poll(() => modifiedLines().count()).toBe(1);

    await page.locator('.n-checkbox').filter({ hasText: tool['tag-word-wrap'] }).click();
    await expect.poll(() => modifiedLines().count()).toBeGreaterThan(1);
  });
});

test.describe('Text - font-compare', () => {
  const tool = texts('font-compare');
  const tabs = en.tools['font-compare'].text;

  function previewStyle(preview: Locator, property: 'fontFamily' | 'fontWeight' | 'fontStyle') {
    return preview.evaluate((element, key) => (element as HTMLElement).style[key], property);
  }

  async function pickNSelect(page: Page, trigger: Locator, option: string) {
    const menu = page.locator('.n-base-select-option:visible');
    await expect(menu).toHaveCount(0);
    await trigger.click();
    await menu.getByText(option, { exact: true }).click();
    await expect(menu).toHaveCount(0);
  }

  async function pickCSelect(page: Page, trigger: Locator, option: string) {
    const menu = page.locator('.c-select-dropdown-option:visible');
    await expect(menu).toHaveCount(0);
    await trigger.click();
    await menu.getByText(option, { exact: true }).click();
    await expect(menu).toHaveCount(0);
  }

  test('shows both sample previews, changes font name and controls, and applies inline CSS', async ({ page }) => {
    await page.goto('/font-compare');
    const previews = page.locator('.font-preview:visible');
    await expect(previews).toHaveCount(2);
    await expect(previews.nth(0)).toHaveText('The quick brown fox jumps over the lazy dog.');
    await expect(previews.nth(1)).toHaveText('The quick brown fox jumps over the lazy dog.');

    await page.locator('summary').click();
    const sampleText = 'Hello Virki';
    await page.getByPlaceholder(tool['placeholder-enter-sample-text']).fill(sampleText);
    await expect(previews.nth(0)).toHaveText(sampleText);
    await expect(previews.nth(1)).toHaveText(sampleText);

    await expect.poll(() => previewStyle(previews.nth(0), 'fontFamily')).toBe('Arial, sans-serif');
    await expect.poll(() => previewStyle(previews.nth(1), 'fontFamily')).toBe('Georgia, serif');

    const firstGridCell = previews.nth(0).locator('xpath=..');
    const secondGridCell = previews.nth(1).locator('xpath=..');

    await pickNSelect(page, firstGridCell.locator('.n-select'), 'Verdana');
    await expect.poll(() => previewStyle(previews.nth(0), 'fontFamily')).toBe('Verdana, sans-serif');

    await pickNSelect(page, secondGridCell.locator('.n-select'), 'Courier New');
    await expect.poll(() => previewStyle(previews.nth(1), 'fontFamily')).toBe('"Courier New", serif');

    const controls = firstGridCell.locator('.c-select-input');
    await expect(controls).toHaveCount(3);
    await pickCSelect(page, controls.nth(0), tool['label-bold']);
    await expect.poll(() => previewStyle(previews.nth(0), 'fontWeight')).toBe('bold');

    await pickCSelect(page, controls.nth(1), tool['label-italic']);
    await expect.poll(() => previewStyle(previews.nth(0), 'fontStyle')).toBe('italic');

    await pickCSelect(page, controls.nth(2), tool['label-monospace']);
    await expect.poll(() => previewStyle(previews.nth(0), 'fontFamily')).toBe('Verdana, monospace');
    await expect.poll(() => previewStyle(previews.nth(1), 'fontWeight')).toBe('normal');

    await page.getByText(tabs['by-inline-css'], { exact: true }).click();
    const css = '@font-face { font-family: "TestFace"; src: local("Arial"); }';
    const cssPlaceholder = tool['placeholder-paste-font-face-css-here'].replaceAll("{'@'}", '@');
    const cssInput = page.locator('.n-tab-pane:visible').getByPlaceholder(cssPlaceholder).first();
    await cssInput.fill(css);
    await cssInput.blur();
    await page.locator('.n-tab-pane:visible').getByPlaceholder(tool['placeholder-font-family-name-from-css']).first().fill('TestFace');
    await expect.poll(() => previewStyle(previews.nth(0), 'fontFamily')).toBe('TestFace, monospace');
    const injected = await page.evaluate(() =>
      [...document.head.querySelectorAll('style')].map(style => style.textContent).filter(text => text?.includes('TestFace')),
    );
    expect(injected).toContain(css);
  });

  test('reports clear errors for a broken font URL, font file, and CSS URL', async ({ page }) => {
    await page.goto('/font-compare');

    await page.getByText(tabs['by-font-url'], { exact: true }).click();
    const pane = page.locator('.n-tab-pane:visible');
    const fontUrl = pane.getByPlaceholder(tool['placeholder-enter-font-url']).first();
    await fontUrl.fill('http://127.0.0.1:1/missing.woff2');
    await fontUrl.blur();
    await expect.poll(() => pane.locator('.c-alert--content').first().innerText()).toBe(tool['error-font-url-load-failed']);

    await page.getByText(tabs['by-font-file'], { exact: true }).click();
    const filePane = page.locator('.n-tab-pane:visible');
    await filePane.locator('input[type=file]').first().setInputFiles({
      name: 'broken.woff',
      mimeType: 'font/woff',
      buffer: Buffer.from('not a font'),
    });
    await expect(filePane.locator('.c-alert--content').first()).toHaveText(tool['error-font-file-load-failed']);

    await page.getByText(tabs['by-css-url'], { exact: true }).click();
    const cssPane = page.locator('.n-tab-pane:visible');
    const cssUrl = cssPane.getByPlaceholder(tool['placeholder-enter-css-url-e-g-https-example-com-fonts-css']).first();
    await cssUrl.fill('http://127.0.0.1:1/missing.css');
    await cssUrl.blur();
    await expect.poll(() => cssPane.locator('.c-alert--content').first().innerText()).toBe(tool['error-css-url-load-failed']);
  });
});