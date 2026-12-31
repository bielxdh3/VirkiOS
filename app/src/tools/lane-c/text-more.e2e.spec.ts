import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

async function chooseNSelect(page: Page, index: number, option: string) {
  const menu = page.locator('.n-base-select-option:visible');
  await expect(menu).toHaveCount(0);
  await page.locator('.tool-content .n-select:visible').nth(index).click();
  await menu.getByText(option, { exact: true }).click();
  await expect(menu).toHaveCount(0);
}

async function chooseCSelect(page: Page, index: number, option: string) {
  const menu = page.locator('.c-select-dropdown-option:visible');
  await expect(menu).toHaveCount(0);
  await page.locator('.tool-content .c-select-input:visible').nth(index).click();
  await menu.getByText(option, { exact: true }).click();
  await expect(menu).toHaveCount(0);
}

test.describe('Text - social-link-sharer', () => {
  const tool = texts('social-link-sharer');
  const url = 'https://example.com/a b?x=1&y=2';
  const title = 'Hi & Bye';
  const description = 'Desc / here';
  const encoded = {
    url: 'https%3A%2F%2Fexample.com%2Fa%20b%3Fx%3D1%26y%3D2',
    title: 'Hi%20%26%20Bye',
    description: 'Desc%20%2F%20here',
  };
  const links: Record<string, string> = {
    Facebook: `https://www.facebook.com/sharer/sharer.php?u=${encoded.url}`,
    Twitter: `https://twitter.com/intent/tweet?url=${encoded.url}&text=${encoded.title}`,
    LinkedIn: `https://www.linkedin.com/shareArticle?mini=true&url=${encoded.url}&title=${encoded.title}&summary=${encoded.description}`,
    Reddit: `https://www.reddit.com/submit?url=${encoded.url}&title=${encoded.title}`,
    WhatsApp: `https://api.whatsapp.com/send?text=${encoded.title}%20${encoded.url}`,
    Telegram: `https://t.me/share/url?url=${encoded.url}&text=${encoded.title}`,
    Email: `mailto:?subject=${encoded.title}&body=${encoded.description}%0A${encoded.url}`,
  };

  test('generates the exact link for all seven platforms and the all-platform list', async ({ page }) => {
    await page.goto('/social-link-sharer');
    await page.getByPlaceholder(tool['placeholder-https-example-com']).fill(url);
    await page.getByPlaceholder(tool['placeholder-amazing-page-title']).fill(title);
    await page.getByPlaceholder(tool['placeholder-brief-description-of-the-page']).fill(description);

    const outputs = page.locator('input[readonly]');
    await expect(outputs).toHaveCount(8);
    await expect(outputs.first()).toHaveValue(links.Facebook);
    const labels = ['Facebook', 'Twitter', 'LinkedIn', 'Reddit', 'WhatsApp', 'Telegram', 'Email'];
    for (const [index, label] of labels.entries()) {
      await expect(outputs.nth(index + 1)).toHaveValue(links[label]);
    }

    for (const platform of ['Twitter', 'LinkedIn', 'Reddit', 'WhatsApp', 'Telegram', 'Email', 'Facebook']) {
      await chooseNSelect(page, 0, platform);
      await expect(outputs.first()).toHaveValue(links[platform]);
    }
  });

  test('copies every platform link with its icon and label', async ({ page }) => {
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
    await page.goto('/social-link-sharer');
    await page.getByPlaceholder(tool['placeholder-https-example-com']).fill(url);
    await page.getByPlaceholder(tool['placeholder-amazing-page-title']).fill(title);
    await page.getByPlaceholder(tool['placeholder-brief-description-of-the-page']).fill(description);
    await page.getByRole('button', { name: tool['tag-copy-all-links'], exact: true }).click();

    const icons: Record<string, string> = {
      Facebook: '📘',
      Twitter: '🐦',
      LinkedIn: '💼',
      Reddit: '👽',
      WhatsApp: '💬',
      Telegram: '✈️',
      Email: '📧',
    };
    const all = ['Facebook', 'Twitter', 'LinkedIn', 'Reddit', 'WhatsApp', 'Telegram', 'Email']
      .map((platform) => `${icons[platform]} ${platform}: ${links[platform]}`)
      .join('\n\n');
    await expect.poll(() => page.evaluate(() => (window as unknown as { copiedText: string }).copiedText)).toBe(all);
  });
});

