import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

// Calculators: known input through the UI, exact shown content, clear error on invalid input.
const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const field = (page: Page, label: string) => page.getByLabel(label.trim(), { exact: true });

async function number(page: Page, label: string, value: string) {
  const input = page.locator('.n-form-item', { hasText: label }).locator('input');
  await input.fill(value);
  await input.blur();
}

test.describe('Calculators - bmi-calculator', () => {
  const tool = texts('bmi-calculator');

  async function result(page: Page, bmi: string, category: string) {
    await expect(field(page, tool['label-bmi'])).toHaveValue(bmi);
    await expect(field(page, tool['label-category'])).toHaveValue(category);
  }

  test('computes every category in metric units and the US units', async ({ page }) => {
    await page.goto('/bmi-calculator');
    await number(page, 'Height (m)', '2');
    for (const [weight, bmi, category] of [
      ['72', '18.00', 'Underweight'],
      ['88', '22.00', 'Normal weight'],
      ['108', '27.00', 'Overweight'],
      ['128', '32.00', 'Class 1 Obesity'],
      ['148', '37.00', 'Class 2 Obesity'],
      ['170', '42.50', 'Severe Obesity (Class 3 Obesity)'],
    ]) {
      await number(page, 'Weight (kg)', weight);
      await result(page, bmi, category);
    }
    await page.locator('.c-select-input').click();
    await page.locator('.c-select-dropdown-option:visible').getByText(tool['label-us-lbs-in'], { exact: true }).click();
    await number(page, 'Weight (lbs)', '154');
    await number(page, 'Height (in)', '69');
    await result(page, '22.74', 'Normal weight');
  });

  test('reports a negative or zero measure', async ({ page }) => {
    await page.goto('/bmi-calculator');
    await number(page, 'Weight (kg)', '-70');
    await number(page, 'Height (m)', '1.75');
    const error = page.getByText(tool['message-weight-and-height-must-be-greater-than-zero']);
    await expect(error).toBeVisible();
    await expect(field(page, tool['label-bmi'])).toHaveCount(0);
    await number(page, 'Weight (kg)', '70');
    await result(page, '22.86', 'Normal weight');
    await expect(error).toHaveCount(0);
  });
});

test.describe('Calculators - dbm-mw-converter', () => {
  const tool = texts('dbm-mw-converter');

  test('converts both directions and reports a power that is not positive', async ({ page }) => {
    await page.goto('/dbm-mw-converter');
    const mw = field(page, tool['label-corresponding-mw-value']);
    const dbm = field(page, tool['label-corresponding-dbm-value']);
    await expect(mw).toHaveValue('1.259');
    await number(page, tool['label-dbm-value'], '30');
    await expect(mw).toHaveValue('1000.000');
    await number(page, tool['label-dbm-value'], '-30');
    await expect(mw).toHaveValue('0.001');
    await number(page, tool['label-mw-value'], '100');
    await expect(dbm).toHaveValue('20.000');
    await number(page, tool['label-mw-value'], '0');
    const message = en.tools['dbm-mw-converter'].service.texts['power-in-milliwatts-must-be-greater-than-0'];
    await expect(page.getByText(message)).toBeVisible();
    await expect(dbm).toHaveValue('');
  });
});

