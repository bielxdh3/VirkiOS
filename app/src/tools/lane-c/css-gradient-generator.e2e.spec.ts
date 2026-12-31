import { expect, test, type Page } from '@playwright/test';

async function setStopColor(page: Page, index: number, value: string) {
  await page.locator('.color-stop-item').nth(index).locator('.n-color-picker').click();
  const input = page.locator('.n-color-picker-panel:visible input').last();
  await expect(input).toBeVisible();
  await input.fill(value);
  await input.press('Enter');
  await page.keyboard.press('Escape');
}

async function setStopPosition(page: Page, index: number, value: string) {
  const input = page.locator('.color-stop-item').nth(index).locator('.n-input-number input');
  await input.fill(value);
  await input.press('Enter');
  await expect(input).toHaveValue(value);
}

test('css-gradient-generator: type, angle boundaries, and editable color stops show exact CSS', async ({ page }) => {
  await page.goto('/css-gradient-generator');

  const output = page.getByTestId('area-content');
  await expect(output).toHaveText('linear-gradient(90deg, #ff0000 0%, #0000ff 100%)');

  const angle = page.locator('.tool-content .n-input-number input').first();
  await expect(angle).toHaveValue('90');
  await angle.fill('0');
  await angle.press('Enter');
  await expect(output).toHaveText('linear-gradient(0deg, #ff0000 0%, #0000ff 100%)');
  await angle.fill('360');
  await angle.press('Enter');
  await expect(output).toHaveText('linear-gradient(360deg, #ff0000 0%, #0000ff 100%)');

  await angle.fill('');
  await angle.press('Enter');
  await expect(output).toHaveText('linear-gradient(360deg, #ff0000 0%, #0000ff 100%)');
  await page.reload();
  await expect(output).toHaveText('linear-gradient(360deg, #ff0000 0%, #0000ff 100%)');
  await expect(angle).toHaveValue('360');

  await setStopColor(page, 0, '#00ff00');
  await expect(output).toHaveText('linear-gradient(360deg, #00ff00FF 0%, #0000ff 100%)');
  await page.getByRole('button', { name: 'Add Color Stop', exact: true }).click();
  await expect(output).toHaveText('linear-gradient(360deg, #00ff00FF 0%, #ffffff 50%, #0000ff 100%)');

  await setStopColor(page, 2, '#ffff00');
  await setStopPosition(page, 2, '25');
  await expect(output).toHaveText('linear-gradient(360deg, #00ff00FF 0%, #ffff00FF 25%, #0000ff 100%)');
  await setStopPosition(page, 1, '75');
  await expect(output).toHaveText('linear-gradient(360deg, #00ff00FF 0%, #ffff00FF 25%, #0000ff 75%)');

  await page.getByText('Radial', { exact: true }).click();
  await expect(output).toHaveText('radial-gradient(#00ff00FF 0%, #ffff00FF 25%, #0000ff 75%)');
  await page.getByRole('button', { name: 'Remove', exact: true }).nth(2).click();
  await expect(output).toHaveText('radial-gradient(#00ff00FF 0%, #0000ff 75%)');

  await page.getByText('Linear', { exact: true }).click();
  await expect(output).toHaveText('linear-gradient(360deg, #00ff00FF 0%, #0000ff 75%)');
});
