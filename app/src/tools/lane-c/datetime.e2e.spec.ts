import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

const result = (page: Page, label: string) => page.getByLabel(label.trim(), { exact: true });

const statistic = (page: Page, label: string) =>
  page.locator('.n-statistic').filter({ hasText: label }).locator('.n-statistic-value__content');

const cSelect = (page: Page, label: string, index = 0) =>
  page.locator('label').filter({ hasText: label }).locator('xpath=..').locator('.c-select-input').nth(index);

async function pickCSelect(page: Page, label: string, search: string, option: RegExp, index = 0) {
  const trigger = cSelect(page, label, index);
  await trigger.click();
  await trigger.locator('input.search-input').fill(search);
  await page.locator('.c-select-dropdown-option:visible').filter({ hasText: option }).first().click();
}

async function fillDateTimeRange(page: Page, start: string, end: string) {
  const inputs = page.locator('.n-date-picker input');
  await inputs.nth(0).fill(start);
  await inputs.nth(1).fill(end);
  await inputs.nth(1).press('Enter');
  await inputs.nth(1).blur();
  await expect(inputs.nth(0)).toHaveValue(start);
  await expect(inputs.nth(1)).toHaveValue(end);
}

async function setNumberInput(locator: Locator, value: string) {
  await locator.fill(value);
  await locator.press('Enter');
  await locator.blur();
  await expect(locator).toHaveValue(value);
}

