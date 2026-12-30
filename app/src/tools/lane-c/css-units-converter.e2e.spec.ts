import { expect, test } from '@playwright/test';

test('css-units-converter: every source and target unit produces the exact conversion', async ({ page }) => {
  await page.goto('/css-units-converter');

  const selects = page.locator('.tool-content .n-select');
  await expect(selects).toHaveCount(2);
  const value = page.locator('.tool-content .n-input-number input').first();
  const result = page.locator('.tool-content .n-p').first();
  const chooseUnit = async (index: number, label: string) => {
    const select = selects.nth(index);
    await select.click();
    const options = page.locator('.n-base-select-option:visible');
    await expect(options).toHaveCount(6);
    const option = options.filter({ hasText: label });
    await option.click();
    await expect(select).toHaveText(label);
  };

  const targets = [
    ['Pixels (px)', '16px = 16.00px'],
    ['Ems (em)', '16px = 1.00em (for base font size of 16px)'],
    ['Rems (rem)', '16px = 1.00rem (for base font size of 16px)'],
    ['Percent (%)', '16px = 100.00% (for base font size of 16px)'],
    ['Viewport Width (vw)', '16px = 1.11vw (for viewport of 1440x900)'],
    ['Viewport Height (vh)', '16px = 1.78vh (for viewport of 1440x900)'],
  ] as const;
  for (const [unit, expected] of targets) {
    await chooseUnit(1, unit);
    await expect(result).toHaveText(expected);
  }

  const sources = [
    ['Pixels (px)', '16', '16px = 16.00px'],
    ['Ems (em)', '2', '2em = 32.00px (for base font size of 16px)'],
    ['Rems (rem)', '2', '2rem = 32.00px (for base font size of 16px)'],
    ['Percent (%)', '50', '50% = 8.00px (for base font size of 16px)'],
    ['Viewport Width (vw)', '10', '10vw = 144.00px (for viewport of 1440x900)'],
    ['Viewport Height (vh)', '10', '10vh = 90.00px (for viewport of 1440x900)'],
  ] as const;
  for (const [unit, inputValue, expected] of sources) {
    await chooseUnit(0, unit);
    await chooseUnit(1, 'Pixels (px)');
    await value.fill(inputValue);
    await value.press('Enter');
    await expect(result).toHaveText(expected);
  }
});
