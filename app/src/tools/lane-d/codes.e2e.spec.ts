import { type Page, expect, test } from '@playwright/test';

test.describe('Tool - ISBN validator', () => {
  const input = (page: Page) => page.getByTestId('isbn-input');
  const row = (page: Page, label: string) =>
    page
      .locator('.c-key-value-list__item')
      .filter({ has: page.locator('.c-key-value-list__key').getByText(label, { exact: true }) })
      .locator('.c-key-value-list__value');

  test('parses a valid ISBN into both formats', async ({ page }) => {
    await page.goto('/isbn-validator-and-parser');
    await input(page).fill('9780306406157');

    await expect(row(page, 'Is ISBN valid ?')).toHaveText('Yes');
    await expect(row(page, 'Country')).toHaveText('English language');
    await expect(row(page, 'ISBN 13')).toHaveText('9780306406157');
    await expect(row(page, 'ISBN 13 Formatted')).toHaveText('978-0-306-40615-7');
    await expect(row(page, 'ISBN 10')).toHaveText('0306406152');
    await expect(row(page, 'ISBN 10 Formatted')).toHaveText('0-306-40615-2');
    await expect(page.getByText('Invalid ISBN.')).toBeHidden();
  });

  test('rejects a wrong check digit and suggests the right one', async ({ page }) => {
    await page.goto('/isbn-validator-and-parser');
    await input(page).fill('9780306406158');

    await expect(page.getByText('Invalid ISBN.')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Probably correct' })).toHaveValue('978-0-306-40615-7');
  });
});