test.describe('Text - sed-command-generator', () => {
  const tool = texts('sed-command-generator');
  const shown = (page: Page) => page.getByTestId('area-content');

  test('builds every command type and option combination', async ({ page }) => {
    await page.goto('/sed-command-generator');
    const pattern = page.getByPlaceholder(tool['placeholder-e-g-foo']);
    const replacement = page.getByPlaceholder(tool['placeholder-e-g-bar']);
    const delimiter = page.getByPlaceholder(tool['placeholder-e-g-or']);
    const file = page.getByPlaceholder(tool['placeholder-e-g-file-txt']);

    await pattern.fill('foo');
    await replacement.fill('bar');
    await expect(shown(page)).toHaveText("sed 's/foo/bar/g' yourfile.txt");

    await page.getByText(tool['tag-global-g'], { exact: true }).click();
    await expect(shown(page)).toHaveText("sed 's/foo/bar/' yourfile.txt");
    await page.getByText(tool['tag-case-insensitive-i'], { exact: true }).click();
    await expect(shown(page)).toHaveText("sed 's/foo/bar/i' yourfile.txt");

    await delimiter.fill('#');
    await page.getByText(tool['tag-in-place-editing-i'], { exact: true }).click();
    await page.getByText(tool['tag-extended-regex-e'], { exact: true }).click();
    await page.getByText(tool['tag-suppress-automatic-printing-n'], { exact: true }).click();
    await file.fill('notes.txt');
    await expect(shown(page)).toHaveText("sed -i -E -n 's#foo#bar#i' notes.txt");

    await page.getByText(tool['tag-delete'], { exact: true }).click();
    await expect(shown(page)).toHaveText("sed -i -E -n '/foo/d' notes.txt");

    await page.getByText(tool['tag-extract'], { exact: true }).click();
    await expect(shown(page)).toHaveText("sed -i -E -n '/foo/p' notes.txt");

    await page.getByText(tool['tag-number-lines'], { exact: true }).click();
    await expect(shown(page)).toHaveText("sed -i -E -n '=' notes.txt");

    await page.getByText(tool['tag-substitute'], { exact: true }).click();
    await replacement.fill('');
    await expect(shown(page)).toHaveText('');
    await replacement.fill('baz');
    await expect(shown(page)).toHaveText("sed -i -E -n 's#foo#baz#i' notes.txt");
  });
});

test.describe('Text - keyboard-layout-converter', () => {
  const tool = texts('keyboard-layout-converter');
  const labels = [
    'Arabic (ar) – Arabic Keyboard',
    'Belarusian (by) – Cyrillic QWERTY',
    'Colemak (colemak) – Colemak Layout',
    'Czech (cs) – QWERTZ',
    'Dvorak (dvorak) – Dvorak Layout',
    'English (en) – QWERTY',
    'French (fr) – AZERTY',
    'German (de) – QWERTZ',
    'Greek (gr) – Greek Keyboard',
    'Hebrew (he) – Hebrew Keyboard',
    'Italian (it) – QWERTY',
    'Kazakh (kk) – Cyrillic QWERTY',
    'Korean (kr) – Hangul Keyboard',
    'Persian (fa) – Persian Keyboard',
    'Russian (ru) – Cyrillic JCUKEN',
    'Spanish (es) – QWERTY (Spanish ISO)',
    'Swedish (sv) – QWERTY (Nordic)',
    'Turkish (tr) – Turkish QWERTY (Q)',
    'Ukrainian (uk) – Cyrillic JCUKEN',
  ];

  async function collectOptions(page: Page) {
    const list = page.locator('.n-base-select-menu:visible .v-vl');
    const collected: string[] = [];
    await list.evaluate((element) => {
      (element as HTMLElement).scrollTop = 0;
    });
    await page.waitForTimeout(100);
    for (;;) {
      const texts = await page.locator('.n-base-select-option:visible').allInnerTexts();
      for (const text of texts) {
        if (!collected.includes(text)) {
          collected.push(text);
        }
      }
      const moved = await list.evaluate((element) => {
        const target = element as HTMLElement;
        const before = target.scrollTop;
        target.scrollTop += target.clientHeight;
        return target.scrollTop !== before;
      });
      if (!moved) {
        break;
      }
      await page.waitForTimeout(100);
    }
    return collected;
  }

  test('converts between French AZERTY and English QWERTY and offers every layout', async ({ page }) => {
    await page.goto('/keyboard-layout-converter');
    const input = page.getByPlaceholder(tool['placeholder-type-here']);
    const output = page.getByTestId('area-content');

    await input.fill('azerty');
    await expect(output).toHaveText('qwerty');

    const sourceSelect = page.locator('.tool-content .n-select').first();
    await sourceSelect.click();
    const options = page.locator('.n-base-select-option:visible');
    await expect.poll(() => collectOptions(page)).toEqual(labels);
    await page.locator('.n-base-select-menu:visible .v-vl').evaluate((element) => {
      (element as HTMLElement).scrollTop = 0;
    });
    const english = options.getByText('English (en) – QWERTY', { exact: true });
    await expect(english).toBeVisible();
    await english.click();
    await expect(page.locator('.n-base-select-option:visible')).toHaveCount(0);
    await chooseNSelect(page, 1, 'French (fr) – AZERTY');

    await input.fill('qwerty');
    await expect(output).toHaveText('azerty');
  });
});

