import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

async function chooseNSelect(page: Page, index: number, option: string) {
  await page.locator('.n-select').nth(index).click();
  await page.locator('.n-base-select-option:visible').getByText(option, { exact: true }).click();
}

async function setNumber(input: Locator, value: string) {
  await input.fill(value);
  await input.press('Enter');
  await input.blur();
}

test.describe('Data - running-pace-calculator', () => {
  const tool = texts('running-pace-calculator');
  const length = (page: Page) => page.getByPlaceholder(tool['placeholder-e-g-10km-or-100m']);
  const time = (page: Page) => page.getByPlaceholder(tool['placeholder-e-g-45-00-or-45min-or-1h30m']);
  const pace = (page: Page) => page.getByPlaceholder(tool['placeholder-e-g-4-30-km']);
  const speedSwitch = (page: Page) =>
    page.locator('.n-form-item').filter({ hasText: tool['label-output-speed-in-instead-of-pace'] }).locator('.n-switch');
  const resultCard = (page: Page) => page.locator('.c-card').filter({ hasText: tool['title-result'] });
  const calculate = async (page: Page) => {
    await page.getByRole('button', { name: tool['tag-calculate'], exact: true }).click();
  };

  async function expectResult(page: Page, label: string, value: string) {
    const card = resultCard(page);
    await expect(card).toHaveCount(1);
    await expect(card.locator('.c-input-text .label')).toHaveText(label);
    await expect(card.locator('.c-input-text input')).toHaveValue(value);
    await expect(page.locator('.c-alert')).toHaveCount(0);
  }

  async function expectError(page: Page, message: string) {
    await expect(page.locator('.c-alert')).toHaveText(message);
    await expect(resultCard(page)).toHaveCount(0);
  }

  test('applies every distance preset to the length field', async ({ page }) => {
    await page.goto('/running-pace-calculator');
    const presets: Array<[string, string]> = [
      ['100m', '100m'],
      ['200m', '200m'],
      ['400m', '400m'],
      ['800m', '800m'],
      ['1km', '1km'],
      ['5km', '5km'],
      ['10km', '10km'],
      [tool['half-marathon'], '21.0975km'],
      [tool['marathon'], '42.195km'],
      ['50km', '50km'],
    ];
    for (const [label, value] of presets) {
      await page.getByRole('button', { name: label, exact: true }).click();
      await expect(length(page)).toHaveValue(value);
    }
  });

  test('calculates pace, length, time and speed in both units and reports every invalid combination', async ({ page }) => {
    await page.goto('/running-pace-calculator');

    await length(page).fill('10km');
    await time(page).fill('45:00');
    await pace(page).fill('4:30/km');
    await calculate(page);
    await expectError(page, tool['only-two-of-time-length-and-pace-may-be-provided-at-any-time']);

    await length(page).fill('');
    await speedSwitch(page).click();
    await calculate(page);
    await expectError(page, tool['speed-is-only-valid-when-only-pace-is-given-or-calculated']);

    await pace(page).fill('4:30/km');
    await length(page).fill('10km');
    await time(page).fill('');
    await calculate(page);
    await expectError(page, tool['speed-is-only-valid-when-only-pace-is-given-or-calculated-0']);

    await length(page).fill('');
    await pace(page).fill('');
    await calculate(page);
    await expectError(page, tool['two-of-time-length-and-pace-must-be-provided-nspeed-is-only-valid-when-pace-is-given-or-calculated']);

    await speedSwitch(page).click();

    await length(page).fill('10km');
    await time(page).fill('45:00');
    await pace(page).fill('');
    await calculate(page);
    await expectResult(page, `${tool['pace']}:`, '4:30/km');

    await length(page).fill('');
    await pace(page).fill('4:30/km');
    await calculate(page);
    await expectResult(page, `${en.tools['token-generator'].length}:`, '10 km');

    await time(page).fill('');
    await length(page).fill('10km');
    await pace(page).fill('4:30/km');
    await calculate(page);
    await expectResult(page, `${en.tools['ttl-calculator'].texts['label-time']}:`, '45:00');

    await length(page).fill('');
    await pace(page).fill('5:00/km');
    await speedSwitch(page).click();
    await calculate(page);
    await expectResult(page, `${tool['speed-0']}:`, '12 km/h');

    await speedSwitch(page).click();
    await page.locator('.n-radio').filter({ hasText: tool['tag-mile'] }).click();
    await time(page).fill('45:00');
    await length(page).fill('10mi');
    await pace(page).fill('');
    await calculate(page);
    await expectResult(page, `${tool['pace']}:`, '4:30/mi');

    await length(page).fill('10mi');
    await time(page).fill('45:00');
    await speedSwitch(page).click();
    await calculate(page);
    await expectResult(page, `${tool['speed']}:`, '13.3 mph');

    await speedSwitch(page).click();
    await length(page).fill('');
    await time(page).fill('45:00');
    await pace(page).fill('4:30/mi');
    await calculate(page);
    await expectResult(page, `${en.tools['token-generator'].length}:`, '10 miles');

    await length(page).fill('10zz');
    await time(page).fill('45:00');
    await pace(page).fill('');
    await calculate(page);
    await expectError(page, 'Unrecognized length unit: zz');

    await page.locator('.n-radio').filter({ hasText: tool['tag-km'] }).click();
    await length(page).fill('10');
    await time(page).fill('45min');
    await pace(page).fill('');
    await calculate(page);
    await expectResult(page, `${tool['pace']}:`, '4:30/km');

    await length(page).fill('');
    await time(page).fill('45min');
    await pace(page).fill('4:30');
    await calculate(page);
    await expectResult(page, `${en.tools['token-generator'].length}:`, '10 km');
  });
});