test.describe('Datetime - days-calculator', () => {
  test.use({ timezoneId: 'Europe/Paris' });
  const tool = texts('days-calculator');
  const holidaysMessage = '2024-08-15 00:00:00: Assomption (public)';

  test('computes exact interval, weekdays, holidays, business hours and end-date options', async ({ page }) => {
    await page.goto('/days-calculator');

    const checkboxes: Array<[string, boolean]> = [
      [tool['tag-include-holidays'], true],
      [tool['tag-include-end-date'], false],
      [tool['label-monday'], true],
      [tool['label-tuesday'], true],
      [tool['label-wednesday'], true],
      [tool['label-thursday'], true],
      [tool['label-friday'], true],
      [tool['label-saturday'], false],
      [tool['label-sunday'], false],
    ];
    for (const [label, checked] of checkboxes) {
      const checkbox = page.getByRole('checkbox', { name: label, exact: true });
      await expect(checkbox).toBeChecked({ checked });
    }

    const includeEndDate = page.getByRole('checkbox', { name: tool['tag-include-end-date'], exact: true });
    await includeEndDate.click();
    await expect(includeEndDate).toBeChecked();

    await fillDateTimeRange(page, '2024-06-03 09:00:00', '2024-06-07 18:00:00');

    await expect(result(page, tool['label-start-date-iso'])).toHaveValue('2024-06-03T07:00:00.000Z');
    await expect(result(page, tool['label-end-date-iso'])).toHaveValue('2024-06-07T16:00:00.000Z');
    await expect(result(page, tool['label-start-date'])).toHaveValue(/^Mon Jun 03 2024 09:00:00 GMT\+0200/);
    await expect(result(page, tool['label-end-date'])).toHaveValue(/^Fri Jun 07 2024 18:00:00 GMT\+0200/);
    await expect(result(page, tool['label-total-difference-seconds'])).toHaveValue('378000');
    await expect(result(page, tool['label-total-difference-minutes'])).toHaveValue('6300');
    await expect(result(page, tool['label-total-difference-hours'])).toHaveValue('105');
    await expect(result(page, tool['label-total-difference-days'])).toHaveValue('4.375');
    await expect(result(page, tool['label-total-difference-weeks'])).toHaveValue('0.625');
    await expect(result(page, tool['label-total-difference'])).toHaveValue('4d 9h');
    await expect(result(page, tool['label-difference-seconds'])).toHaveValue('378000');
    await expect(result(page, tool['label-difference'])).toHaveValue('4d 9h');
    await expect(result(page, tool['label-business-seconds'])).toHaveValue('162000');
    await expect(result(page, tool['label-business-time'])).toHaveValue('1d 21h');
    await expect(result(page, tool['label-business-hours'])).toHaveValue('45');
    await expect(result(page, tool['label-business-days'])).toHaveValue('5');
    await expect(result(page, tool['label-mondays'])).toHaveValue('2024-06-03');
    await expect(result(page, tool['label-tuesdays'])).toHaveValue('2024-06-04');
    await expect(result(page, tool['label-wednesdays'])).toHaveValue('2024-06-05');
    await expect(result(page, tool['label-thursdays'])).toHaveValue('2024-06-06');
    await expect(result(page, tool['label-fridays'])).toHaveValue('2024-06-07');
    await expect(result(page, tool['label-saturdays'])).toHaveValue('');
    await expect(result(page, tool['label-sundays'])).toHaveValue('');
    await expect(result(page, tool['label-weekend-days'])).toHaveValue('0');
    await expect(result(page, tool['label-full-weekends'])).toHaveValue('0');
    await expect(page.getByText(holidaysMessage, { exact: true })).toHaveCount(0);

    await includeEndDate.click();
    await expect(includeEndDate).not.toBeChecked();
    await expect(result(page, tool['label-end-date-iso'])).toHaveValue('2024-06-06T21:59:59.999Z');
    await expect(result(page, tool['label-start-date-iso'])).toHaveValue('2024-06-03T07:00:00.000Z');
    await includeEndDate.click();
    await expect(includeEndDate).toBeChecked();
    await expect(result(page, tool['label-end-date-iso'])).toHaveValue('2024-06-07T16:00:00.000Z');

    const friday = page.getByRole('checkbox', { name: tool['label-friday'], exact: true });
    await friday.click();
    await expect(friday).not.toBeChecked();
    await expect(result(page, tool['label-business-seconds'])).toHaveValue('129600');
    await expect(result(page, tool['label-business-time'])).toHaveValue('1d 12h');
    await expect(result(page, tool['label-business-hours'])).toHaveValue('36');
    await expect(result(page, tool['label-business-days'])).toHaveValue('4');
    await expect(result(page, tool['label-difference-seconds'])).toHaveValue('313200');
    await expect(result(page, tool['label-difference'])).toHaveValue('3d 15h');
    await friday.click();
    await expect(friday).toBeChecked();
    await expect(result(page, tool['label-business-hours'])).toHaveValue('45');

    await fillDateTimeRange(page, '2024-08-15 09:00:00', '2024-08-16 18:00:00');
    await expect(page.getByText(holidaysMessage, { exact: true })).toBeVisible();
    await expect(result(page, tool['label-start-date-iso'])).toHaveValue('2024-08-15T07:00:00.000Z');
    await expect(result(page, tool['label-end-date-iso'])).toHaveValue('2024-08-16T16:00:00.000Z');
    await expect(result(page, tool['label-total-difference-seconds'])).toHaveValue('118800');
    await expect(result(page, tool['label-total-difference-hours'])).toHaveValue('33');
    await expect(result(page, tool['label-total-difference'])).toHaveValue('1d 9h');
    await expect(result(page, tool['label-difference-seconds'])).toHaveValue('64800');
    await expect(result(page, tool['label-difference'])).toHaveValue('18h');
    await expect(result(page, tool['label-business-seconds'])).toHaveValue('32400');
    await expect(result(page, tool['label-business-time'])).toHaveValue('9h');
    await expect(result(page, tool['label-business-hours'])).toHaveValue('9');
    await expect(result(page, tool['label-business-days'])).toHaveValue('1');

    const includeHolidays = page.getByRole('checkbox', { name: tool['tag-include-holidays'], exact: true });
    await includeHolidays.click();
    await expect(includeHolidays).not.toBeChecked();
    await expect(result(page, tool['label-difference-seconds'])).toHaveValue('118800');
    await expect(result(page, tool['label-difference'])).toHaveValue('1d 9h');
    await expect(result(page, tool['label-business-seconds'])).toHaveValue('64800');
    await expect(result(page, tool['label-business-time'])).toHaveValue('18h');
    await expect(result(page, tool['label-business-hours'])).toHaveValue('18');
    await expect(result(page, tool['label-business-days'])).toHaveValue('2');
    await includeHolidays.click();
    await expect(includeHolidays).toBeChecked();
    await expect(result(page, tool['label-business-hours'])).toHaveValue('9');

    await setNumberInput(formItem(page, tool['label-business-start-hour']).locator('.n-input-number input'), '10');
    await setNumberInput(formItem(page, tool['label-business-end-hour']).locator('.n-input-number input'), '17');
    await expect(result(page, tool['label-business-seconds'])).toHaveValue('25200');
    await expect(result(page, tool['label-business-time'])).toHaveValue('7h');
    await expect(result(page, tool['label-business-hours'])).toHaveValue('7');
    await expect(result(page, tool['label-business-days'])).toHaveValue('1');

    await pickCSelect(page, tool['label-timezone'], 'Europe/Berlin', /^Europe\/Berlin \(/);
    await expect(cSelect(page, tool['label-timezone'])).toContainText('Europe/Berlin (+01:00/+02:00)');
    await expect(result(page, tool['label-business-hours'])).toHaveValue('7');

    await pickCSelect(page, tool['label-country'], '日本', /^日本$/);
    await expect(cSelect(page, tool['label-country'])).toContainText('日本');
    await expect(page.getByText(holidaysMessage, { exact: true })).toHaveCount(0);
    await expect(result(page, tool['label-difference-seconds'])).toHaveValue('118800');
    await expect(result(page, tool['label-difference'])).toHaveValue('1d 9h');
    await expect(result(page, tool['label-business-seconds'])).toHaveValue('50400');
    await expect(result(page, tool['label-business-time'])).toHaveValue('14h');
    await expect(result(page, tool['label-business-hours'])).toHaveValue('14');
    await expect(result(page, tool['label-business-days'])).toHaveValue('2');
  });

  test('shows a clear error for an invalid timezone', async ({ page }) => {
    await page.goto('/days-calculator?tz=Invalid/Zone&includeend=true');
    await expect(page.locator('.c-alert')).toHaveText('Error: Invalid date');
    await expect(result(page, tool['label-start-date-iso'])).toHaveCount(0);
  });
});

test.describe('Datetime - eta-calculator', () => {
  test.use({ timezoneId: 'UTC', locale: 'en-US' });
  const tool = texts('eta-calculator');

  test('computes exact duration and end time for every unit and clamps values below one', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-01-01T00:00:00Z'));
    await page.goto('/eta-calculator');

    const numbers = page.locator('.n-input-number input');
    await expect(numbers).toHaveCount(3);
    await expect(page.locator('.n-date-picker input')).toHaveValue('2026-01-01 00:00:00');

    await setNumberInput(numbers.nth(0), '500');
    await setNumberInput(numbers.nth(1), '5');
    await setNumberInput(numbers.nth(2), '3');
    await expect(statistic(page, tool['label-total-duration'])).toHaveText('5 hours');
    await expect(statistic(page, tool['label-it-will-end'])).toHaveText('today at 05:00');

    const unitSelect = page.locator('.c-select-input');
    await setNumberInput(numbers.nth(0), '10');
    await setNumberInput(numbers.nth(1), '2');
    await setNumberInput(numbers.nth(2), '500');

    const unitCases: Array<[string, string]> = [
      ['milliseconds', '2 seconds 500 ms'],
      ['seconds', '41 minutes 40 seconds'],
      ['minutes', '41 hours 40 minutes'],
      ['hours', '2500 hours'],
      ['days', '60000 hours'],
    ];
    for (const [unit, duration] of unitCases) {
      await unitSelect.click();
      await page.locator('.c-select-dropdown-option:visible').getByText(unit, { exact: true }).click();
      await expect(unitSelect).toContainText(unit);
      await expect(statistic(page, tool['label-total-duration'])).toHaveText(duration);
    }

    await unitSelect.click();
    await page.locator('.c-select-dropdown-option:visible').getByText('minutes', { exact: true }).click();
    await setNumberInput(numbers.nth(0), '500');
    await setNumberInput(numbers.nth(1), '5');
    await setNumberInput(numbers.nth(2), '3');
    const startedAt = page.locator('.n-date-picker input');
    await startedAt.fill('2026-01-01 06:00:00');
    await startedAt.press('Enter');
    await startedAt.blur();
    await expect(startedAt).toHaveValue('2026-01-01 06:00:00');
    await expect(statistic(page, tool['label-total-duration'])).toHaveText('5 hours');
    await expect(statistic(page, tool['label-it-will-end'])).toHaveText('today at 11:00');

    await numbers.nth(0).fill('0');
    await numbers.nth(0).press('Enter');
    await numbers.nth(0).blur();
    await expect(numbers.nth(0)).toHaveValue('1');
    await expect(statistic(page, tool['label-total-duration'])).toHaveText('36 seconds');
    await expect(statistic(page, tool['label-it-will-end'])).toHaveText('today at 06:00');
  });
});

