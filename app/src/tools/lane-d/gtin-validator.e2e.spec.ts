import { expect, test } from '@playwright/test';

test.describe('Tool - GTIN Validator', () => {
  test('validates and describes every GTIN format', async ({ page }) => {
    await page.goto('/gtin-validator');
    await expect(page).toHaveTitle('GTIN Validator - Virki OS');

    const input = page.getByLabel('GTIN:', { exact: true });
    const alert = page.locator('.n-alert');
    const field = (label: string) => page.getByLabel(label, { exact: true });

    await expect(alert).toHaveCount(0);

    const cases = [
      {
        gtin: '12341238',
        format: 'GTIN-8',
        minified: '12341238',
        minifiedFormat: 'GTIN-8',
        checkDigit: '8',
      },
      {
        gtin: '722510035005',
        format: 'GTIN-12',
        minified: '722510035005',
        minifiedFormat: 'GTIN-12',
        checkDigit: '5',
      },
      {
        gtin: '5901234123457',
        format: 'GTIN-13',
        minified: '5901234123457',
        minifiedFormat: 'GTIN-13',
        checkDigit: '7',
      },
      {
        gtin: '00614141453245',
        format: 'GTIN-14',
        minified: '614141453245',
        minifiedFormat: 'GTIN-12',
        checkDigit: '5',
      },
      {
        gtin: ' 0722510035005 ',
        format: 'GTIN-13',
        minified: '722510035005',
        minifiedFormat: 'GTIN-12',
        checkDigit: '5',
      },
    ];

    for (const { gtin, format, minified, minifiedFormat, checkDigit } of cases) {
      await input.fill(gtin);
      await expect(alert).toHaveText('GTIN is valid');
      await expect(field('Format:')).toHaveValue(format);
      await expect(field('Minified:')).toHaveValue(minified);
      await expect(field('Minified Format:')).toHaveValue(minifiedFormat);
      await expect(field('Check Digit:')).toHaveValue(checkDigit);
    }
  });

  test('reports invalid characters, length and check digit and suggests the check digit', async ({ page }) => {
    await page.goto('/gtin-validator');
    const input = page.getByLabel('GTIN:', { exact: true });
    const alert = page.locator('.n-alert');
    const field = (label: string) => page.getByLabel(label, { exact: true });

    await input.fill('abc');
    await expect(alert).toHaveText('GTIN must contain only digits.');
    await expect(field('Format:')).toHaveValue('');
    await expect(field('Check Digit:')).toHaveValue('');

    await input.fill('84656');
    await expect(alert).toHaveText('GTIN must have 8, 12, 13 or 14 digits.');
    await expect(field('Check Digit:')).toHaveValue('');

    await input.fill('078000053404');
    await expect(alert).toHaveText('GTIN check digit is invalid.');
    await expect(field('Format:')).toHaveValue('');
    await expect(field('Minified:')).toHaveValue('');
    await expect(field('Minified Format:')).toHaveValue('');
    await expect(field('Check Digit:')).toHaveValue('1');

    await input.fill('12341239');
    await expect(alert).toHaveText('GTIN check digit is invalid.');
    await expect(field('Check Digit:')).toHaveValue('8');

    await input.fill('   ');
    await expect(alert).toHaveCount(0);
    await expect(page.locator('.n-card')).toHaveCount(0);
  });
});