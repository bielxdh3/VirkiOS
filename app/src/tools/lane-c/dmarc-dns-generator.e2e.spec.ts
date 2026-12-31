import { expect, test, type Page } from '@playwright/test';

async function chooseOption(page: Page, selectIndex: number, label: string) {
  const selects = page.locator('.tool-content .n-select:visible');
  const select = selects.nth(selectIndex);
  await select.click();
  const menus = page.locator('.n-base-select-menu:visible');
  await expect(menus).toHaveCount(1);
  const menu = menus.first();
  const option = menu.locator('.n-base-select-option:visible').filter({ hasText: label });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(menu).toBeHidden();
  await expect(select).toHaveText(label);
}

async function setNumber(page: Page, index: number, value: string) {
  const input = page.locator('.tool-content .n-input-number input').nth(index);
  await input.fill(value);
  await input.press('Enter');
  await expect(input).toHaveValue(value);
}

async function setTextField(page: Page, labelFragment: string, value: string) {
  const input = page.locator('.tool-content .n-form-item').filter({ hasText: labelFragment }).locator('input');
  await expect(input).toHaveCount(1);
  await input.fill(value);
}

test('dmarc-dns-generator: every policy, alignment, report field, and interval produce exact TXT records', async ({ page }) => {
  await page.goto('/dmarc-dns-generator');

  const output = page.getByTestId('area-content');
  await expect(output).toHaveText('v=DMARC1; p=none; sp=none; aspf=r; adkim=r; ri=86400');

  await setTextField(page, 'Domain:', 'example.test');
  await chooseOption(page, 0, 'Reject');
  await chooseOption(page, 1, 'Quarantine');
  await setNumber(page, 0, '40');
  await setTextField(page, 'Aggregate Email', 'aggregate@example.test');
  await setTextField(page, 'Forensic Email', 'forensic@example.test');
  await chooseOption(page, 2, 'Strict (s)');
  await chooseOption(page, 3, 'Strict (s)');
  await setNumber(page, 1, '3600');
  await expect(output).toHaveText(
    'v=DMARC1; p=reject; sp=quarantine; pct=40; rua=mailto:aggregate@example.test; ruf=mailto:forensic@example.test; aspf=s; adkim=s; ri=3600',
  );

  await chooseOption(page, 0, 'Quarantine');
  await chooseOption(page, 1, 'Reject');
  await setNumber(page, 0, '100');
  await setTextField(page, 'Aggregate Email', '');
  await setTextField(page, 'Forensic Email', '');
  await chooseOption(page, 2, 'Relaxed (r)');
  await chooseOption(page, 3, 'Relaxed (r)');
  await expect(output).toHaveText('v=DMARC1; p=quarantine; sp=reject; aspf=r; adkim=r; ri=3600');
});