test.describe('Text - smart-text-replacer', () => {
  const tool = texts('smart-text-replacer');
  const output = (page: Page) => page.locator('div[style*="white-space: pre-wrap"]');

  test('finds matches, highlights the active one, and replaces one or all', async ({ page }) => {
    await page.goto('/smart-text-replacer');
    const area = page.getByPlaceholder(tool['placeholder-enter-text-here']);
    const find = page.getByPlaceholder(tool['placeholder-search-regex']);
    const replace = page.getByPlaceholder(tool['placeholder-replacement-expression']);

    await area.fill('one two ONE\nthree one');
    await expect(output(page)).toHaveText('one two ONE\nthree one');
    await find.fill('one');
    await expect(output(page).locator('.highlight, .outline')).toHaveCount(3);
    await expect(output(page).locator('.highlight')).toHaveText('one');
    await expect(output(page).locator('.outline')).toHaveText(['ONE', 'one']);

    await replace.fill('X');
    await page.getByRole('button', { name: tool['tag-replace'], exact: true }).click();
    await expect(output(page)).toHaveText('X two ONE\nthree one');

    await find.fill('one');
    await replace.fill('Y');
    await page.getByRole('button', { name: tool['tag-replace-all'], exact: true }).click();
    await expect(output(page)).toHaveText('X two Y\nthree Y');

    await page.getByText(tool['tag-match-case'], { exact: true }).click();
    await area.fill('Foo foo');
    await find.fill('Foo');
    await expect(output(page).locator('.highlight, .outline')).toHaveCount(1);
    await expect(output(page).locator('.highlight')).toHaveText('Foo');

    await page.getByText(tool['tag-keep-linebreaks'], { exact: true }).click();
    await area.fill('a\nb');
    await find.fill('');
    await expect(output(page)).toHaveText('ab');
  });

  test('adds line breaks with all three positions and splits every chosen count', async ({ page }) => {
    await page.goto('/smart-text-replacer');
    const area = page.getByPlaceholder(tool['placeholder-enter-text-here']);
    const regex = page.getByPlaceholder(tool['placeholder-split-text-regex']);
    await area.fill('a b c');
    await regex.fill(' ');

    await expect(output(page)).toHaveText('a\n b\n c');
    await page.locator('.tool-content .c-select-input').click();
    await page.locator('.c-select-dropdown-option:visible').getByText(tool['label-add-linebreak-after'], { exact: true }).click();
    await expect(output(page)).toHaveText('a \nb \nc');
    await page.locator('.tool-content .c-select-input').click();
    await page.locator('.c-select-dropdown-option:visible').getByText(tool['label-add-linebreak-in-place-of'], { exact: true }).click();
    await expect(output(page)).toHaveText('a\nb\nc');

    await regex.fill('');
    await area.fill('abcdefg');
    const count = page.locator('.tool-content .n-input-number input');
    await count.fill('3');
    await count.blur();
    await expect(output(page)).toHaveText('abc\ndef\ng\n');
  });

  test('rejects an invalid regular expression with a clear message', async ({ page }) => {
    await page.goto('/smart-text-replacer');
    const area = page.getByPlaceholder(tool['placeholder-enter-text-here']);
    await area.fill('hello');
    await page.getByPlaceholder(tool['placeholder-search-regex']).fill('[');
    await expect(page.getByRole('alert')).toHaveText(tool['message-invalid-regex']);
  });
});

