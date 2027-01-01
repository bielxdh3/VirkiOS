import { expect, test } from '@playwright/test';

const expectedFormats = [
  ['JS locale date string', 'Wed Apr 12 2023 23:10:24 GMT+0200 (Central European Summer Time)'],
  ['ISO 8601', '2023-04-12T23:10:24+02:00'],
  ['ISO 8601 UTC', '2023-04-12T21:10:24.000Z'],
  ['ISO 9075', '2023-04-12 23:10:24'],
  ['RFC 3339', '2023-04-12T23:10:24+02:00'],
  ['RFC 7231', 'Wed, 12 Apr 2023 21:10:24 GMT'],
  ['Unix timestamp', '1681333824'],
  ['Timestamp', '1681333824000'],
  ['UTC format', 'Wed, 12 Apr 2023 21:10:24 GMT'],
  ['Mongo ObjectID', '64371e400000000000000000'],
  ['Excel date/time', '45028.88222222222'],
  ['JS Date', 'new Date(2023, 3, 12, 23, 10, 24, 0);'],
  ['LDAP YMD Timestamp', '20230412211024Z'],
  ['Julian Date (YYYY/DDD)', '2023/102'],
  ['Win32 FileTime/LDAP 18 digits Timestamp', '133258074240000000'],
  ['.Net ticks', '638169306240000000'],
] as const;

test('date-converter: ISO input produces every exact date format, timezone conversion, and invalid feedback', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('date-time-converter:timezones', JSON.stringify([{ name: 'America/New_York' }]));
  });
  await page.goto('/date-converter');

  const dateInput = page.getByTestId('date-time-converter-input');
  await dateInput.fill('2023-04-12T23:10:24+02:00');
  const formatSelect = page.getByTestId('date-time-converter-format-select');
  await expect.poll(async () => (await formatSelect.innerText()).trim()).toBe('ISO 8601');
  for (const [formatName, expected] of expectedFormats) {
    await expect(page.getByTestId(formatName)).toHaveValue(expected);
  }
  await expect(page.locator('.n-dynamic-input input[readonly]').first()).toHaveValue('2023-04-12T17:10:24-04:00');

  await dateInput.fill('not a date');
  await expect(page.getByText('This date is invalid for this format', { exact: true })).toBeVisible();
  for (const [formatName] of expectedFormats) {
    await expect(page.getByTestId(formatName)).toHaveValue('');
  }
});
