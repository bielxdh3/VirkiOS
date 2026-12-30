import { expect, test } from '@playwright/test';

test.describe('Tool - Color converter', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/color-converter');
  });

  test('Has title', async ({ page }) => {
    await expect(page).toHaveTitle('Color converter - Virki OS');
  });

  test('Color is converted from its name to other formats', async ({ page }) => {
    await page.getByTestId('input-name').fill('olive');

    expect(await page.getByTestId('input-name').inputValue()).toEqual('olive');
    expect(await page.getByTestId('input-hex').inputValue()).toEqual('#808000');
    expect(await page.getByTestId('input-rgb').inputValue()).toEqual('rgb(128, 128, 0)');
    expect(await page.getByTestId('input-hsl').inputValue()).toEqual('hsl(60, 100%, 25%)');
    expect(await page.getByTestId('input-hwb').inputValue()).toEqual('hwb(60 0% 50%)');
    expect(await page.getByTestId('input-cmyk').inputValue()).toEqual('device-cmyk(0% 0% 100% 50%)');
    expect(await page.getByTestId('input-lch').inputValue()).toEqual('lch(52.15% 56.81 99.57)');
  });

  test('Every color format shows the exact result for black', async ({ page }) => {
    const colorInputs = [
      ['name', 'black'],
      ['hex', '#000000'],
      ['rgb', 'rgb(0, 0, 0)'],
      ['hsl', 'hsl(0, 0%, 0%)'],
      ['hwb', 'hwb(0 0% 100%)'],
      ['cmyk', 'device-cmyk(0% 0% 0% 100%)'],
      ['lch', 'lch(0% 0 0)'],
      ['lab', 'lab(0% 0 0)'],
      ['xyz', '{"x":0,"y":0,"z":0,"a":1}'],
      ['oklab', 'oklab(0% 0 0)'],
      ['oklch', 'oklch(0% 0 0)'],
    ] as const;

    for (const [format, value] of colorInputs) {
      if (format === 'name') {
        await page.getByTestId('input-hex').fill('#ffffff');
      } else {
        await page.getByTestId('input-name').fill('white');
      }
      await page.getByTestId(`input-${format}`).fill(value);
      await expect(page.getByTestId('input-hex')).toHaveValue('#000000');
    }

    await expect(page.getByTestId('input-hex')).toHaveValue('#000000');
    await expect(page.getByTestId('input-rgb')).toHaveValue('rgb(0, 0, 0)');
    await expect(page.getByTestId('input-hsl')).toHaveValue('hsl(0, 0%, 0%)');
    await expect(page.getByTestId('input-hwb')).toHaveValue('hwb(0 0% 100%)');
    await expect(page.getByTestId('input-cmyk')).toHaveValue('device-cmyk(0% 0% 0% 100%)');
    await expect(page.getByTestId('input-lch')).toHaveValue('lch(0% 0 0)');
    await expect(page.getByTestId('input-lab')).toHaveValue('lab(0 0 0)');
    await expect(page.getByTestId('input-xyz')).toHaveValue('{"x":0,"y":0,"z":0,"a":1}');
    await expect(page.getByTestId('input-oklab')).toHaveValue('oklab(0% 0 0)');
    await expect(page.getByTestId('input-oklch')).toHaveValue('oklch(0% 0 0)');
    await page.getByTestId('input-hex').fill('#000000');
    await expect(page.getByTestId('input-name')).toHaveValue('black');
  });

  test('The color picker and every transformation option change the visible conversions', async ({ page }) => {
    const rgb = page.getByTestId('input-rgb');
    const transformation = (label: string) =>
      page.locator('.tool-content .n-form-item').filter({ hasText: label }).locator('.n-checkbox');
    const picker = page.locator('.tool-content .n-color-picker');
    await picker.click();
    const pickerInput = page.locator('.n-color-picker-panel:visible input').last();
    await pickerInput.fill('#ff0000');
    await pickerInput.press('Enter');
    await page.keyboard.press('Escape');
    await expect(rgb).toHaveValue('rgb(255, 0, 0)');

    await transformation('Grayscale').click();
    await expect(rgb).toHaveValue('rgb(128, 128, 128)');
    await transformation('Grayscale').click();
    await transformation('Invert').click();
    await expect(rgb).toHaveValue('rgb(0, 255, 255)');
    await transformation('Invert').click();

    const hex = page.getByTestId('input-hex');
    const saturation = page.locator('.tool-content .n-input-number input').nth(0);
    await hex.fill('#333333');
    await saturation.fill('100');
    await saturation.press('Enter');
    await expect(rgb).toHaveValue('rgb(102, 0, 0)');
    await hex.fill('#660000');
    await saturation.fill('-100');
    await saturation.press('Enter');
    await expect(rgb).toHaveValue('rgb(51, 51, 51)');

    await page.goto('/color-converter');
    const brightness = page.locator('.tool-content .n-input-number input').nth(1);
    await hex.fill('#000000');
    await brightness.fill('100');
    await brightness.press('Enter');
    await expect(rgb).toHaveValue('rgb(255, 255, 255)');
    await hex.fill('#ffffff');
    await brightness.fill('-100');
    await brightness.press('Enter');
    await expect(rgb).toHaveValue('rgb(0, 0, 0)');
  });

  test('An invalid color shows its format-specific error', async ({ page }) => {
    await page.getByTestId('input-hex').fill('not a color');

    await expect(page.getByText('Invalid hex format.', { exact: true })).toBeVisible();
  });
});
