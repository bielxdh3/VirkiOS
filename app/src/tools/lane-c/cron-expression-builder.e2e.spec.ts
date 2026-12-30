import { expect, test } from '@playwright/test';

test('cron-expression-builder: every, specific, range and increment modes show exact expressions', async ({ page }) => {
  await page.goto('/cron-expression-builder');

  const output = page.locator('.tool-content').getByRole('textbox').nth(1);
  await expect(output).toHaveValue('* * * * *');
  await page.getByRole('tab', { name: 'Minutes', exact: true }).click();

  const mode = page.locator('.tool-content .n-select').first();
  const chooseMode = async (value: string) => {
    await mode.click();
    await page.locator('.n-base-select-option:visible').getByText(value, { exact: true }).click();
  };

  await chooseMode('Specific values');
  await page.getByRole('checkbox', { name: '2', exact: true }).click();
  await page.getByRole('checkbox', { name: '7', exact: true }).click();
  await expect(output).toHaveValue('2,7 * * * *');

  await chooseMode('Range');
  const range = page.locator('.tool-content .n-input-number input');
  await range.nth(0).fill('5');
  await range.nth(0).press('Enter');
  await range.nth(1).fill('10');
  await range.nth(1).press('Enter');
  await expect(output).toHaveValue('5-10 * * * *');

  await chooseMode('Increment');
  const increment = page.locator('.tool-content .n-input-number input');
  await increment.nth(0).fill('2');
  await increment.nth(0).press('Enter');
  await increment.nth(1).fill('5');
  await increment.nth(1).press('Enter');
  await expect(output).toHaveValue('2/5 * * * *');

  await chooseMode('every');
  await expect(output).toHaveValue('* * * * *');
});
