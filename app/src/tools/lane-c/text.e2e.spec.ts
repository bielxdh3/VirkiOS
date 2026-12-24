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