test.describe('Text - unicode-formatter', () => {
  const fonts: Array<[string, string, string]> = [
    ['Bold', '𝗮𝗯𝗰', 'abc'],
    ['Italic', '𝘢𝘣𝘤', 'abc'],
    ['Monospace', '𝚊𝚋𝚌', 'abc'],
    ['Math Sans', '𝖺𝖻𝖼', 'abc'],
    ['Sans Bold italic', '𝙖𝙗𝙘', 'abc'],
    ['Serif bold', '𝐚𝐛𝐜', 'abc'],
    ['Serif italic', '𝑎𝑏𝑐', 'abc'],
    ['Serif bold italic', '𝒂𝒃𝒄', 'abc'],
    ['Math double-struck', '𝕒𝕓𝕔', 'abc'],
    ['Fullwidth', 'ａｂｃ', 'abc'],
    ['Math Fraktur', '𝔞𝔟𝔠', 'abc'],
    ['Math Fraktur bold', '𝖆𝖇𝖈', 'abc'],
    ['Script', '𝒶𝒷𝒸', 'abc'],
    ['Bold script', '𝓪𝓫𝓬', 'abc'],
    ['Circled', 'ⓐⓑⓒ', 'abc'],
    ['Circled negative', '🅐🅑🅒', 'ABC'],
    ['Squared', '🄰🄱🄲', 'ABC'],
    ['Squared negative', '🅰🅱🅲', 'ABC'],
    ['Parenthesized', '⒜⒝⒞', 'ABC'],
    ['Small caps', 'ᴀʙᴄ', 'abc'],
    ['Subscript', 'ₐᵦ𝒸', 'abc'],
    ['Superscript', 'ᵃᵇᶜ', 'abC'],
    ['Inverted', 'ɐqɔ', 'aqc'],
    ['Rotated Left', 'ơᓄ𝈱', 'abC'],
    ['Rotated Right', '⌕ᓂᴒ', 'a9C'],
    ['Mirrored', 'ɒdↄ', 'adc'],
  ];

  async function selectAll(page: Page) {
    const area = page.locator('textarea');
    await area.evaluate((element) => {
      const textarea = element as HTMLTextAreaElement;
      textarea.setSelectionRange(0, textarea.value.length);
    });
  }

  test('formats every font, toggles it back, and formats a partial selection', async ({ page }) => {
    await page.goto('/unicode-formatter');
    await page.locator('summary').click();
    const area = page.locator('textarea');

    for (const [title, expected, toggledBack] of fonts) {
      await area.fill('abc');
      await selectAll(page);
      await page.getByTitle(title, { exact: true }).click();
      await expect(area).toHaveValue(expected);
      await page.getByTitle(title, { exact: true }).click();
      await expect(area).toHaveValue(toggledBack);
    }

    await area.fill('The quick fox');
    await area.evaluate((element) => (element as HTMLTextAreaElement).setSelectionRange(4, 9));
    await page.getByTitle('Bold', { exact: true }).click();
    await expect(area).toHaveValue('The 𝗾𝘂𝗶𝗰𝗸 fox');
  });

  test('applies and clears every appended style and reverses the text', async ({ page }) => {
    await page.goto('/unicode-formatter');
    await page.locator('summary').click();
    const area = page.locator('textarea');

    for (const [name, mark] of [
      ['U', '\u035F'],
      ['S', '\u0336'],
      ['Double Underline', '\u0333'],
      ['Short Strikethrough', '\u0335'],
    ]) {
      await area.fill('abc');
      await selectAll(page);
      if (name === 'U' || name === 'S') {
        await page.locator('button').filter({ hasText: new RegExp(`^${name}$`) }).click();
      } else {
        await page.getByTitle(name, { exact: true }).click();
      }
      await expect(area).toHaveValue(`a${mark}b${mark}c${mark}`);
      await page.getByTitle('Normal', { exact: true }).click();
      await expect(area).toHaveValue('abc');
    }

    for (const [title, expected] of [
      ['Reverse', 'cba'],
      ['Inverted Reverse', 'ɔqɐ'],
      ['Rotated Right Reverse', 'ᴒᓂ⌕'],
      ['Mirrored Reverse', 'ↄdɒ'],
    ]) {
      await area.fill('abc');
      await selectAll(page);
      await page.getByTitle(title, { exact: true }).click();
      await expect(area).toHaveValue(expected);
    }
  });

  test('copies the formatted selection to the clipboard', async ({ page }) => {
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
    await page.goto('/unicode-formatter');
    const area = page.locator('textarea');
    await area.fill('abc');
    await selectAll(page);
    await page.getByTitle('Bold', { exact: true }).click();
    await expect(area).toHaveValue('𝗮𝗯𝗰');
    await page.locator('.tool-content .c-button').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { copiedText: string }).copiedText)).toBe('𝗮𝗯𝗰');
  });
});