test.describe('Datetime - ical-generator', () => {
  test.use({ timezoneId: 'UTC', locale: 'en-US' });
  const tool = texts('ical-generator');

  test('exports exact ICS content for all events, custom filename and delete limits', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-01-01T00:00:00Z'));
    await page.goto('/ical-generator');

    const cards = page.locator('.tool-content .c-card');
    await expect(cards).toHaveCount(1);

    const titleInput = (index: number) => formItem(page, tool['label-title']).nth(index).locator('input');
    const rangeInputs = (index: number) => formItem(page, tool['label-dates-and-hours']).nth(index).locator('input');

    await titleInput(0).fill('Team sync');
    await rangeInputs(0).nth(0).fill('2026-03-01 09:00:00');
    await rangeInputs(0).nth(1).fill('2026-03-01 10:30:00');
    await rangeInputs(0).nth(1).press('Enter');
    await rangeInputs(0).nth(1).blur();
    await expect(rangeInputs(0).nth(0)).toHaveValue('2026-03-01 09:00:00');
    await expect(rangeInputs(0).nth(1)).toHaveValue('2026-03-01 10:30:00');
    await page.getByPlaceholder(tool['placeholder-put-a-description-here']).fill('Quarterly planning\nLine 2');
    await page.getByPlaceholder(tool['placeholder-put-an-url-here']).fill('https://example.com/events/42');

    await page.getByRole('button', { name: tool['tag-add-event'], exact: true }).click();
    await expect(cards).toHaveCount(2);
    await titleInput(1).fill('Second event');
    await rangeInputs(1).nth(0).fill('2026-03-02 14:00:00');
    await rangeInputs(1).nth(1).fill('2026-03-02 15:00:00');
    await rangeInputs(1).nth(1).press('Enter');
    await rangeInputs(1).nth(1).blur();
    await expect(rangeInputs(1).nth(0)).toHaveValue('2026-03-02 14:00:00');
    await expect(rangeInputs(1).nth(1)).toHaveValue('2026-03-02 15:00:00');

    const downloadIcs = async () => {
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: tool['tag-download-ics'], exact: true }).click(),
      ]);
      const raw = readFileSync(await download.path(), 'utf8').replace(/\r\n/g, '\n');
      return { filename: download.suggestedFilename(), raw, lines: raw.split('\n').filter(Boolean) };
    };

    const defaultFile = await downloadIcs();
    expect(defaultFile.filename).toBe('team-sync.ics');
    expect(defaultFile.lines[0]).toBe('BEGIN:VCALENDAR');
    expect(defaultFile.lines).toContain('VERSION:2.0');
    expect(defaultFile.lines).toContain('METHOD:REQUEST');
    expect(defaultFile.lines.filter(line => line === 'BEGIN:VEVENT')).toHaveLength(2);
    expect(defaultFile.lines.filter(line => line === 'END:VEVENT')).toHaveLength(2);
    expect(defaultFile.lines).toContain('DTSTART:20260301T090000Z');
    expect(defaultFile.lines).toContain('DTEND:20260301T103000Z');
    expect(defaultFile.lines).toContain('SUMMARY:Team sync');
    expect(defaultFile.lines).toContain('DESCRIPTION:Quarterly planning\\nLine 2');
    expect(defaultFile.lines).toContain('URL;VALUE=URI:https://example.com/events/42');
    expect(defaultFile.lines).toContain('DTSTART:20260302T140000Z');
    expect(defaultFile.lines).toContain('DTEND:20260302T150000Z');
    expect(defaultFile.lines).toContain('SUMMARY:Second event');
    expect(defaultFile.lines[defaultFile.lines.length - 1]).toBe('END:VCALENDAR');

    const filenameInput = page.getByPlaceholder(tool['placeholder-generated-if-empty']);
    await filenameInput.fill('my-calendar');
    await expect(filenameInput).toHaveValue('my-calendar');
    const namedFile = await downloadIcs();
    expect(namedFile.filename).toBe('my-calendar.ics');
    expect(namedFile.raw).toBe(defaultFile.raw);

    const deleteButtons = page.getByRole('button', { name: tool['tag-delete'], exact: true });
    await deleteButtons.nth(1).click();
    await expect(cards).toHaveCount(1);
    const singleFile = await downloadIcs();
    expect(singleFile.lines.filter(line => line === 'BEGIN:VEVENT')).toHaveLength(1);
    expect(singleFile.lines).toContain('SUMMARY:Team sync');
    expect(singleFile.lines).not.toContain('SUMMARY:Second event');
    await deleteButtons.click();
    await expect(cards).toHaveCount(1);
    await expect(titleInput(0)).toHaveValue('Team sync');
  });
});

