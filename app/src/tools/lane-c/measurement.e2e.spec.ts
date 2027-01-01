import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['geo-distance-calculator'].texts;

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

async function setCoordinate(page: Page, groupLabel: string, index: number, value: string) {
  const input = formItem(page, groupLabel).locator('.n-input-number input').nth(index);
  await input.fill(value);
  await input.blur();
  await expect(input).toHaveValue(String(Number(value)));
}

async function expectDistance(page: Page, label: string, expected: string) {
  const item = formItem(page, label);
  await expect(item).toHaveCount(1);
  const value = item.locator('.n-form-item-blank');
  const expectedNumber = Number(expected);
  await expect
    .poll(async () => {
      const text = (await value.innerText()).trim();
      const rendered = Number(text);
      return (
        text !== ''
        && Number.isFinite(rendered)
        && Math.abs(rendered - expectedNumber) <= Math.max(1e-9, Math.abs(expectedNumber) * 1e-12)
      );
    })
    .toBe(true);
}

test.describe('Measurement - geo-distance-calculator', () => {
  test('computes distances in every unit between both pairs of coordinates', async ({ page }) => {
    await page.goto('/geo-distance-calculator');
    await expectDistance(page, tool['label-distance-km'], '0');
    await expectDistance(page, tool['label-distance-mile'], '0');
    await expectDistance(page, tool['label-distance-meter'], '0');
    await expectDistance(page, tool['label-distance-nmi'], '0');

    await setCoordinate(page, tool['label-geolocation-1-latitude-longitude'], 0, '48.8566');
    await setCoordinate(page, tool['label-geolocation-1-latitude-longitude'], 1, '2.3522');
    await setCoordinate(page, tool['label-geolocation-2-latitude-longitude'], 0, '51.5074');
    await setCoordinate(page, tool['label-geolocation-2-latitude-longitude'], 1, '-0.1278');
    await expectDistance(page, tool['label-distance-km'], '343.5560603410416');
    await expectDistance(page, tool['label-distance-mile'], '213.54292873183562');
    await expectDistance(page, tool['label-distance-meter'], '343556.0603410416');
    await expectDistance(page, tool['label-distance-nmi'], '185.50193809028144');

    await setCoordinate(page, tool['label-geolocation-1-latitude-longitude'], 0, '40.7128');
    await setCoordinate(page, tool['label-geolocation-1-latitude-longitude'], 1, '-74.0060');
    await setCoordinate(page, tool['label-geolocation-2-latitude-longitude'], 0, '34.0522');
    await setCoordinate(page, tool['label-geolocation-2-latitude-longitude'], 1, '-118.2437');
    await expectDistance(page, tool['label-distance-km'], '3935.746254609723');
    await expectDistance(page, tool['label-distance-mile'], '2446.3279184201074');
    await expectDistance(page, tool['label-distance-meter'], '3935746.254609723');
    await expectDistance(page, tool['label-distance-nmi'], '2125.0929392336284');
  });

  test('reports missing and out-of-range coordinates and recovers with valid values', async ({ page }) => {
    await page.goto('/geo-distance-calculator?lat1=91&lng1=2.3522&lat2=51.5074&lng2=-0.1278');
    await expect(page.getByRole('alert')).toHaveText(tool['message-invalid-coordinates']);
    const position = page.locator('.c-card').filter({ hasText: tool['title-your-position'] });
    for (const label of [tool['label-latitude'], tool['label-longitude'], tool['label-altitude'], tool['label-heading']]) {
      await expect(
        position.locator('.n-form-item').filter({ hasText: label }).getByText('Unknown', { exact: true }),
      ).toBeVisible();
    }
    await expect(
      position.locator('.n-form-item').filter({ hasText: tool['label-accuracy'] }).getByText('0', { exact: true }),
    ).toBeVisible();
    await expect(formItem(page, tool['label-distance-km'])).toHaveCount(0);
    await expect(formItem(page, tool['label-distance-mile'])).toHaveCount(0);
    await expect(formItem(page, tool['label-distance-meter'])).toHaveCount(0);
    await expect(formItem(page, tool['label-distance-nmi'])).toHaveCount(0);

    await setCoordinate(page, tool['label-geolocation-1-latitude-longitude'], 0, '48.8566');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expectDistance(page, tool['label-distance-km'], '343.5560603410416');
    await expectDistance(page, tool['label-distance-mile'], '213.54292873183562');
    await expectDistance(page, tool['label-distance-meter'], '343556.0603410416');
    await expectDistance(page, tool['label-distance-nmi'], '185.50193809028144');

    const latitude = formItem(page, tool['label-geolocation-1-latitude-longitude']).locator('input').nth(0);
    await latitude.fill('');
    await latitude.blur();
    await expect(page.getByRole('alert')).toHaveText(tool['message-invalid-coordinates']);
    await expect(formItem(page, tool['label-distance-km'])).toHaveCount(0);

    await setCoordinate(page, tool['label-geolocation-1-latitude-longitude'], 0, '48.8566');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expectDistance(page, tool['label-distance-km'], '343.5560603410416');
  });

  test('displays the current browser position when geolocation is available', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 48.8566, longitude: 2.3522, accuracy: 10 });
    await page.goto('/geo-distance-calculator');

    const position = page.locator('.c-card').filter({ hasText: tool['title-your-position'] });
    await expect(
      position.locator('.n-form-item').filter({ hasText: tool['label-latitude'] }).getByText('48.8566', { exact: true }),
    ).toBeVisible();
    await expect(
      position.locator('.n-form-item').filter({ hasText: tool['label-longitude'] }).getByText('2.3522', { exact: true }),
    ).toBeVisible();
    await expect(
      position.locator('.n-form-item').filter({ hasText: tool['label-accuracy'] }).getByText('10', { exact: true }),
    ).toBeVisible();
    await expect(
      position.locator('.n-form-item').filter({ hasText: tool['label-altitude'] }).getByText('Unknown', { exact: true }),
    ).toBeVisible();
  });
});