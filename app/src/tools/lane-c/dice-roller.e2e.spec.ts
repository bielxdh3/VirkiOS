import { expect, test } from '@playwright/test';

test('dice-roller: one-sided dice show exact roll and notation statistics', async ({ page }) => {
  await page.goto('/dice-roller');

  await page.getByPlaceholder('Dice configuration', { exact: true }).fill('1d1');

  const outputs = page.locator('.tool-content input[readonly]');
  await expect(outputs).toHaveCount(5);
  await expect(outputs.nth(0)).toHaveValue('1d1: [1] = 1');
  await expect(outputs.nth(1)).toHaveValue('1');
  await expect(outputs.nth(2)).toHaveValue('1');
  await expect(outputs.nth(3)).toHaveValue('1');
  await expect(outputs.nth(4)).toHaveValue('1');

  await page.getByRole('button', { name: 'Refresh roll', exact: true }).click();
  await expect(outputs.nth(0)).toHaveValue('1d1: [1] = 1');
  await expect(outputs.nth(1)).toHaveValue('1');
});