test.describe('Calculators - cidr-in-cidr', () => {
  const tool = texts('cidr-in-cidr');
  const base = (page: Page) => field(page, tool['label-an-ipv4-6-cidr-range-mask-wildcard-base-network']);
  const candidate = (page: Page) => field(page, tool['label-an-ipv4-6-cidr-range-mask-wildcard-to-test-for-inclusion']);

  for (const [name, range, inside, outside, start, end] of [
    ['CIDR', '192.168.1.0/24', '192.168.1.77', '192.168.2.1', '192.168.1.0', '192.168.1.255'],
    ['range', '10.0.0.0-10.0.0.255', '10.0.0.128/25', '10.0.1.0', '10.0.0.0', '10.0.0.255'],
    ['wildcard', '10.1.*.*', '10.1.200.3', '10.2.0.1', '10.1.0.0', '10.1.255.255'],
    ['mask', '172.16.0.0/255.255.0.0', '172.16.9.9', '172.17.0.1', '172.16.0.0', '172.16.255.255'],
    ['IPv6', '2001:db8::/32', '2001:db8::1', '2001:db9::1', '2001:db8::', '2001:db8:ffff:ffff:ffff:ffff:ffff:ffff'],
  ]) {
    test(`checks inclusion in a ${name}`, async ({ page }) => {
      await page.goto('/cidr-in-cidr');
      await base(page).fill(range);
      await candidate(page).fill(inside);
      await expect(page.getByText(tool['tag-included'], { exact: true })).toBeVisible();
      const cells = page.locator('tbody tr').first().locator('td');
      await expect(cells.nth(1)).toHaveText(start);
      await expect(cells.nth(2)).toHaveText(end);
      await candidate(page).fill(outside);
      await expect(page.getByText(tool['tag-not-included'], { exact: true })).toBeVisible();
    });
  }

  test('reports a range that cannot be parsed', async ({ page }) => {
    await page.goto('/cidr-in-cidr');
    await base(page).fill('not-a-range');
    await expect(
      page.getByText(tool['message-we-cannot-parse-this-cidr-ip-range-mask-wildcard-check-the-format']),
    ).toBeVisible();
  });
});

test.describe('Calculators - duration-calculator', () => {
  const tool = texts('duration-calculator');

  test('adds and subtracts lines into every format and lists the invalid one', async ({ page }) => {
    await page.goto('/duration-calculator');
    await field(page, tool['label-duration-s']).fill('1h 30m\n# comment\n-00:15:00\nfoo');
    const total = 4_500_000;
    for (const [label, value] of [
      ['label-prettified', '1h 15m'],
      ['label-prettified-full', '1 hour 15 minutes'],
      ['label-prettified-colon', '1:15:00'],
      ['label-prettified-days', '01:15:00'],
      ['label-prettified-hours', '01:15:00'],
      ['label-prettified-iso8601', 'P0Y0M0DT1H15M0S'],
      ['label-milliseconds', String(total)],
      ['label-seconds', '4500'],
      ['label-minutes', '75'],
      ['label-hours', '1.25'],
      ['label-days', String(total / 86_400_000)],
      ['label-weeks', String(total / 604_800_000)],
      ['label-years', String(total / 31_536_000_000)],
    ]) {
      await expect(field(page, tool[label])).toHaveValue(value);
    }
    await expect(page.getByTestId('area-content')).toHaveText('foo');
  });
});

test.describe('Calculators - date-duration-calculator', () => {
  const tool = texts('date-duration-calculator');
  test.use({ timezoneId: 'UTC' });

  test('adds and subtracts durations from a date and lists the invalid line', async ({ page }) => {
    await page.goto('/date-duration-calculator');
    const date = page.locator('.n-date-picker input');
    await date.fill('2024-01-01 00:00:00');
    await date.press('Enter');
    await date.blur();
    await field(page, tool['label-duration-s']).fill('1d 1h');
    await expect(field(page, tool['label-result-iso-date'])).toHaveValue('2024-01-02T01:00:00.000Z');
    await expect(field(page, tool['label-result-date'])).toHaveValue(/^Tue Jan 02 2024 01:00:00 GMT\+0000/);
    await expect(field(page, tool['label-duration-seconds'])).toHaveValue('90000');
    await expect(field(page, tool['label-duration'])).toHaveValue('1d 1h');
    await field(page, tool['label-duration-s']).fill('-2h\nfoo');
    await expect(field(page, tool['label-result-iso-date'])).toHaveValue('2023-12-31T22:00:00.000Z');
    await expect(page.getByTestId('area-content')).toHaveText('foo');
  });
});
