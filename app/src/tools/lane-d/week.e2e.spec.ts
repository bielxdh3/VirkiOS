import { type Page, expect, test } from '@playwright/test';

// The configured browser zone is Europe/Paris, ahead of UTC, which is where the picked day used to slip.
const result = (page: Page, label: string) =>
  page.locator('.c-input-text').filter({ has: page.getByText(label, { exact: true }) }).locator('input');

const card = (page: Page, title: string) => page.locator('.c-card').filter({ hasText: title }).last();

async function fillNumber(page: Page, title: string, label: string, value: string) {
  const input = card(page, title)
    .locator('.n-form-item')
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator('input');
  await input.fill(value);
  await input.blur();
}

test.describe('Tool - Week number converter', () => {
  test('keeps the typed day and shows its week numbers', async ({ page }) => {
    await page.goto('/week-number-converter');
    const date = page.locator('.n-date-picker input');
    await date.fill('2024-12-30');
    await date.press('Enter');
    await date.blur();

    await expect(date).toHaveValue('2024-12-30');
    await expect(result(page, 'Local Week in Year:')).toHaveValue('1');
    await expect(result(page, 'ISO Week (in Year):')).toHaveValue('1');
    await expect(result(page, 'Week in month:')).toHaveValue('5');

    await date.fill('not a date');
    await date.blur();
    await expect(date).toHaveValue('2024-12-30');
  });

  test('finds the Monday of an ISO week and of a week in a month', async ({ page }) => {
    await page.goto('/week-number-converter');
    const byIso = 'ISO Week number to date';
    await fillNumber(page, byIso, 'ISO Week number:', '10');
    await fillNumber(page, byIso, 'Year:', '2024');
    await expect(card(page, byIso).locator('input[readonly]')).toHaveValue(/^Mon Mar 04 2024 00:00:00 /);

    const byMonth = 'Week number in month to date';
    await fillNumber(page, byMonth, 'Week in month:', '2');
    await fillNumber(page, byMonth, 'Month:', '3');
    await fillNumber(page, byMonth, 'Year:', '2024');
    await expect(card(page, byMonth).locator('input[readonly]')).toHaveValue(/^Mon Mar 11 2024 00:00:00 /);
  });
});
