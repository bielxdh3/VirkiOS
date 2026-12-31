import { type Locator, type Page, expect, test } from '@playwright/test';

const fixedNow = new Date('2026-12-31T12:00:00Z');
const browserZone = 'Browser TZ - Europe/Paris (+01:00/+02:00)';

const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: title }) }).last();

const offset = (page: Page) =>
  page.locator('.n-form-item').filter({ has: page.getByText('Current Timezone Offset:', { exact: true }) }).locator('input');

const rangeInputs = (page: Page) => page.locator('.n-date-picker input');
const rowOutputs = (row: Locator) => row.locator('input[readonly]');

async function chooseCustomSelect(select: Locator, query: string, label: string) {
  await select.locator('.c-select-input').click();
  const search = select.locator('.search-input');
  await expect(search).toBeVisible();
  await search.fill(query);
  const option = select.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(select.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await expect(select.locator('.c-select-input')).toHaveText(label);
}

async function chooseNSelect(page: Page, select: Locator, query: string, label: string) {
  await select.locator('.n-base-selection').click();
  const field = select.locator('input.n-base-selection-input');
  await expect(field).toBeVisible();
  await field.fill(query);
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const option = menu.locator('.n-base-select-option:visible').filter({ hasText: label });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(menu).toHaveCount(0);
  await expect(select.locator('.n-base-selection')).toHaveText(label);
}

async function setRange(page: Page, start: string, end: string) {
  const inputs = rangeInputs(page);
  await inputs.nth(0).fill(start);
  await inputs.nth(1).fill(end);
  await inputs.nth(1).press('Enter');
  await inputs.nth(1).blur();
  await expect(inputs.nth(0)).toHaveValue(start);
  await expect(inputs.nth(1)).toHaveValue(end);
}

test.describe('Tool - Timezone converter', () => {
  test('shows the initial browser conversion, country and timezone mappings, and POSIX search', async ({ page }) => {
    await page.clock.setFixedTime(fixedNow);
    await page.goto('/timezone-converter');

    const selects = page.locator('.c-select');
    await expect(selects).toHaveCount(3);
    await expect(selects.nth(0).locator('.c-select-input')).toHaveText(browserZone);

    const dates = rangeInputs(page);
    await expect(dates).toHaveCount(2);
    await expect(dates.nth(0)).toHaveValue('2026-12-31 13:00:00');
    await expect(dates.nth(1)).toHaveValue('2026-12-31 13:00:00');
    await expect(offset(page)).toHaveValue('01:00');

    const otherCard = card(page, 'Date-Time in other timezones');
    const rows = otherCard.locator('.n-dynamic-input-item');
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0).locator('.n-base-selection')).toHaveText('Etc/GMT (+00:00)');
    await expect(rowOutputs(rows.nth(0)).nth(0)).toHaveValue('31/12/2026, 12:00:00');
    await expect(rowOutputs(rows.nth(0)).nth(1)).toHaveValue('31/12/2026, 12:00:00');

    const countryCard = card(page, 'Country to Timezones');
    await expect(countryCard.locator('.c-select-input')).toHaveText('France (FR)');
    await expect(countryCard.locator('li')).toHaveText(['Europe/Paris (FR, MC): UTC= +01:00, DST= +02:00']);

    const timezoneCard = card(page, 'Timezones to Countries');
    await expect(timezoneCard.locator('.c-select-input')).toHaveText(browserZone);
    await expect(timezoneCard.locator('li')).toHaveText([
      'France (FR): Europe/Paris',
      'Monaco (MC): Europe/Paris',
    ]);

    const posixCard = card(page, 'Timezones POSIX Strings');
    await expect(posixCard.locator('.n-alert')).toHaveText('No results');
    await expect(posixCard.locator('.n-table')).toHaveCount(0);

    const search = posixCard.getByPlaceholder('Enter a timezone or POSIX string to search', { exact: true });
    await search.fill('Tokyo');
    await expect(posixCard.locator('.n-alert')).toHaveCount(0);
    const posixRow = posixCard.locator('tbody tr');
    await expect(posixRow).toHaveCount(1);
    await expect(posixRow.locator('input').nth(0)).toHaveValue('Asia/Tokyo');
    await expect(posixRow.locator('input').nth(1)).toHaveValue('JST-9');

    await search.fill('JST-9');
    await expect(posixRow).toHaveCount(1);
    await expect(posixRow.locator('input').nth(0)).toHaveValue('Asia/Tokyo');
    await expect(posixRow.locator('input').nth(1)).toHaveValue('JST-9');

    await search.fill('zzzz-no-zone');
    await expect(posixCard.locator('.n-alert')).toHaveText('No results');
    await expect(posixCard.locator('.n-table')).toHaveCount(0);

    await chooseCustomSelect(selects.nth(1), 'Japan', 'Japan (JP)');
    await expect(countryCard.locator('li')).toHaveText([
      'Asia/Tokyo (JP, AU): UTC= +09:00, DST= +09:00',
    ]);

    await chooseCustomSelect(selects.nth(1), 'India', 'India (IN)');
    await expect(countryCard.locator('li')).toHaveText([
      'Asia/Kolkata (IN): UTC= +05:30, DST= +05:30',
    ]);

    await chooseCustomSelect(selects.nth(2), 'Kolkata', 'Asia/Kolkata (+05:30)');
    await expect(timezoneCard.locator('li')).toHaveText(['India (IN): Asia/Kolkata']);
  });

  test('converts an interval using the selected timezone and its date-specific DST offset', async ({ page }) => {
    await page.clock.setFixedTime(fixedNow);
    await page.goto('/timezone-converter');

    const currentTimezone = page.locator('.c-select').nth(0);
    await chooseCustomSelect(currentTimezone, 'St_Johns', 'America/St_Johns (-03:30/-02:30)');
    await setRange(page, '2025-01-15 12:00:00', '2025-01-15 14:30:00');

    const row = page.locator('.n-dynamic-input-item').first();
    await expect(offset(page)).toHaveValue('-03:30');
    await expect(rowOutputs(row).nth(0)).toHaveValue('15/01/2025, 15:30:00');
    await expect(rowOutputs(row).nth(1)).toHaveValue('15/01/2025, 18:00:00');

    await chooseCustomSelect(currentTimezone, 'New_York', 'America/New_York (-05:00/-04:00)');
    await setRange(page, '2025-03-15 12:00:00', '2025-03-15 13:30:00');
    await expect(offset(page)).toHaveValue('-04:00');
    await expect(rowOutputs(row).nth(0)).toHaveValue('15/03/2025, 16:00:00');
    await expect(rowOutputs(row).nth(1)).toHaveValue('15/03/2025, 17:30:00');

    await chooseNSelect(page, row.locator('.n-select'), 'Asia/Tokyo', 'Asia/Tokyo (+09:00)');
    await expect(rowOutputs(row).nth(0)).toHaveValue('16/03/2025, 01:00:00');
    await expect(rowOutputs(row).nth(1)).toHaveValue('16/03/2025, 02:30:00');
  });

  test('adds, reorders and removes other timezones, restores invalid dates, and formats 12-hour output', async ({ page }) => {
    await page.clock.setFixedTime(fixedNow);
    await page.goto('/timezone-converter');

    const rows = page.locator('.n-dynamic-input-item');
    await expect(rows).toHaveCount(1);

    await rows.nth(0).locator('.n-dynamic-input-item__action button').nth(1).click();
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(1).locator('.n-base-selection')).toHaveText(browserZone);
    await expect(rowOutputs(rows.nth(1)).nth(0)).toHaveValue('31/12/2026, 13:00:00');
    await expect(rowOutputs(rows.nth(1)).nth(1)).toHaveValue('31/12/2026, 13:00:00');

    await chooseNSelect(page, rows.nth(0).locator('.n-select'), 'Asia/Tokyo', 'Asia/Tokyo (+09:00)');
    await expect(rowOutputs(rows.nth(0)).nth(0)).toHaveValue('31/12/2026, 21:00:00');
    await expect(rowOutputs(rows.nth(0)).nth(1)).toHaveValue('31/12/2026, 21:00:00');

    await rows.nth(1).locator('.n-dynamic-input-item__action button').nth(2).click();
    await expect(rows.nth(0).locator('.n-base-selection')).toHaveText(browserZone);
    await expect(rows.nth(1).locator('.n-base-selection')).toHaveText('Asia/Tokyo (+09:00)');
    await expect(rowOutputs(rows.nth(0)).nth(0)).toHaveValue('31/12/2026, 13:00:00');
    await expect(rowOutputs(rows.nth(1)).nth(0)).toHaveValue('31/12/2026, 21:00:00');

    await rows.nth(0).locator('.n-dynamic-input-item__action button').nth(3).click();
    await expect(rows.nth(0).locator('.n-base-selection')).toHaveText('Asia/Tokyo (+09:00)');
    await expect(rows.nth(1).locator('.n-base-selection')).toHaveText(browserZone);

    await rows.nth(1).locator('.n-dynamic-input-item__action button').nth(0).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0).locator('.n-base-selection')).toHaveText('Asia/Tokyo (+09:00)');

    await rows.nth(0).locator('.n-dynamic-input-item__action button').nth(0).click();
    await expect(rows).toHaveCount(0);
    const create = page.locator('.n-dynamic-input').getByRole('button');
    await expect(create).toHaveCount(1);
    await create.click();
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0).locator('.n-base-selection')).toHaveText(browserZone);

    const dates = rangeInputs(page);
    await expect(dates.nth(0)).toHaveValue('2026-12-31 13:00:00');
    await dates.nth(0).fill('not a date');
    await dates.nth(0).blur();
    await expect(dates.nth(0)).toHaveValue('2026-12-31 13:00:00');
    await expect(dates.nth(1)).toHaveValue('2026-12-31 13:00:00');
    await expect(rowOutputs(rows.nth(0)).nth(0)).toHaveValue('31/12/2026, 13:00:00');

    const formatSwitch = page.locator('.n-form-item').filter({ hasText: 'Use 24 hour time format' }).locator('.n-switch');
    await formatSwitch.click();
    await expect(rowOutputs(rows.nth(0)).nth(0)).toHaveValue(/^31\/12\/2026, 0?1:00:00\s?pm$/i);
    await expect(dates.nth(0)).toHaveValue(/^2026-12-31 01:00:00\s?pm$/i);

    await formatSwitch.click();
    await expect(rowOutputs(rows.nth(0)).nth(0)).toHaveValue('31/12/2026, 13:00:00');
  });
});