import { expect, test } from '@playwright/test';

test.describe('Tool - energy computer', () => {
  test('shows the exact cost from wattage, duration, and price', async ({ page }) => {
    await page.goto('/energy-computer');

    const fields = page.locator('.n-form-item input');
    await expect(fields).toHaveCount(3);
    await fields.nth(0).fill('2000');
    await fields.nth(1).fill('3');
    await fields.nth(2).fill('0.25');
    await fields.nth(2).blur();

    await expect(page.locator('.c-input-text input')).toHaveValue('1.500');
  });
});

test.describe('Tool - food energy converter', () => {
  test('converts exact values from every visible scale', async ({ page }) => {
    await page.goto('/food-energy-converter');

    const valuesByUnit = {
      'Calories (Nutritional, kcal)': '1',
      'Calories (cal)': '1000',
      'Kilojoules (kJ)': '4.184',
      'Joules (J)': '4184',
    };

    for (const [sourceTitle, sourceValue] of Object.entries(valuesByUnit)) {
      const source = page.locator('.n-input-group').filter({ hasText: sourceTitle }).locator('input');
      await expect(source).toHaveCount(1);
      await source.fill(sourceValue);

      for (const [title, expected] of Object.entries(valuesByUnit)) {
        const output = page.locator('.n-input-group').filter({ hasText: title }).locator('input');
        await expect(output).toHaveCount(1);
        await expect(output).toHaveValue(expected);
      }
    }
  });
});
