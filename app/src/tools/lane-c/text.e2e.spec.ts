import { type Page, expect, test } from '@playwright/test';

async function runTextTool(
  page: Page,
  route: string,
  inputLabel: string,
  action: string,
  outputLabel: string,
  input: string,
  expected: string,
) {
  await page.goto(route);
  await page.getByRole('textbox', { name: inputLabel, exact: true }).fill(input);
  await page.getByRole('button', { name: action, exact: true }).click();
  await expect(page.getByRole('textbox', { name: outputLabel, exact: true })).toHaveValue(expected);
}

async function chooseToolOption(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

test.describe('Tool - ROT13', () => {
  test('shows the exact ROT13 result for letters, punctuation, and digits', async ({ page }) => {
    await runTextTool(
      page,
      '/rot13',
      'Plain or encoded text',
      'Apply ROT13',
      'Result',
      'Hello, World! 123',
      'Uryyb, Jbeyq! 123',
    );
  });
});

test.describe('Tool - Morse converter', () => {
  test('encodes text and decodes Morse into exact visible output', async ({ page }) => {
    await page.goto('/morse-converter');

    await page.getByRole('textbox', { name: 'Your text:', exact: true }).fill('SOS');
    await expect(
      page.getByRole('textbox', { name: 'Your text encoded to Morse code:', exact: true }),
    ).toHaveValue('... --- ...');

    await page.getByRole('textbox', { name: 'Your Morse encoded text:', exact: true }).fill('.... . .-.. .-.. ---');
    await expect(page.getByRole('textbox', { name: 'Your decoded text:', exact: true })).toHaveValue('hello');
  });
});

test.describe('Tool - String obfuscator', () => {
  test('applies the keep-first, keep-last, and keep-spaces options exactly', async ({ page }) => {
    await page.goto('/string-obfuscator');
    await page.getByRole('textbox', { name: 'String to obfuscate:', exact: true }).fill('AB CDEFGHI');

    await expect(page.getByText('AB C**FGHI', { exact: true })).toBeVisible();

    const numberInputs = page.locator('.n-input-number input');
    await expect(numberInputs).toHaveCount(2);
    await numberInputs.nth(0).fill('2');
    await numberInputs.nth(0).blur();
    await numberInputs.nth(1).fill('2');
    await numberInputs.nth(1).blur();
    await expect(page.getByText('AB *****HI', { exact: true })).toBeVisible();

    await page.getByRole('switch').click();
    await expect(page.getByText('AB******HI', { exact: true })).toBeVisible();
  });
});

test.describe('Tool - Emoji picker', () => {
  test('honors the result limit and shows exact emoji, code-point, and escape output', async ({ page }) => {
    await page.goto('/emoji-picker');

    const search = page.getByPlaceholder(
      "Search emojis (e.g. 'smile') or paste an emoji (e.g. '😄')",
      { exact: true },
    );
    const resultLimit = page.locator('.n-input-number input');
    await expect(resultLimit).toHaveCount(1);
    await resultLimit.fill('10');
    await resultLimit.blur();

    await search.fill('smile');
    await expect(page.getByText('(10 found)', { exact: true })).toBeVisible();

    await resultLimit.fill('500');
    await resultLimit.blur();
    await search.fill('grinning face');
    await expect(page.getByText('😀', { exact: true })).toBeVisible();
    await expect(page.getByText('Grinning Face', { exact: true })).toBeVisible();
    await expect(page.getByText('U+1F600', { exact: true })).toBeVisible();
    await expect(page.getByText('\\u1f600', { exact: true })).toBeVisible();

    await search.fill('😀');
    await expect(page.getByText('(1 found)', { exact: true })).toBeVisible();
    await expect(page.getByText('Grinning Face', { exact: true })).toBeVisible();

    await search.fill('zzqv987654');
    await expect(page.getByText('No results found', { exact: true })).toBeVisible();
    await expect(
      page.getByText('Try searching for something else like "smile", "flag", or "😄"', { exact: true }),
    ).toBeVisible();
  });
});

test.describe('Tool - Leap year check', () => {
  test('reports Gregorian leap years, common years, and an invalid line', async ({ page }) => {
    await runTextTool(
      page,
      '/check-leap-years',
      'Years, one per line',
      'Check',
      'Result',
      '1900\n2000\n2024\n2023\n20x',
      '1900 is not a leap year.\n2000 is a leap year.\n2024 is a leap year.\n2023 is not a leap year.\n20x: Invalid year',
    );
  });
});

test.describe('Tool - Repeat text', () => {
  test('uses the default repeat count and empty separator', async ({ page }) => {
    await runTextTool(page, '/repeat-text', 'Text to repeat', 'Repeat', 'Repeated text', 'ha', 'hahahahaha');
  });

  test('uses the selected count and turns the separator escape into newlines', async ({ page }) => {
    await page.goto('/repeat-text');
    await page.getByRole('textbox', { name: 'Text to repeat', exact: true }).fill('ha');
    await page.getByRole('spinbutton', { name: 'How many times', exact: true }).fill('3');
    await page.getByRole('textbox', { name: 'Separator', exact: true }).fill('\\n');
    await page.getByRole('button', { name: 'Repeat', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Repeated text', exact: true })).toHaveValue('ha\nha\nha');
  });

  test('shows the visible error when the requested array length is invalid', async ({ page }) => {
    await page.goto('/repeat-text');
    await page.getByRole('textbox', { name: 'Text to repeat', exact: true }).fill('x');
    await page.getByRole('spinbutton', { name: 'How many times', exact: true }).fill('4294967296');
    await page.getByRole('button', { name: 'Repeat', exact: true }).click();

    await expect(page.getByText('What happened: The result would be too large.', { exact: true })).toBeVisible();
    await expect(page.getByText('What to do: Ask for fewer copies or use a shorter text.', { exact: true })).toBeVisible();
  });
});

test.describe('Tool - Reverse text', () => {
  test('uses the default line, empty-line, and trimming options', async ({ page }) => {
    await runTextTool(
      page,
      '/reverse-text',
      'Text to reverse',
      'Reverse',
      'Reversed text',
      ' ab \n\n cd ',
      ' ba \n\n dc ',
    );
  });

  test('reverses the full input when per-line reversal is turned off', async ({ page }) => {
    await page.goto('/reverse-text');
    await page.getByRole('textbox', { name: 'Text to reverse', exact: true }).fill('ab\ncd');
    await page.getByRole('switch', { name: 'Reverse each line separately', exact: true }).click();
    await page.getByRole('button', { name: 'Reverse', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Reversed text', exact: true })).toHaveValue('dc\nba');
  });

  test('removes empty lines when the option is turned on', async ({ page }) => {
    await page.goto('/reverse-text');
    await page.getByRole('textbox', { name: 'Text to reverse', exact: true }).fill('ab\n\ncd');
    await page.getByRole('switch', { name: 'Skip empty lines', exact: true }).click();
    await page.getByRole('button', { name: 'Reverse', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Reversed text', exact: true })).toHaveValue('ba\ndc');
  });

  test('trims each line when the trimming option is turned on', async ({ page }) => {
    await page.goto('/reverse-text');
    await page.getByRole('textbox', { name: 'Text to reverse', exact: true }).fill(' ab \n cd ');
    await page.getByRole('switch', { name: 'Trim spaces from the start and end of each line', exact: true }).click();
    await page.getByRole('button', { name: 'Reverse', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Reversed text', exact: true })).toHaveValue('ba\ndc');
  });
});

test.describe('Tool - Number list generator', () => {
  test('generates the default list with one number per line', async ({ page }) => {
    await page.goto('/number-generator');
    await page.getByRole('button', { name: 'Generate numbers', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Generated numbers', exact: true })).toHaveValue(
      '1\n2\n3\n4\n5\n6\n7\n8\n9\n10',
    );
  });

  test('uses the selected start, step, count, and separator', async ({ page }) => {
    await page.goto('/number-generator');
    await page.getByRole('spinbutton', { name: 'Start at', exact: true }).fill('2');
    await page.getByRole('spinbutton', { name: 'Add at each step', exact: true }).fill('3');
    await page.getByRole('spinbutton', { name: 'How many numbers', exact: true }).fill('4');
    await page.getByRole('textbox', { name: 'Separator', exact: true }).fill(', ');
    await page.getByRole('button', { name: 'Generate numbers', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Generated numbers', exact: true })).toHaveValue('2, 5, 8, 11');
  });

  test('returns an empty output for a zero count', async ({ page }) => {
    await page.goto('/number-generator');
    await page.getByRole('spinbutton', { name: 'How many numbers', exact: true }).fill('0');
    await page.getByRole('button', { name: 'Generate numbers', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Generated numbers', exact: true })).toHaveValue('');
  });
});

test.describe('Tool - Text to Unicode', () => {
  test('checks all eight visible encodings with ASCII skipping enabled and disabled', async ({ page }) => {
    await page.goto('/text-to-unicode');
    const encodings = [
      { name: 'HTML decimal', withAscii: 'A&#128512;', withoutAscii: '&#65;&#128512;' },
      { name: 'HTML hexadecimal', withAscii: 'A&#x1f600;', withoutAscii: '&#x41;&#x1f600;' },
      { name: 'U+ notation', withAscii: 'A U+1f600', withoutAscii: 'U+00041 U+1f600' },
      { name: 'antiuni', withAscii: 'A\\u1f600', withoutAscii: '\\u41\\u1f600' },
      { name: 'CSS', withAscii: 'A\\01f600', withoutAscii: '\\000041\\01f600' },
      { name: 'Python', withAscii: 'A\\U0001f600', withoutAscii: '\\x41\\U0001f600' },
      { name: 'JavaScript', withAscii: 'A\\u{1f600}', withoutAscii: '\\u0041\\u{1f600}' },
      { name: 'UTF-16', withAscii: 'A\\ud83d\\ude00', withoutAscii: '\\u0041\\ud83d\\ude00' },
    ] as const;
    const encodingSelect = page.locator('.c-select-input').first();
    const encodingOptions = page.locator('.c-select-dropdown-option');
    await encodingSelect.click();
    await expect(encodingOptions).toHaveCount(encodings.length);
    await encodingOptions.first().click();

    const skipAscii = page.getByRole('checkbox', { name: 'Skip Ascii characters', exact: true });
    await expect(skipAscii).toBeChecked();
    await page.getByTestId('text-to-unicode-input').fill('A😀');

    for (const [index, encoding] of encodings.entries()) {
      if (index > 0) {
        await encodingSelect.click();
        await encodingOptions.nth(index).click();
      }

      await expect(page.getByTestId('text-to-unicode-output'), `${encoding.name} with ASCII skipped`).toHaveValue(
        encoding.withAscii,
      );
      await page.getByTestId('unicode-to-text-input').fill(encoding.withAscii);
      await expect(page.getByTestId('unicode-to-text-output'), `${encoding.name} round-trip with ASCII skipped`).toHaveValue(
        'A😀',
      );
    }

    await skipAscii.click();
    await expect(skipAscii).not.toBeChecked();

    for (const [index, encoding] of encodings.entries()) {
      await encodingSelect.click();
      await encodingOptions.nth(index).click();

      await expect(page.getByTestId('text-to-unicode-output'), `${encoding.name} with ASCII encoded`).toHaveValue(
        encoding.withoutAscii,
      );
      await page.getByTestId('unicode-to-text-input').fill(encoding.withoutAscii);
      await expect(page.getByTestId('unicode-to-text-output'), `${encoding.name} round-trip with ASCII encoded`).toHaveValue(
        'A😀',
      );
    }
  });
});

test.describe('Tool - Text to UTF-8 binary', () => {
  test('converts text into exact UTF-8 binary groups', async ({ page }) => {
    await page.goto('/text-to-binary');
    await page.getByTestId('text-to-binary-input').fill('it-tools');

    await expect(page.getByTestId('text-to-binary-output')).toHaveValue(
      '01101001 01110100 00101101 01110100 01101111 01101111 01101100 01110011',
    );
  });

  test('converts exact UTF-8 binary groups back into text', async ({ page }) => {
    await page.goto('/text-to-binary');
    await page
      .getByTestId('binary-to-text-input')
      .fill('01101001 01110100 00101101 01110100 01101111 01101111 01101100 01110011');

    await expect(page.getByTestId('binary-to-text-output')).toHaveValue('it-tools');
  });
});

test.describe('Tool - Numeronym generator', () => {
  test('reduces a long word to its exact numeronym', async ({ page }) => {
    await page.goto('/numeronym-generator');
    await page.getByTestId('word-input').fill('internationalization');

    await expect(page.getByTestId('numeronym')).toHaveValue('i18n');
  });

  test('leaves words of three characters unchanged', async ({ page }) => {
    await page.goto('/numeronym-generator');
    await page.getByTestId('word-input').fill('abc');

    await expect(page.getByTestId('numeronym')).toHaveValue('abc');
  });
});

test.describe('Tool - Extract text from HTML', () => {
  test('shows the exact text extracted from the supplied HTML', async ({ page }) => {
    await page.goto('/extract-text-from-html');
    await page.getByTestId('input').fill('<p>Paste your HTML in the input form on the left</p>');

    await expect(page.getByTestId('area-content')).toHaveText('Paste your HTML in the input form on the left');
  });
});

test.describe('Tool - Text to NATO alphabet', () => {
  test('shows exact international and French output with each pronunciation option', async ({ page }) => {
    await page.goto('/text-to-nato-alphabet');

    const input = page.getByRole('textbox', {
      name: 'Your text to convert to NATO phonetic alphabet',
      exact: true,
    });
    const digitsOption = page.locator('.n-form-item').filter({ hasText: 'Use digits pronunciation' }).locator('.n-checkbox');
    const punctuationOption = page
      .locator('.n-form-item')
      .filter({ hasText: 'Use punctuations pronunciation' })
      .locator('.n-checkbox');

    await expect(digitsOption).toHaveCount(1);
    await expect(punctuationOption).toHaveCount(1);
    await input.fill('A1!');
    await expect(page.getByText('ALFA (digit 1) (punctuation !)', { exact: true })).toBeVisible();

    await digitsOption.click();
    await expect(page.getByText('ALFA {digit 1 => one} (punctuation !)', { exact: true })).toBeVisible();

    await punctuationOption.click();
    await expect(page.getByText('ALFA {digit 1 => one} {punctuation ! => exclamation mark}', { exact: true })).toBeVisible();

    await digitsOption.click();
    await expect(page.getByText('ALFA (digit 1) {punctuation ! => exclamation mark}', { exact: true })).toBeVisible();

    const languageSelect = page.locator('.c-select-input').first();
    await languageSelect.click();
    const languages = page.locator('.c-select-dropdown-option');
    await expect(languages).toHaveCount(27);
    await languages.getByText('(France)', { exact: true }).click();
    await expect(page.getByText("ANATOLE (digit 1) {punctuation ! => point d'exclamation}", { exact: true })).toBeVisible();
  });
});

test.describe('Tool - Join lines', () => {
  test('uses the default blank-line and trailing-space cleanup', async ({ page }) => {
    await runTextTool(page, '/join-text', 'Lines to join', 'Join', 'Joined text', 'a  \n \nb  ', 'ab');
  });

  test('keeps blank lines and trailing spaces with a custom separator', async ({ page }) => {
    await page.goto('/join-text');
    await page.getByRole('textbox', { name: 'Lines to join', exact: true }).fill('a  \n \nb  ');
    await page.getByRole('textbox', { name: 'Separator', exact: true }).fill('|');
    await page.getByRole('switch', { name: 'Delete blank lines', exact: true }).click();
    await page.getByRole('switch', { name: 'Trim spaces at the end of each line', exact: true }).click();
    await page.getByRole('button', { name: 'Join', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Joined text', exact: true })).toHaveValue('a  | |b  ');
  });
});

test.describe('Tool - Rotate text', () => {
  test('rotates each line right by the default one position', async ({ page }) => {
    await runTextTool(
      page,
      '/rotate-text',
      'Text to rotate',
      'Rotate',
      'Rotated text',
      'abcdef\nghijkl',
      'fabcde\nlghijk',
    );
  });

  test('rotates each line left by the selected number of positions', async ({ page }) => {
    await page.goto('/rotate-text');
    await page.getByRole('textbox', { name: 'Text to rotate', exact: true }).fill('abcdef\nghijkl');
    await page.getByRole('spinbutton', { name: 'How many positions', exact: true }).fill('2');
    await page.getByRole('radio', { name: 'Left', exact: true }).click();
    await page.getByRole('button', { name: 'Rotate', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Rotated text', exact: true })).toHaveValue('cdefab\nijklgh');
  });

  test('rotates the complete multiline string when per-line rotation is off', async ({ page }) => {
    await page.goto('/rotate-text');
    await page.getByRole('textbox', { name: 'Text to rotate', exact: true }).fill('abcdef\nghijkl');
    await page.getByRole('switch', { name: 'Rotate each line separately', exact: true }).click();
    await page.getByRole('button', { name: 'Rotate', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Rotated text', exact: true })).toHaveValue('labcdef\nghijk');
  });
});

test.describe('Tool - Split text', () => {
  test('splits by a symbol', async ({ page }) => {
    await page.goto('/split-text');
    await page.getByRole('textbox', { name: 'Text to split', exact: true }).fill('red,green,blue');
    await page.getByRole('textbox', { name: 'Symbol', exact: true }).fill(',');
    await page.getByRole('button', { name: 'Split', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Pieces', exact: true })).toHaveValue('red\ngreen\nblue');
  });

  test('splits by a regular expression', async ({ page }) => {
    await page.goto('/split-text');
    await chooseToolOption(page, 'How to split', 'By regular expression');
    await page.getByRole('textbox', { name: 'Text to split', exact: true }).fill('red  green\tblue');
    await page.getByRole('textbox', { name: 'Regular expression', exact: true }).fill('\\s+');
    await page.getByRole('button', { name: 'Split', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Pieces', exact: true })).toHaveValue('red\ngreen\nblue');
  });

  test('splits into pieces of the selected size', async ({ page }) => {
    await page.goto('/split-text');
    await chooseToolOption(page, 'How to split', 'By the size of each piece');
    await page.getByRole('textbox', { name: 'Text to split', exact: true }).fill('abcdef');
    await page.getByRole('spinbutton', { name: 'Size of each piece', exact: true }).fill('2');
    await page.getByRole('button', { name: 'Split', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Pieces', exact: true })).toHaveValue('ab\ncd\nef');
  });

  test('splits into balanced parts with exact wrappers and a separator', async ({ page }) => {
    await page.goto('/split-text');
    await chooseToolOption(page, 'How to split', 'Into a number of parts');
    await page.getByRole('textbox', { name: 'Text to split', exact: true }).fill('abcdefg');
    await page.getByRole('spinbutton', { name: 'Number of parts', exact: true }).fill('3');
    await page.getByRole('textbox', { name: 'Separator in the result', exact: true }).fill('|');
    await page.getByRole('textbox', { name: 'Before each part', exact: true }).fill('[');
    await page.getByRole('textbox', { name: 'After each part', exact: true }).fill(']');
    await page.getByRole('button', { name: 'Split', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Pieces', exact: true })).toHaveValue('[abc]|[de]|[fg]');
  });

  test('shows the visible error for an invalid regular expression', async ({ page }) => {
    await page.goto('/split-text');
    await chooseToolOption(page, 'How to split', 'By regular expression');
    await page.getByRole('textbox', { name: 'Text to split', exact: true }).fill('abc');
    await page.getByRole('textbox', { name: 'Regular expression', exact: true }).fill('[');
    await page.getByRole('button', { name: 'Split', exact: true }).click();

    await expect(page.getByText('What happened: The regular expression has a mistake.', { exact: true })).toBeVisible();
    await expect(
      page.getByText('What to do: Check that brackets and parentheses are closed, or split by a symbol.', { exact: true }),
    ).toBeVisible();
  });
});

test.describe('Tool - Truncate text', () => {
  test('uses the default limit and cuts at the end', async ({ page }) => {
    await runTextTool(
      page,
      '/truncate-text',
      'Text to cut',
      'Truncate',
      'Truncated text',
      'abcdefghijklmnopqr',
      'abcdefghijklmno',
    );
  });

  test('cuts from the start and includes the selected cut mark within the limit', async ({ page }) => {
    await page.goto('/truncate-text');
    await page.getByRole('textbox', { name: 'Text to cut', exact: true }).fill('abcdefghij');
    await page.getByRole('radio', { name: 'The start', exact: true }).click();
    await page.getByRole('spinbutton', { name: 'Maximum characters', exact: true }).fill('5');
    await page.getByRole('switch', { name: 'Mark where it was cut', exact: true }).click();
    await page.getByRole('textbox', { name: 'Cut mark', exact: true }).fill('...');
    await page.getByRole('button', { name: 'Truncate', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Truncated text', exact: true })).toHaveValue('...ij');
  });

  test('cuts each line separately', async ({ page }) => {
    await page.goto('/truncate-text');
    await page.getByRole('textbox', { name: 'Text to cut', exact: true }).fill('abcdef\nuvwxyz');
    await page.getByRole('spinbutton', { name: 'Maximum characters', exact: true }).fill('3');
    await page.getByRole('switch', { name: 'Cut line by line', exact: true }).click();
    await page.getByRole('button', { name: 'Truncate', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Truncated text', exact: true })).toHaveValue('abc\nuvw');
  });

  test('shows the visible error when the cut mark exceeds the limit', async ({ page }) => {
    await page.goto('/truncate-text');
    await page.getByRole('textbox', { name: 'Text to cut', exact: true }).fill('abcdef');
    await page.getByRole('spinbutton', { name: 'Maximum characters', exact: true }).fill('2');
    await page.getByRole('switch', { name: 'Mark where it was cut', exact: true }).click();
    await page.getByRole('textbox', { name: 'Cut mark', exact: true }).fill('...');
    await page.getByRole('button', { name: 'Truncate', exact: true }).click();

    await expect(page.getByText('What happened: The cut mark is longer than the cut text.', { exact: true })).toBeVisible();
    await expect(page.getByText('What to do: Shorten the mark or raise the maximum.', { exact: true })).toBeVisible();
  });
});

test.describe('Tool - Censor words', () => {
  test('uses one symbol per letter and matches words without case sensitivity', async ({ page }) => {
    await page.goto('/censor-words');
    await page.getByRole('textbox', { name: 'Text to censor', exact: true }).fill('Bad wolf and BAD bird');
    await page.getByRole('textbox', { name: 'Words to hide', exact: true }).fill('bad\nbird');
    await page.getByRole('textbox', { name: 'Symbol', exact: true }).fill('*');
    await page.getByRole('button', { name: 'Censor', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Censored text', exact: true })).toHaveValue('*** wolf and *** ****');
  });

  test('uses one symbol for each censored word when the per-letter option is off', async ({ page }) => {
    await page.goto('/censor-words');
    await page.getByRole('textbox', { name: 'Text to censor', exact: true }).fill('Bad wolf and BAD bird');
    await page.getByRole('textbox', { name: 'Words to hide', exact: true }).fill('bad\nbird');
    await page.getByRole('textbox', { name: 'Symbol', exact: true }).fill('*');
    await page.getByRole('switch', { name: 'One symbol for each letter', exact: true }).click();
    await page.getByRole('button', { name: 'Censor', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Censored text', exact: true })).toHaveValue('* wolf and * *');
  });

  test('uses a replacement word when symbol censoring is off', async ({ page }) => {
    await page.goto('/censor-words');
    await page.getByRole('textbox', { name: 'Text to censor', exact: true }).fill('Bad wolf and BAD bird');
    await page.getByRole('textbox', { name: 'Words to hide', exact: true }).fill('bad\nbird');
    await page.getByRole('switch', { name: 'Censor with a symbol', exact: true }).click();
    await page.getByRole('textbox', { name: 'Replacement word', exact: true }).fill('[hidden]');
    await page.getByRole('button', { name: 'Censor', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Censored text', exact: true })).toHaveValue(
      '[hidden] wolf and [hidden] [hidden]',
    );
  });

  test('shows the visible error when the censor symbol is a letter', async ({ page }) => {
    await page.goto('/censor-words');
    await page.getByRole('textbox', { name: 'Text to censor', exact: true }).fill('Bad wolf');
    await page.getByRole('textbox', { name: 'Words to hide', exact: true }).fill('bad');
    await page.getByRole('textbox', { name: 'Symbol', exact: true }).fill('A');
    await page.getByRole('button', { name: 'Censor', exact: true }).click();

    await expect(page.getByText('What happened: That symbol cannot be used to censor.', { exact: true })).toBeVisible();
    await expect(
      page.getByText('What to do: Use a sign or an emoji, such as █ or *, with no letters or numbers.', { exact: true }),
    ).toBeVisible();
  });
});

test.describe('Tool - Create palindrome', () => {
  test('uses the default repeated-last-letter behavior', async ({ page }) => {
    await runTextTool(page, '/create-palindrome', 'Starting text', 'Create palindrome', 'Palindrome', 'level', 'levellevel');
  });

  test('keeps the center letter once when the option is off', async ({ page }) => {
    await page.goto('/create-palindrome');
    await page.getByRole('textbox', { name: 'Starting text', exact: true }).fill('radar');
    await page.getByRole('switch', { name: 'Repeat the last letter', exact: true }).click();
    await page.getByRole('button', { name: 'Create palindrome', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Palindrome', exact: true })).toHaveValue('radaradar');
  });

  test('creates one palindrome for each line when selected', async ({ page }) => {
    await page.goto('/create-palindrome');
    await page.getByRole('textbox', { name: 'Starting text', exact: true }).fill('mom\ndad');
    await page.getByRole('switch', { name: 'One palindrome for each line', exact: true }).click();
    await page.getByRole('button', { name: 'Create palindrome', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Palindrome', exact: true })).toHaveValue('mommom\ndaddad');
  });
});

test.describe('Tool - Email extractor', () => {
  test('removes repeated email addresses by default', async ({ page }) => {
    await runTextTool(
      page,
      '/email-extractor',
      'Text with emails',
      'Extract emails',
      'Emails found',
      'admin@test.com, admin@test.com, user@test.com',
      'admin@test.com\nuser@test.com',
    );
  });

  test('keeps repeated addresses when No repeats is off', async ({ page }) => {
    await page.goto('/email-extractor');
    await page.getByRole('textbox', { name: 'Text with emails', exact: true }).fill('admin@test.com, admin@test.com');
    await page.getByRole('switch', { name: 'No repeats', exact: true }).click();
    await page.getByRole('button', { name: 'Extract emails', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Emails found', exact: true })).toHaveValue(
      'admin@test.com\nadmin@test.com',
    );
  });
});

test.describe('Tool - Extract substring', () => {
  test('uses the default first five characters', async ({ page }) => {
    await runTextTool(
      page,
      '/extract-substring',
      'Full text',
      'Extract',
      'Extracted piece',
      'The quick brown fox jumps over the lazy dog.',
      'The q',
    );
  });

  test('extracts the selected range and reverses it', async ({ page }) => {
    await page.goto('/extract-substring');
    await page.getByRole('textbox', { name: 'Full text', exact: true }).fill('The quick brown fox');
    await page.getByRole('spinbutton', { name: 'Start at position', exact: true }).fill('5');
    await page.getByRole('spinbutton', { name: 'How many characters', exact: true }).fill('5');
    await page.getByRole('switch', { name: 'Reverse the piece', exact: true }).click();
    await page.getByRole('button', { name: 'Extract', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Extracted piece', exact: true })).toHaveValue('kciuq');
  });

  test('extracts and reverses the same range on each line', async ({ page }) => {
    await page.goto('/extract-substring');
    await page.getByRole('textbox', { name: 'Full text', exact: true }).fill('First line\nSecond line\nThird line');
    await page.getByRole('spinbutton', { name: 'How many characters', exact: true }).fill('3');
    await page.getByRole('switch', { name: 'Extract from each line', exact: true }).click();
    await page.getByRole('switch', { name: 'Reverse the piece', exact: true }).click();
    await page.getByRole('button', { name: 'Extract', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Extracted piece', exact: true })).toHaveValue('riF\nceS\nihT');
  });
});

test.describe('Tool - Hidden character detector', () => {
  test('reports plain text and an exact zero-width character result with visible option changes', async ({ page }) => {
    await page.goto('/hidden-character-detector');
    const input = page.getByRole('textbox', { name: 'Text to examine', exact: true });
    const output = page.getByRole('textbox', { name: 'What was found', exact: true });
    const run = page.locator('[data-test="run"]');

    await input.fill('plain text');
    await run.click();
    await expect(output).toHaveValue('No hidden characters detected in the text.');

    await input.fill('A\u200BB');
    await run.click();
    const fullReport =
      'Found 1 hidden character(s):\n\n' +
      'Position 1: Zero Width Space (U+200B)\n' +
      '  Unicode: U+200B\n' +
      '  Category: Invisible Character\n' +
      `  \u{1F441}\uFE0F  Invisible Character\n  \u{1F4CF}  Zero Width Character\n\n`;
    await expect(output).toHaveValue(fullReport);

    await page.getByRole('switch', { name: 'Show Unicode codes', exact: true }).click();
    await page.getByRole('switch', { name: 'Look for direction overrides (RTL)', exact: true }).click();
    await page.getByRole('switch', { name: 'Look for invisible characters', exact: true }).click();
    await input.fill('A\u200B\u202EB');
    await run.click();
    const zeroWidthOnlyReport =
      'Found 1 hidden character(s):\n\n' +
      'Position 1: Zero Width Space (U+200B)\n' +
      '  Category: Invisible Character\n' +
      `  \u{1F441}\uFE0F  Invisible Character\n  \u{1F4CF}  Zero Width Character\n\n`;
    await expect(output).toHaveValue(zeroWidthOnlyReport);

    await page.getByRole('switch', { name: 'Look for zero-width characters', exact: true }).click();
    await run.click();
    await expect(output).toHaveValue('No hidden characters detected in the text.');
  });
});

test.describe('Tool - Palindrome checker', () => {
  test('checks the default space-separated words while typing', async ({ page }) => {
    await page.goto('/palindrome-checker');
    await page.getByRole('textbox', { name: 'Words to check', exact: true }).fill('radar level hello anna');

    await expect(page.getByRole('textbox', { name: 'Result for each piece', exact: true })).toHaveValue(
      'true true false true',
    );
  });

  test('uses the regular expression split option with an exact comma result', async ({ page }) => {
    await page.goto('/palindrome-checker');
    await page.getByRole('textbox', { name: 'Words to check', exact: true }).fill('radar,madam,hello');
    await page.getByRole('radio', { name: 'Regular expression', exact: true }).click();
    await page.getByRole('textbox', { name: 'Separator regular expression', exact: true }).fill(',');

    await expect(page.getByRole('textbox', { name: 'Result for each piece', exact: true })).toHaveValue(
      'true,true,false',
    );
  });
});

test.describe('Tool - List chunk', () => {
  test('groups the default comma-separated input into exact bracketed chunks', async ({ page }) => {
    await runTextTool(page, '/list-chunk', 'List', 'Group', 'Grouped list', 'a,b,c', '[a,b]\n[c]');
  });
});

test.describe('Tool - List rotate', () => {
  test('rotates the default list forward by one position', async ({ page }) => {
    await runTextTool(page, '/list-rotate', 'List', 'Rotate', 'Rotated list', 'a,b,c', 'c,a,b');
  });

  test('rotates backward when forward rotation is off', async ({ page }) => {
    await page.goto('/list-rotate');
    await page.getByRole('textbox', { name: 'List', exact: true }).fill('a,b,c');
    await page.getByRole('switch', { name: 'Rotate forward (off: backward)', exact: true }).click();
    await page.getByRole('button', { name: 'Rotate', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Rotated list', exact: true })).toHaveValue('b,c,a');
  });
});

test.describe('Tool - List truncate', () => {
  test('keeps the default first three list items', async ({ page }) => {
    await runTextTool(page, '/list-truncate', 'List', 'Cut', 'Cut list', 'a,b,c,d,e', 'a,b,c');
  });

  test('keeps the selected last items when the end option is off', async ({ page }) => {
    await page.goto('/list-truncate');
    await page.getByRole('textbox', { name: 'List', exact: true }).fill('a,b,c,d,e');
    await page.getByRole('spinbutton', { name: 'How many items to keep', exact: true }).fill('2');
    await page.getByRole('switch', { name: 'Keep the first ones (off: the last ones)', exact: true }).click();
    await page.getByRole('button', { name: 'Cut', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Cut list', exact: true })).toHaveValue('d,e');
  });
});

test.describe('Tool - List unwrap', () => {
  test('removes quotes from each line item', async ({ page }) => {
    await page.goto('/list-unwrap');
    await page.getByRole('textbox', { name: 'List', exact: true }).fill('"apple"\n"banana"');
    await page.getByRole('textbox', { name: 'Text to remove from the start', exact: true }).fill('"');
    await page.getByRole('textbox', { name: 'Text to remove from the end', exact: true }).fill('"');
    await page.getByRole('button', { name: 'Remove', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Clean list', exact: true })).toHaveValue('apple\nbanana');
  });
});

test.describe('Tool - List wrap', () => {
  test('wraps each item and deletes empty items by default', async ({ page }) => {
    await runTextTool(
      page,
      '/list-wrap',
      'List',
      'Wrap',
      'Wrapped list',
      'apple,banana,,orange',
      '"apple","banana","orange"',
    );
  });
});

test.describe('Tool - I and L checker', () => {
  test('highlights every ambiguous character in the visible entered text', async ({ page }) => {
    await page.goto('/i-and-l-checker');
    const input = page.getByRole('textbox', { name: 'Text to check:', exact: true });
    const highlightedText = page.locator('.highlighted-text');
    await expect(highlightedText).toHaveCount(0);

    await input.fill('Il1O0x');

    await expect(highlightedText).toHaveText('Il1O0x', { useInnerText: true });
    const characters = highlightedText.locator(':scope > span');
    await expect(characters).toHaveCount(6);

    const expectedHighlights = [
      { index: 0, text: 'I', color: 'rgb(0, 64, 243)' },
      { index: 1, text: 'l', color: 'rgb(243, 156, 18)' },
      { index: 2, text: '1', color: 'rgb(231, 76, 60)' },
      { index: 3, text: 'O', color: 'rgb(142, 68, 173)' },
      { index: 4, text: '0', color: 'rgb(6, 160, 133)' },
    ];

    for (const highlight of expectedHighlights) {
      const character = characters.nth(highlight.index);
      await expect(character).toHaveText(highlight.text);
      await expect(character.locator('span')).toHaveCSS('background-color', highlight.color);
    }

    const ordinaryCharacter = characters.nth(5);
    await expect(ordinaryCharacter).toHaveText('x');
    await expect(ordinaryCharacter.locator('span')).not.toHaveAttribute('style');
  });
});

test.describe('Tool - Text statistics', () => {
  test('shows exact counts for every visible statistic', async ({ page }) => {
    await page.goto('/text-statistics');
    await page.getByPlaceholder('Your text...', { exact: true }).fill('A a! 7 a a a a a a a');

    const expectedStatistics = [
      ['Character count', '20'],
      ['Word count', '10'],
      ['Sentences count', '2'],
      ['Line count', '1'],
      ['Byte size', '20 Bytes'],
      ['Unique Word count', '3'],
      ['Unique Word count (case insensitive)', '2'],
      ['Read Time', '3 seconds'],
      ['Chars (no spaces)', '11'],
      ['Uppercase chars', '1'],
      ['Lowercase chars', '8'],
      ['Digit chars', '1'],
      ['Punctuations', '1'],
      ['Spaces chars', '9'],
      ['Word count (no punct)', '10'],
    ] as const;
    const statistics = page.locator('.n-statistic');
    await expect(statistics).toHaveCount(expectedStatistics.length);

    for (const [index, [label, value]] of expectedStatistics.entries()) {
      await expect(statistics.nth(index)).toHaveText(`${label}${value}`);
    }
  });
});

test.describe('Tool - Text to Unicode names', () => {
  test('shows the Unicode name and code point for each character', async ({ page }) => {
    await page.goto('/text-to-unicode-names');
    await page.getByRole('textbox', { name: 'Enter text to convert to Unicode Names', exact: true }).fill('A!');

    await expect(page.locator('[data-test-id="area-content"]:visible')).toHaveText(
      'A (U+0041: LATIN CAPITAL LETTER A)\n! (U+0021: EXCLAMATION MARK)',
      { useInnerText: true },
    );
  });
});

test.describe('Tool - Unicode to GSM-7', () => {
  test('shows the encoded text and exact single-segment SMS details', async ({ page }) => {
    await page.goto('/unicode-to-gsm7');
    await page
      .getByRole('textbox', { name: 'Your text to encode to GSM-7', exact: true })
      .fill('HELLO');

    await expect(page.locator('[data-test-id="area-content"]:visible')).toHaveText('HELLO', { useInnerText: true });
    await expect(page.getByRole('textbox', { name: 'Encoding:', exact: true })).toHaveValue('GSM-7');
    await expect(page.getByRole('textbox', { name: 'Message size:', exact: true })).toHaveValue('35');
    await expect(page.getByRole('textbox', { name: 'Total size:', exact: true })).toHaveValue('35');
    await expect(page.getByRole('textbox', { name: 'Segments count:', exact: true })).toHaveValue('1');
    await expect(page.getByRole('textbox', { name: 'Non GSM-7 characters:', exact: true })).toHaveValue('');
  });
});

test.describe('Tool - Random line picker', () => {
  test('applies count, repeat, prefix, and refresh to a deterministic one-line input', async ({ page }) => {
    await page.goto('/random-line-picker');
    const input = page.getByTestId('input');
    const output = page.getByTestId('output');
    await input.fill('alpha');
    await expect(output).toHaveValue('alpha');

    const repeat = page.locator('.n-form-item').filter({ hasText: 'Allow repeated lines' }).getByRole('switch');
    const prefix = page.locator('.n-form-item').filter({ hasText: 'Add line numbers' }).getByRole('switch');
    await expect(repeat).toHaveCount(1);
    await expect(prefix).toHaveCount(1);

    await prefix.click();
    await expect(output).toHaveValue('1. alpha');

    await repeat.click();
    const count = page.getByTestId('count').locator('input');
    await count.fill('3');
    await expect(count).toHaveValue('3');
    await count.blur();
    await expect(output).toHaveValue('1. alpha\n2. alpha\n3. alpha');

    await prefix.click();
    await expect(output).toHaveValue('alpha\nalpha\nalpha');
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await expect(output).toHaveValue('alpha\nalpha\nalpha');
  });
});
