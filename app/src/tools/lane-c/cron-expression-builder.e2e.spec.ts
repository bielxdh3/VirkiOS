import { expect, test, type Page } from '@playwright/test';

async function chooseOption(page: Page, selectIndex: number, label: string) {
  const selects = page.locator('.tool-content .n-select:visible');
  const select = selects.nth(selectIndex);
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const visibleMenus = page.locator('.n-base-select-menu:visible');
  await expect(visibleMenus).toHaveCount(1);
  const menu = visibleMenus.first();
  const options = menu.locator('.n-base-select-option:visible');
  const option = options.filter({ hasText: label });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(select).toContainText(label);
  if ((await visibleMenus.count()) > 0) {
    await page.keyboard.press('Escape');
  }
  await expect(visibleMenus).toHaveCount(0);
}

async function chooseMode(page: Page, label: string) {
  await chooseOption(page, 0, label);
}

async function setNumberInputs(page: Page, values: string[]) {
  const inputs = page.locator('.tool-content .n-input-number:visible input');
  await expect(inputs).toHaveCount(values.length);
  for (const [index, value] of values.entries()) {
    await inputs.nth(index).fill(value);
    await inputs.nth(index).press('Enter');
  }
}

async function chooseField(page: Page, label: string) {
  const tab = page.locator('.tool-content .n-tabs-tab:visible').getByText(label, { exact: true });
  await expect(tab).toHaveCount(1);
  await tab.click();
  await expect(page.locator('.tool-content .n-tabs-tab--active').getByText(label, { exact: true })).toBeVisible();
}

test('cron-expression-builder: every field mode, parsed expressions, and validation show exact cron output', async ({ page }) => {
  await page.goto('/cron-expression-builder');

  const output = page.locator('.tool-content').getByRole('textbox').nth(1);
  await expect(output).toHaveValue('* * * * *');

  await chooseMode(page, 'Specific values');
  await page.getByRole('checkbox', { name: '2', exact: true }).click();
  await page.getByRole('checkbox', { name: '7', exact: true }).click();
  await expect(output).toHaveValue('2,7 * * * *');

  await chooseMode(page, 'Range');
  await setNumberInputs(page, ['5', '10']);
  await expect(output).toHaveValue('5-10 * * * *');

  await chooseMode(page, 'Increment');
  await setNumberInputs(page, ['2', '5']);
  await expect(output).toHaveValue('2/5 * * * *');

  await chooseMode(page, 'every');
  await expect(output).toHaveValue('* * * * *');

  await chooseField(page, 'Hours');
  await chooseMode(page, 'Specific values');
  await page.getByRole('checkbox', { name: '4', exact: true }).click();
  await page.getByRole('checkbox', { name: '8', exact: true }).click();
  await expect(output).toHaveValue('* 4,8 * * *');
  await chooseMode(page, 'Range');
  await setNumberInputs(page, ['6', '18']);
  await expect(output).toHaveValue('* 6-18 * * *');
  await chooseMode(page, 'Increment');
  await setNumberInputs(page, ['3', '6']);
  await expect(output).toHaveValue('* 3/6 * * *');
  await chooseMode(page, 'every');
  await expect(output).toHaveValue('* * * * *');

  await chooseField(page, 'Day of Month');
  await chooseMode(page, 'Specific values');
  await page.getByRole('checkbox', { name: '2', exact: true }).click();
  await page.getByRole('checkbox', { name: '14', exact: true }).click();
  await expect(output).toHaveValue('* * 2,14 * *');
  await chooseMode(page, 'Range');
  await setNumberInputs(page, ['1', '15']);
  await expect(output).toHaveValue('* * 1-15 * *');
  await chooseMode(page, 'Increment');
  await setNumberInputs(page, ['4', '10']);
  await expect(output).toHaveValue('* * 4/10 * *');
  await chooseMode(page, 'every');
  await expect(output).toHaveValue('* * * * *');

  await chooseField(page, 'Month');
  await chooseMode(page, 'Specific values');
  await page.getByRole('checkbox', { name: 'January', exact: true }).click();
  await page.getByRole('checkbox', { name: 'May', exact: true }).click();
  await expect(output).toHaveValue('* * * 1,5 *');
  await chooseMode(page, 'Range');
  await chooseOption(page, 1, 'February');
  await chooseOption(page, 2, 'April');
  await expect(output).toHaveValue('* * * 2-4 *');
  await chooseMode(page, 'Increment');
  await chooseOption(page, 1, 'March');
  await setNumberInputs(page, ['4']);
  await expect(output).toHaveValue('* * * 3/4 *');
  await chooseMode(page, 'every');
  await expect(output).toHaveValue('* * * * *');

  await chooseField(page, 'Day of Week');
  await chooseMode(page, 'Specific values');
  await page.getByRole('checkbox', { name: 'Sunday', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Friday', exact: true }).click();
  await expect(output).toHaveValue('* * * * 0,5');
  await chooseMode(page, 'Range');
  await chooseOption(page, 1, 'Monday');
  await chooseOption(page, 2, 'Thursday');
  await expect(output).toHaveValue('* * * * 1-4');
  await chooseMode(page, 'Increment');
  await chooseOption(page, 1, 'Monday');
  await setNumberInputs(page, ['2']);
  await expect(output).toHaveValue('* * * * 1/2');
  await chooseMode(page, 'every');
  await expect(output).toHaveValue('* * * * *');

  const cronInput = page.locator('.tool-content').getByRole('textbox').first();
  await cronInput.fill('15/10 4-8 * 2,4 1/2');
  await expect(output).toHaveValue('15/10 4-8 * 2,4 1/2');

  await cronInput.fill('5 6 7 8 1');
  await expect(output).toHaveValue('5 6 7 8 1');
  await expect(page.getByText('Day of Month and Day of Week cannot both be specific', { exact: true })).toBeVisible();
});