test.describe('Text - zalgo', () => {
  const tool = texts('zalgo');

  test('generates decorated text, copies it, cleans it back, and follows the intensity slider', async ({ page }) => {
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
    await page.goto('/zalgo');
    const input = page.getByPlaceholder(tool['placeholder-put-your-string-here']);
    await input.fill('Hello');

    const slider = page.getByRole('slider');
    await expect(slider).toHaveAttribute('aria-valuenow', '8');
    await slider.focus();
    for (let step = 0; step < 7; step++) {
      await page.keyboard.press('ArrowLeft');
    }
    await expect(slider).toHaveAttribute('aria-valuenow', '1');

    const rail = await page.locator('.n-slider-rail').boundingBox();
    expect(rail).not.toBeNull();
    await page.mouse.click(rail!.x + rail!.width - 2, rail!.y + rail!.height / 2);
    await slider.focus();
    for (let step = 0; step < 5; step++) {
      await page.keyboard.press('ArrowRight');
    }
    await expect(slider).toHaveAttribute('aria-valuenow', '300');

    await page.getByRole('button', { name: tool['tag-generate'], exact: true }).click();
    const generated = page.locator('div[style*="text-align: center"]');
    await expect(generated).toBeVisible();
    const zalgoText = await generated.innerText();
    expect(zalgoText).not.toBe('Hello');
    expect(zalgoText.length).toBeGreaterThan(50);
    expect(zalgoText.normalize('NFD').replace(/\p{M}/gu, '')).toBe('Hello');

    await page.getByRole('button', { name: tool['tag-copy'], exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { copiedText: string }).copiedText)).toBe(zalgoText);

    const cleaner = page.getByPlaceholder(tool['placeholder-put-zalgo-text-to-clean-here']);
    await cleaner.fill(zalgoText);
    await page.getByRole('button', { name: tool['tag-clean'], exact: true }).click();
    await expect(page.getByTestId('area-content')).toHaveText('Hello');
  });
});

test.describe('Text - gpt-token-encoder', () => {
  const tool = texts('gpt-token-encoder');

  test('encodes and decodes with the selected model and shows decode errors', async ({ page }) => {
    await page.goto('/gpt-token-encoder');
    const text = page.getByPlaceholder(tool['placeholder-put-your-text-to-encode-here']);
    const tokens = page.getByPlaceholder(tool['placeholder-put-your-encoded-tokens-here']);
    const outputs = page.getByTestId('area-content');

    await text.fill('hello world');
    await expect(outputs.nth(0)).toHaveText('15339 1917');
    await tokens.fill('15339 1917');
    await expect(outputs.nth(1)).toHaveText('hello world');

    await chooseCSelect(page, 0, 'gpt2');
    await expect(outputs.nth(0)).toHaveText('31373 995');
    await tokens.fill('31373 995');
    await expect(outputs.nth(1)).toHaveText('hello world');

    await tokens.fill('not numbers');
    await expect(outputs.nth(1)).toHaveText('Error: Invalid tokens: expected a list of non-negative integers');
  });
});

