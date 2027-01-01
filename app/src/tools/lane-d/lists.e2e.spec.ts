import { type Page, expect, test } from '@playwright/test';

const input = (page: Page) => page.locator('[data-test="input"] textarea').first();
const output = (page: Page) => page.locator('[data-test="output"] textarea').first();
const option = (page: Page, label: string) => page.locator('.vk-field').filter({ hasText: label });

async function run(page: Page, text: string) {
  await input(page).fill(text);
  const button = page.locator('[data-test="run"]');
  if (await button.count()) {
    await button.click();
  }
}

test.describe('Tool - ROT13', () => {
  test('rotates letters only, and applying it again undoes it', async ({ page }) => {
    await page.goto('/rot13');
    await run(page, 'Hello, World! abc XYZ 123');
    await expect(output(page)).toHaveValue('Uryyb, Jbeyq! nop KLM 123');

    await run(page, 'Uryyb, Jbeyq! nop KLM 123');
    await expect(output(page)).toHaveValue('Hello, World! abc XYZ 123');
  });
});

test.describe('Tool - leap year check', () => {
  test('answers for each line and flags what is not a year', async ({ page }) => {
    await page.goto('/check-leap-years');
    await run(page, '2000\n1900\n2024\n2023\nabc');

    await expect(output(page)).toHaveValue(
      [
        '2000 is a leap year.',
        '1900 is not a leap year.',
        '2024 is a leap year.',
        '2023 is not a leap year.',
        'abc: Invalid year',
      ].join('\n'),
    );
  });
});

test.describe('Tool - wrap list items', () => {
  test('applies every option', async ({ page }) => {
    await page.goto('/list-wrap');
    await run(page, 'a,,b');
    await expect(output(page)).toHaveValue('"a","b"');

    await option(page, 'Ignore empty items').getByRole('switch').click();
    await run(page, 'a,,b');
    await expect(output(page)).toHaveValue('"a","","b"');

    await option(page, 'Separator of the result').locator('input').fill(' / ');
    await option(page, 'Text before each item').locator('input').fill('<');
    await option(page, 'Text after each item').locator('input').fill('>');
    await option(page, 'Separator of the input list').locator('input').fill(';');
    await run(page, 'a;b');
    await expect(output(page)).toHaveValue('<a> / <b>');

    await option(page, 'How to split the items').getByText('By regular expression').click();
    await option(page, 'Separator of the input list').locator('input').fill('[;|]');
    await run(page, 'a;b|c');
    await expect(output(page)).toHaveValue('<a> / <b> / <c>');

    await option(page, 'Separator of the input list').locator('input').fill('(');
    await run(page, 'a;b');
    await expect(page.getByText('The regular expression of the separator is not valid.').first()).toBeVisible();
  });
});

test.describe('Tool - group a list into chunks', () => {
  test('applies every option', async ({ page }) => {
    await page.goto('/list-chunk');
    await run(page, 'a,b,,c,d,e');
    await expect(output(page)).toHaveValue('[a,b]\n[c,d]\n[e]');

    await option(page, 'Fill up the last group').getByRole('switch').click();
    await option(page, 'What to fill it with').locator('input').fill('x');
    await option(page, 'Separator between the items of a group').locator('input').fill('-');
    await option(page, 'Separator between groups').locator('input').fill(' ; ');
    await option(page, 'Text before each group').locator('input').fill('(');
    await option(page, 'Text after each group').locator('input').fill(')');
    await run(page, 'a,b,c,d,e');
    await expect(output(page)).toHaveValue('(a-b) ; (c-d) ; (e-x)');

    await option(page, 'Items per group').locator('input').fill('3');
    await option(page, 'Items per group').locator('input').blur();
    await option(page, 'Ignore empty items').getByRole('switch').click();
    await run(page, 'a,,b,c');
    await expect(output(page)).toHaveValue('(a--b) ; (c-x-x)');

    await option(page, 'How to split the items').getByText('By regular expression').click();
    await option(page, 'Separator of the input list').locator('input').fill('(');
    await run(page, 'a,b');
    await expect(page.getByText('The regular expression of the separator is not valid.').first()).toBeVisible();
  });
});

test.describe('Tool - Unicode to Java entities', () => {
  const field = (page: Page, id: string) => page.getByTestId(id);

  test('converts both ways', async ({ page }) => {
    await page.goto('/unicode-to-java-entities');
    await field(page, 'unicode-to-entities-input').fill('Héllo € A');
    await expect(field(page, 'unicode-to-entities-output')).toHaveValue('H\\u00E9llo \\u20AC A');

    await field(page, 'entities-to-unicode-input').fill('H\\u00E9llo \\u20AC A');
    await expect(field(page, 'entities-to-unicode-output')).toHaveValue('Héllo € A');
  });

  test('explains a broken entity instead of inventing a character', async ({ page }) => {
    await page.goto('/unicode-to-java-entities');
    await field(page, 'entities-to-unicode-input').fill('\\uZZZZ');

    await expect(page.getByText('Each \\u must be followed by 4 hexadecimal digits.')).toBeVisible();
    await expect(field(page, 'entities-to-unicode-output')).toHaveValue('');
  });
});