test.describe('Datetime - time-alarm', () => {
  test.use({ timezoneId: 'UTC', locale: 'en-US' });
  const tool = texts('time-alarm');

  test('keeps alarm history links wired to the alarm time and completes the countdown', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
    await page.goto('/time-alarm');

    const timeInput = page.locator('.n-time-picker input');
    const start = page.getByRole('button', { name: tool['tag-start'], exact: true });
    const stop = page.getByRole('button', { name: tool['tag-stop'], exact: true });
    const fullscreen = page.getByRole('button', { name: tool['tag-toggle-fullscreen'], exact: true });

    const setAlarmTime = async (value: string) => {
      await timeInput.fill(value);
      await page.getByText(tool['title-alarm'], { exact: true }).click();
      await expect(page.locator('.n-time-picker-col__item:visible')).toHaveCount(0);
      await expect(timeInput).toHaveValue(value);
    };

    await expect(timeInput).toHaveValue('17:30:00');
    await expect(page.locator('.tool-content')).toContainText('Alarm at: Thu Jan 01 2026 17:30:00 GMT+0000');
    await expect(start).toBeEnabled();
    await expect(stop).toBeDisabled();
    await expect(fullscreen).toBeDisabled();

    await setAlarmTime('18:45:00');
    await expect(page.locator('.tool-content')).toContainText('Alarm at: Thu Jan 01 2026 18:45:00 GMT+0000');

    await start.click();
    await expect(start).toBeEnabled();
    await expect(stop).toBeEnabled();
    await expect(fullscreen).toBeEnabled();
    const firstLink = page.getByRole('link', { name: '18:45:00', exact: true });
    await expect(firstLink).toBeVisible();
    await expect(firstLink).toHaveAttribute('href', /\/time-alarm\?alarmAt=18%3A45%3A00$/);

    await stop.click();
    await expect(stop).toBeDisabled();
    await setAlarmTime('09:15:00');
    await start.click();
    const historyLinks = page.locator('.tool-content .n-a');
    await expect(historyLinks).toHaveText(['09:15:00', '18:45:00']);
    await expect(historyLinks.nth(0)).toHaveAttribute('href', /\/time-alarm\?alarmAt=09%3A15%3A00$/);
    await expect(historyLinks.nth(1)).toHaveAttribute('href', /\/time-alarm\?alarmAt=18%3A45%3A00$/);

    await historyLinks.nth(1).click();
    await expect(page).toHaveURL(/\/time-alarm\?alarmAt=18%3A45%3A00$/);
    await expect(timeInput).toHaveValue('18:45:00');
    await expect(page.locator('.tool-content')).toContainText('Alarm at: Thu Jan 01 2026 18:45:00 GMT+0000');
    await expect(page.getByRole('link', { name: '09:15:00', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: '18:45:00', exact: true })).toBeVisible();

    await setAlarmTime('12:00:05');
    await page.clock.pauseAt(new Date('2026-01-01T12:00:00Z'));
    await start.click();
    await page.clock.runFor(6_000);
    await expect(page.getByText(tool['title-timer-finished'], { exact: true })).toBeVisible();
    await expect(page.getByText(tool['tag-timer-ellapsed'], { exact: true })).toBeVisible();
    await page.clock.resume();
    await page.getByRole('button', { name: tool['tag-ok'], exact: true }).click();
    await expect(page.getByText(tool['title-timer-finished'], { exact: true })).toBeHidden();
    await expect(stop).toBeDisabled();
    await expect(start).toBeEnabled();
  });
});