test.describe('Data - running-planner', () => {
  const tool = texts('running-planner');

  const rows = (page: Page) => page.locator('.n-data-table-tbody tr');
  const rowCells = (page: Page) =>
    rows(page).evaluateAll(trs =>
      trs.map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent?.trim() ?? '')),
    );
  const statistic = (page: Page, label: string) =>
    page.locator('.n-statistic').filter({ hasText: label }).locator('.n-statistic-value__content');

  test('shows exact default marathon checkpoints and updates variants for a 10K at 4:30 per kilometer', async ({ page }) => {
    await page.goto('/running-planner');
    await expect(statistic(page, tool['label-race'])).toHaveText(tool['label-marathon']);
    await expect(statistic(page, tool['label-estimated-finish-time'])).toHaveText('03:30:59');
    await expect(page.locator('.n-data-table-thead th')).toHaveText([
      'Distance (km)',
      '-1:00 (4:00/km)',
      '-0:30 (4:30/km)',
      '5:00/km',
      '+0:30 (5:30/km)',
      '+1:00 (6:00/km)',
    ]);
    await expect.poll(() => rowCells(page)).toEqual([
      ['5.0 km', '00:20:00', '00:22:30', '00:25:00', '00:27:30', '00:30:00'],
      ['10.0 km', '00:40:00', '00:45:00', '00:50:00', '00:55:00', '01:00:00'],
      ['15.0 km', '01:00:00', '01:07:30', '01:15:00', '01:22:30', '01:30:00'],
      ['20.0 km', '01:20:00', '01:30:00', '01:40:00', '01:50:00', '02:00:00'],
      ['25.0 km', '01:40:00', '01:52:30', '02:05:00', '02:17:30', '02:30:00'],
      ['30.0 km', '02:00:00', '02:15:00', '02:30:00', '02:45:00', '03:00:00'],
      ['35.0 km', '02:20:00', '02:37:30', '02:55:00', '03:12:30', '03:30:00'],
      ['40.0 km', '02:40:00', '03:00:00', '03:20:00', '03:40:00', '04:00:00'],
      ['42.20 km', '02:48:47', '03:09:53', '03:30:59', '03:52:04', '04:13:10'],
    ]);

    const paceInputs = page.locator('.n-input-number input');
    await setNumber(paceInputs.nth(1), '4');
    await setNumber(paceInputs.nth(2), '30');
    await chooseNSelect(page, 2, tool['label-every-2-km']);
    await chooseNSelect(page, 1, tool['label-10k']);

    await expect(statistic(page, tool['label-race'])).toHaveText(tool['label-10k']);
    await expect(statistic(page, tool['label-estimated-finish-time'])).toHaveText('00:45:00');
    await expect(page.locator('.n-data-table-thead th')).toHaveText([
      'Distance (km)',
      '-1:00 (3:30/km)',
      '-0:30 (4:00/km)',
      '4:30/km',
      '+0:30 (5:00/km)',
      '+1:00 (5:30/km)',
    ]);
    await expect.poll(() => rowCells(page)).toEqual([
      ['2.0 km', '00:07:00', '00:08:00', '00:09:00', '00:10:00', '00:11:00'],
      ['4.0 km', '00:14:00', '00:16:00', '00:18:00', '00:20:00', '00:22:00'],
      ['6.0 km', '00:21:00', '00:24:00', '00:27:00', '00:30:00', '00:33:00'],
      ['8.0 km', '00:28:00', '00:32:00', '00:36:00', '00:40:00', '00:44:00'],
      ['10.00 km', '00:35:00', '00:40:00', '00:45:00', '00:50:00', '00:55:00'],
    ]);

    await chooseNSelect(page, 0, tool['label-miles']);
    await expect(statistic(page, tool['label-race'])).toHaveText(tool['label-10-mile']);
    await setNumber(paceInputs.nth(1), '5');
    await setNumber(paceInputs.nth(2), '0');
    await chooseNSelect(page, 2, tool['label-every-2-miles']);
    await page.getByRole('button', { name: tool['label-10-mile'], exact: true }).click();

    await expect(statistic(page, tool['label-race'])).toHaveText(tool['label-10-mile']);
    await expect(statistic(page, tool['label-estimated-finish-time'])).toHaveText('00:50:00');
    await expect(page.locator('.n-data-table-thead th')).toHaveText([
      'Distance (mi)',
      '-1:00 (4:00/mi)',
      '-0:30 (4:30/mi)',
      '5:00/mi',
      '+0:30 (5:30/mi)',
      '+1:00 (6:00/mi)',
    ]);
    await expect.poll(() => rowCells(page)).toEqual([
      ['2.0 mi', '00:08:00', '00:09:00', '00:10:00', '00:11:00', '00:12:00'],
      ['4.0 mi', '00:16:00', '00:18:00', '00:20:00', '00:22:00', '00:24:00'],
      ['6.0 mi', '00:24:00', '00:27:00', '00:30:00', '00:33:00', '00:36:00'],
      ['8.0 mi', '00:32:00', '00:36:00', '00:40:00', '00:44:00', '00:48:00'],
      ['10.00 mi', '00:40:00', '00:45:00', '00:50:00', '00:55:00', '01:00:00'],
    ]);
  });

  test('covers every checkpoint interval, every race preset, and a custom distance', async ({ page }) => {
    await page.goto('/running-planner');
    const firstRow = async () => (await rowCells(page))[0]?.[0];
    const kmIntervals: Array<[string, string]> = [
      [tool['label-every-1-km'], '1.0 km'],
      [tool['label-every-2-km'], '2.0 km'],
      [tool['label-every-5-km'], '5.0 km'],
      [tool['label-every-10-km'], '10.0 km'],
    ];
    for (const [label, first] of kmIntervals) {
      await chooseNSelect(page, 2, label);
      await expect.poll(firstRow).toBe(first);
    }

    const raceLabels = [
      tool['label-5k'],
      tool['label-10k'],
      tool['label-15k'],
      tool['label-10-mile'],
      tool['label-20k'],
      tool['label-half-marathon'],
      tool['label-25k'],
      tool['label-30k'],
      tool['label-marathon'],
      tool['label-50k-ultra'],
    ];
    for (const label of raceLabels) {
      await page.getByRole('button', { name: label, exact: true }).click();
      await expect(statistic(page, tool['label-race'])).toHaveText(label);
    }

    const distanceInput = page.locator('.n-input-number input').first();
    await setNumber(distanceInput, '7');
    await expect(statistic(page, tool['label-race'])).toHaveText(tool['custom-distance']);
    await expect(statistic(page, tool['label-estimated-finish-time'])).toHaveText('00:35:00');

    await chooseNSelect(page, 0, tool['label-miles']);
    const mileIntervals: Array<[string, string]> = [
      [tool['label-every-1-mile'], '1.0 mi'],
      [tool['label-every-2-miles'], '2.0 mi'],
      [tool['label-every-5-miles'], '5.0 mi'],
    ];
    for (const [label, first] of mileIntervals) {
      await chooseNSelect(page, 2, label);
      await expect.poll(firstRow).toBe(first);
    }
  });
});

