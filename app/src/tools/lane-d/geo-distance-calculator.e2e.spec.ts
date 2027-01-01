import { type Locator, type Page, expect, test } from '@playwright/test';

const coordinateInputs = (page: Page) => page.locator('.n-input-number input');
const output = (page: Page, label: string) =>
  page
    .locator('.n-form-item')
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator('span[font-mono]');

async function setNumber(input: Locator, value: string) {
  await input.fill(value);
  await input.press('Enter');
  await expect(input).toHaveValue(value);
}

async function expectDistance(page: Page, label: string, expected: number) {
  await expect
    .poll(async () => {
      const value = Number((await output(page, label).innerText()).trim());
      if (!Number.isFinite(value)) {
        return Number.POSITIVE_INFINITY;
      }
      return Math.abs(value - expected);
    })
    .toBeLessThan(1e-7);
}

async function expectDistances(
  page: Page,
  expected: { km: number; mile: number; meter: number; nmi: number },
) {
  await expectDistance(page, 'Distance (km):', expected.km);
  await expectDistance(page, 'Distance (mile):', expected.mile);
  await expectDistance(page, 'Distance (meter):', expected.meter);
  await expectDistance(page, 'Distance (nmi):', expected.nmi);
}

test.describe('Tool - Geo distance calculator', () => {
  test('computes distances in every unit for several coordinate pairs', async ({ page }) => {
    await page.goto('/geo-distance-calculator');
    await expect(page).toHaveTitle('Geo distance calculator - Virki OS');

    const inputs = coordinateInputs(page);
    await expect(inputs).toHaveCount(4);
    await expectDistances(page, { km: 0, mile: 0, meter: 0, nmi: 0 });

    await setNumber(inputs.nth(0), '51.5074');
    await setNumber(inputs.nth(1), '-0.1278');
    await setNumber(inputs.nth(2), '48.8566');
    await setNumber(inputs.nth(3), '2.3522');
    await expectDistances(page, {
      km: 343.5560603410416,
      mile: 213.54292873183562,
      meter: 343556.0603410416,
      nmi: 185.50193809028144,
    });

    await setNumber(inputs.nth(0), '-33.8688');
    await setNumber(inputs.nth(1), '151.2093');
    await setNumber(inputs.nth(2), '40.7128');
    await setNumber(inputs.nth(3), '-74.006');
    await expectDistances(page, {
      km: 15988.755507039634,
      mile: 9938.074369467424,
      meter: 15988755.507039635,
      nmi: 8633.074704789882,
    });

    await setNumber(inputs.nth(0), '90');
    await setNumber(inputs.nth(1), '0');
    await setNumber(inputs.nth(2), '-90');
    await setNumber(inputs.nth(3), '0');
    await expectDistances(page, {
      km: 20015.086796020572,
      mile: 12440.706908215581,
      meter: 20015086.79602057,
      nmi: 10807.078728348888,
    });

    await setNumber(inputs.nth(0), '12.5');
    await setNumber(inputs.nth(1), '-45');
    await setNumber(inputs.nth(2), '12.5');
    await setNumber(inputs.nth(3), '-45');
    await expectDistances(page, { km: 0, mile: 0, meter: 0, nmi: 0 });
  });

  test('shows a clear error for missing and non-numeric coordinates', async ({ page }) => {
    const inputs = coordinateInputs(page);

    await page.goto('/geo-distance-calculator');
    await inputs.nth(0).fill('');
    await inputs.nth(0).press('Enter');
    await expect(page.locator('.n-alert')).toHaveText(
      'Enter valid coordinates: latitude must be between -90 and 90 and longitude between -180 and 180.',
    );
    for (const label of ['Distance (km):', 'Distance (mile):', 'Distance (meter):', 'Distance (nmi):']) {
      await expect(output(page, label)).toHaveText('');
    }

    await setNumber(inputs.nth(0), '0');
    await expect(page.locator('.n-alert')).toHaveCount(0);
    await expectDistances(page, { km: 0, mile: 0, meter: 0, nmi: 0 });

    await page.goto('/geo-distance-calculator?lat1=abc&lng1=0&lat2=0&lng2=0');
    await expect(page.locator('.n-alert')).toHaveText(
      'Enter valid coordinates: latitude must be between -90 and 90 and longitude between -180 and 180.',
    );
    await expect(output(page, 'Distance (km):')).toHaveText('');
  });
});