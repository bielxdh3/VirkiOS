import { expect, test } from '@playwright/test';

test('css-gradient-generator: linear angle, radial mode, and color-stop actions show exact CSS', async ({ page }) => {
  await page.goto('/css-gradient-generator');

  const output = page.getByTestId('area-content');
  await expect(output).toHaveText('linear-gradient(90deg, #ff0000 0%, #0000ff 100%)');

  await page.getByRole('slider').first().press('ArrowRight');
  await expect(output).toHaveText('linear-gradient(91deg, #ff0000 0%, #0000ff 100%)');

  await page.getByRole('radio', { name: 'Radial', exact: true }).click();
  await expect(output).toHaveText('radial-gradient(#ff0000 0%, #0000ff 100%)');

  await page.getByRole('button', { name: 'Add Color Stop', exact: true }).click();
  await expect(output).toHaveText('radial-gradient(#ff0000 0%, #ffffff 50%, #0000ff 100%)');
  await page.getByRole('button', { name: 'Remove', exact: true }).nth(1).click();
  await expect(output).toHaveText('radial-gradient(#ff0000 0%, #0000ff 100%)');
});
