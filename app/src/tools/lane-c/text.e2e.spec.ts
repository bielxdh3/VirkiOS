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