test.describe('Datetime - timezone-converter', () => {
  test.use({ timezoneId: 'UTC', locale: 'en-US' });
  const tool = texts('timezone-converter');
  const tableInputs = (page: Page) => page.locator('tbody tr input');
  const inputValues = (page: Page) =>
    tableInputs(page).evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value));
  const dynamicOutputs = (page: Page) =>
    page.locator('.n-dynamic-input input[readonly]').evaluateAll(inputs =>
      inputs.map(input => (input as HTMLInputElement).value),
    );
  const card = (page: Page, title: string) =>
    page.locator('.c-card-title').getByText(title, { exact: true }).locator('xpath=..');

  test('converts dated intervals across DST for every timezone row and lists country/timezone data', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
    await page.goto('/timezone-converter');

    const offset = formItem(page, tool['label-current-timezone-offset']).locator('input');
    const range = page.locator('.n-date-picker input');
    const searchPosix = page.getByPlaceholder(tool['search-posix-timezones']);

    await expect(range).toHaveCount(2);
    await expect(range.nth(0)).toHaveValue('2026-01-15 12:00:00');
    await expect(range.nth(1)).toHaveValue('2026-01-15 12:00:00');
    await expect(offset).toHaveValue('00:00');
    await expect.poll(() => dynamicOutputs(page)).toEqual([
      '1/15/2026, 12:00:00',
      '1/15/2026, 12:00:00',
    ]);
    await expect(card(page, tool['title-country-to-timezones']).locator('li')).toHaveText([
      'Europe/Paris (FR, MC): UTC= +01:00, DST= +02:00',
    ]);
    await expect(card(page, tool['title-timezones-to-countries']).locator('li')).toHaveCount(0);

    await searchPosix.fill('Europe/Paris');
    await expect.poll(() => inputValues(page)).toEqual(['Europe/Paris', 'CET-1CEST,M3.5.0,M10.5.0/3']);
    await searchPosix.fill('Asia/Tokyo');
    await expect.poll(() => inputValues(page)).toEqual(['Asia/Tokyo', 'JST-9']);
    await searchPosix.fill('zzzznotatimezone');
    await expect(page.getByText(tool['tag-no-results'], { exact: true })).toBeVisible();
    await expect(page.locator('tbody tr')).toHaveCount(0);

    await pickCSelect(page, tool['label-timezone'], 'Europe/Paris', /^Europe\/Paris \(/, 0);
    await expect(cSelect(page, tool['label-timezone'], 0)).toContainText('Europe/Paris (+01:00/+02:00)');
    await expect(offset).toHaveValue('01:00');
    await expect.poll(() => dynamicOutputs(page)).toEqual([
      '1/15/2026, 11:00:00',
      '1/15/2026, 11:00:00',
    ]);

    await range.nth(0).fill('2024-07-01 12:00:00');
    await range.nth(1).fill('2024-07-01 13:00:00');
    await range.nth(1).press('Enter');
    await range.nth(1).blur();
    await expect(range.nth(0)).toHaveValue('2024-07-01 12:00:00');
    await expect(range.nth(1)).toHaveValue('2024-07-01 13:00:00');
    await expect(offset).toHaveValue('02:00');
    await expect.poll(() => dynamicOutputs(page)).toEqual([
      '7/1/2024, 10:00:00',
      '7/1/2024, 11:00:00',
    ]);

    await page.locator('.n-dynamic-input-item__action button').nth(1).click();
    await expect(page.locator('.n-dynamic-input-item')).toHaveCount(2);
    const secondZoneSelect = page.locator('.n-dynamic-input .n-select').nth(1);
    await secondZoneSelect.click();
    await page.keyboard.type('America/New_York');
    await page.locator('.n-base-select-option:visible').filter({ hasText: /^America\/New_York \(/ }).click();
    await expect(secondZoneSelect).toContainText('America/New_York');
    await expect.poll(() => dynamicOutputs(page)).toEqual([
      '7/1/2024, 10:00:00',
      '7/1/2024, 11:00:00',
      '7/1/2024, 06:00:00',
      '7/1/2024, 07:00:00',
    ]);

    const hourSwitch = page.getByRole('switch');
    await hourSwitch.click();
    await expect(range.nth(0)).toHaveValue('2024-07-01 12:00:00 PM');
    await expect(range.nth(1)).toHaveValue('2024-07-01 01:00:00 PM');
    await expect(offset).toHaveValue('02:00');
    await expect.poll(() => dynamicOutputs(page)).toEqual([
      '7/1/2024, 10:00:00 AM',
      '7/1/2024, 11:00:00 AM',
      '7/1/2024, 6:00:00 AM',
      '7/1/2024, 7:00:00 AM',
    ]);

    await hourSwitch.click();
    await expect(range.nth(0)).toHaveValue('2024-07-01 12:00:00');
    await expect(range.nth(1)).toHaveValue('2024-07-01 13:00:00');
    await expect.poll(() => dynamicOutputs(page)).toEqual([
      '7/1/2024, 10:00:00',
      '7/1/2024, 11:00:00',
      '7/1/2024, 06:00:00',
      '7/1/2024, 07:00:00',
    ]);

    const secondItem = page.locator('.n-dynamic-input-item').nth(1);
    await secondItem.locator('.n-dynamic-input-item__action button').nth(2).click();
    await expect.poll(() => dynamicOutputs(page)).toEqual([
      '7/1/2024, 06:00:00',
      '7/1/2024, 07:00:00',
      '7/1/2024, 10:00:00',
      '7/1/2024, 11:00:00',
    ]);
    await page
      .locator('.n-dynamic-input-item')
      .nth(1)
      .locator('.n-dynamic-input-item__action button')
      .nth(0)
      .click();
    await expect(page.locator('.n-dynamic-input-item')).toHaveCount(1);
    await expect.poll(() => dynamicOutputs(page)).toEqual(['7/1/2024, 06:00:00', '7/1/2024, 07:00:00']);

    await pickCSelect(page, tool['label-country'], 'Japan', /^Japan \(JP\)$/);
    await expect(card(page, tool['title-country-to-timezones']).locator('li')).toHaveText([
      'Asia/Tokyo (JP, AU): UTC= +09:00, DST= +09:00',
    ]);

    await pickCSelect(page, tool['label-timezone'], 'Europe/Paris', /^Europe\/Paris \(/, 1);
    await expect(card(page, tool['title-timezones-to-countries']).locator('li')).toHaveText([
      'France (FR): Europe/Paris',
      'Monaco (MC): Europe/Paris',
    ]);
  });
});
