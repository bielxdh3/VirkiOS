import { type Page, expect, test } from '@playwright/test';

const field = (page: Page, label: string) =>
  page
    .locator('.n-input-group')
    .filter({ has: page.locator('.n-input-group-label').getByText(label, { exact: true }) })
    .locator('input');

test.describe('Tool - Illuminance converter', () => {
  test('converts each of the five units into every other unit', async ({ page }) => {
    await page.goto('/illuminance-converter');
    await expect(field(page, 'Lux')).toHaveValue('20000');

    const cases = [
      {
        source: 'Lux',
        value: '1',
        expected: { Lux: 1, 'Foot-Candles': 0.092903, Nox: 1000, Phot: 0.0001, Flame: 0.023225 },
      },
      {
        source: 'Foot-Candles',
        value: '10',
        expected: {
          Lux: 107.639104,
          'Foot-Candles': 10,
          Nox: 107639.104167,
          Phot: 0.010763,
          Flame: 2.499999,
        },
      },
      {
        source: 'Nox',
        value: '5000',
        expected: { Lux: 5, 'Foot-Candles': 0.464515, Nox: 5000, Phot: 0.0005, Flame: 0.116128 },
      },
      {
        source: 'Phot',
        value: '2',
        expected: {
          Lux: 20000,
          'Foot-Candles': 1858.0608,
          Nox: 20000000,
          Phot: 2,
          Flame: 464.5152,
        },
      },
      {
        source: 'Flame',
        value: '4',
        expected: {
          Lux: 172.222566,
          'Foot-Candles': 15.999999,
          Nox: 172222.566667,
          Phot: 0.017222,
          Flame: 4,
        },
      },
    ];

    for (const item of cases) {
      await field(page, item.source).fill(item.value);
      await expect
        .poll(async () => {
          const mismatches: string[] = [];
          for (const [unit, expected] of Object.entries(item.expected)) {
            const shown = (await field(page, unit).inputValue()).replaceAll(',', '');
            const tolerance = Math.max(Math.abs(expected) * 1e-9, 1e-6);
            if (!shown || Math.abs(Number(shown) - expected) > tolerance) {
              mismatches.push(`${unit}: expected ${expected}, got ${shown || 'empty'}`);
            }
          }
          return mismatches;
        })
        .toEqual([]);
    }
  });

  test('shows a clear error when a field is emptied and recovers with a new value', async ({ page }) => {
    await page.goto('/illuminance-converter');
    const lux = field(page, 'Lux');
    await lux.fill('');
    await lux.blur();

    const alert = page.getByRole('alert');
    await expect(alert).toHaveText('Enter a valid number.');
    for (const label of ['Lux', 'Foot-Candles', 'Nox', 'Phot', 'Flame']) {
      await expect(field(page, label)).toHaveValue('');
    }

    await field(page, 'Lux').fill('2');
    await expect(alert).toHaveCount(0);
    await expect(field(page, 'Nox')).toHaveValue('2000');
    await expect(field(page, 'Phot')).toHaveValue('0.0002');
  });
});