test.describe('Text - gpt-token-estimator', () => {
  const tool = texts('gpt-token-estimator');

  test('estimates simple, advanced, and invalid prompt inputs', async ({ page }) => {
    await page.goto('/gpt-token-estimator');
    const used = formItem(page, tool['label-used-tokens']).locator('input');
    const prompt = formItem(page, tool['label-prompt-tokens']).locator('input');
    const completion = formItem(page, tool['label-completion-tokens']).locator('input');
    await expect(used).toHaveValue('0');
    await expect(prompt).toHaveValue('0');
    await expect(completion).toHaveValue('0');

    await page.getByPlaceholder(tool['placeholder-your-user-prompt-content']).fill('hello world');
    await expect(used).toHaveValue('9');
    await expect(prompt).toHaveValue('9');
    await expect(completion).toHaveValue('0');

    await page.locator('.n-checkbox').click();
    const messages = page.getByPlaceholder(tool['placeholder-your-messages-json-array']);
    const tools = page.getByPlaceholder(tool['placeholder-your-tools-json-array']);
    await messages.fill('[{"role":"user","content":"hello"},{"role":"assistant","content":"hello world"}]');
    await expect(used).toHaveValue('10');
    await expect(prompt).toHaveValue('8');
    await expect(completion).toHaveValue('2');

    await messages.fill('[not json');
    await expect(page.locator('.feedback')).toHaveText(tool['message-invalid-messages-array']);
    await messages.fill('[{"role":"user","content":"hello"}]');
    await expect(page.locator('.feedback')).toHaveCount(0);
    await tools.fill('[not json');
    await expect(page.locator('.feedback')).toHaveText(tool['message-invalid-tools-array']);
  });
});

test.describe('Text - regex-tester', () => {
  test('shows exact match rows, captures, groups, samples, flags, and regex errors', async ({ page }) => {
    await page.goto('/regex-tester');
    const regex = page.getByPlaceholder('Put the regex to test');
    const text = page.getByPlaceholder('Put the text to match');
    const rows = page.locator('.n-table tbody tr');

    await regex.fill('(?<word>[a-z]+) (\\d+)');
    await text.fill('abc 42 def 7');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('td').nth(0)).toHaveText('0');
    await expect(rows.nth(0).locator('td').nth(1)).toHaveText('abc 42');
    await expect(rows.nth(0).locator('td').nth(2)).toContainText('"1" = abc [0 - 3]');
    await expect(rows.nth(0).locator('td').nth(2)).toContainText('"2" = 42 [4 - 6]');
    await expect(rows.nth(0).locator('td').nth(3)).toContainText('"word" = abc [0 - 3]');
    await expect(rows.nth(1).locator('td').nth(1)).toHaveText('def 7');

    await regex.fill('a{3}');
    await text.fill('');
    await expect(page.locator('pre')).toHaveText('aaa');

    await page.locator('.n-checkbox').filter({ hasText: 'Global search' }).click();
    await regex.fill('abc');
    await text.fill('ABC abc');
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0).locator('td').nth(0)).toHaveText('4');
    await page.locator('.n-checkbox').filter({ hasText: 'Case-insensitive' }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0).locator('td').nth(0)).toHaveText('0');
    await expect(rows.nth(0).locator('td').nth(1)).toHaveText('ABC');
    await page.locator('.n-checkbox').filter({ hasText: 'Global search' }).click();
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('td').nth(1)).toHaveText('ABC');
    await expect(rows.nth(1).locator('td').nth(1)).toHaveText('abc');

    await page.goto('/regex-tester');
    await regex.fill('^b');
    await text.fill('a\nb');
    await expect(page.getByText('No match', { exact: true })).toBeVisible();
    await page.locator('.n-checkbox').filter({ hasText: 'Multiline' }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0).locator('td').nth(1)).toHaveText('b');

    await regex.fill('a.b');
    await text.fill('a\nb');
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0).locator('td').nth(1)).toHaveText('a\nb');
    await page.locator('.n-checkbox').filter({ hasText: 'Singleline' }).click();
    await expect(rows).toHaveCount(0);

    await regex.fill('.');
    await text.fill('😀');
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0).locator('td').nth(1)).toHaveText('😀');
    await page.locator('.n-checkbox').filter({ hasText: 'Unicode (' }).click();
    await page.locator('.n-checkbox').filter({ hasText: 'Unicode Sets' }).click();
    await regex.fill('\\p{Letter}+');
    await text.fill('abc1');
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0).locator('td').nth(1)).toHaveText('abc');

    await regex.fill('[');
    await expect(page.locator('.feedback')).toContainText('Invalid regex: ');
    await expect(rows).toHaveCount(0);
  });
});