test.describe('Data - phone-parser-and-formatter', () => {
  const tool = texts('phone-parser-and-formatter');
  const parser = en.tools['phone-parser-and-formatter'];

  const phone = (page: Page) => page.getByPlaceholder(tool['placeholder-enter-a-phone-number']);
  const message = (page: Page) =>
    page.getByPlaceholder(tool['placeholder-enter-a-message-to-send']);
  const rows = (page: Page) => page.locator('table tbody tr');
  const rowCells = (page: Page) =>
    rows(page).evaluateAll(trs =>
      trs.map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent?.trim() ?? '')),
    );
  const cardInput = (page: Page, title: string) =>
    page.locator('.c-card').filter({ hasText: title }).locator('input').first();

  const usDetails = [
    ['Country', 'US'],
    ['Country', 'United States'],
    ['Country calling code', '1'],
    ['Is valid?', 'Yes'],
    ['Is possible?', 'Yes'],
    ['Type', parser.models.text['fixed-line-or-mobile']],
    ['International format', '+1 213 373 4253'],
    ['National format', '(213) 373-4253'],
    ['E.164 format', '+12133734253'],
    ['RFC3966 format', 'tel:+12133734253'],
  ];

  test('parses a US number from international and national input, shows exact details and links, and reports invalid characters', async ({ page }) => {
    await page.goto('/phone-parser-and-formatter');
    await expect(page.locator('.c-select-input').first()).toContainText('United Kingdom (+44)');

    await phone(page).fill('+12133734253');
    await expect.poll(() => rowCells(page)).toEqual(usDetails);

    await message(page).fill('Hello & welcome!');
    await expect(cardInput(page, tool['title-whatsapp-send-link'])).toHaveValue(
      'https://wa.me/12133734253?text=Hello%20%26%20welcome!',
    );
    await expect(cardInput(page, tool['title-sms-send-link'])).toHaveValue(
      'sms:+12133734253&body=Hello%20%26%20welcome!',
    );
    const whatsAppCard = page.locator('.c-card').filter({ hasText: tool['title-whatsapp-send-link'] });
    await expect(whatsAppCard.getByRole('link', { name: tool['tag-send-via-whatsapp'] })).toHaveAttribute(
      'href',
      'https://wa.me/12133734253?text=Hello%20%26%20welcome!',
    );
    const smsCard = page.locator('.c-card').filter({ hasText: tool['title-sms-send-link'] });
    await expect(smsCard.getByRole('link', { name: tool['tag-send-via-sms'] })).toHaveAttribute(
      'href',
      'sms:+12133734253&body=Hello%20%26%20welcome!',
    );

    await page.locator('.c-select-input').first().click();
    await page.locator('.c-select .search-input:visible').fill('United States');
    await page.locator('.c-select-dropdown-option:visible').getByText('United States (+1)', { exact: true }).click();
    await expect(page.locator('.c-select-input').first()).toContainText('United States (+1)');
    await phone(page).fill('(213) 373-4253');
    await expect.poll(() => rowCells(page)).toEqual(usDetails);

    await phone(page).fill('not a phone');
    await expect(page.getByText(tool['message-invalid-phone-number'], { exact: true })).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
    await expect(page.locator('.c-card').filter({ hasText: tool['title-whatsapp-send-link'] })).toHaveCount(0);
    await expect(page.locator('.c-card').filter({ hasText: tool['title-sms-send-link'] })).toHaveCount(0);
  });
});