import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page
    .locator('.n-form-item')
    .filter({ has: page.locator('.n-form-item-label').getByText(label, { exact: true }) });

const expressionInput = (page: Page) => page.locator('.c-card').first().locator('.c-input-text input');
const description = (page: Page) => page.locator('.cron-string');
const executions = (page: Page) => page.locator('.cron-execution-string');
const timezoneSelect = (page: Page) => page.locator('.c-select-input');

async function toggle(page: Page, label: string) {
  await formItem(page, label).locator('.n-switch').click();
}

async function expectExecutions(page: Page, expected: string[]) {
  await expect
    .poll(async () => {
      const lines = (await executions(page).innerText())
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      if (lines[0] !== 'Next 5 execution times:') {
        return [];
      }
      return lines.slice(1).map((line) => {
        const value = line.replace(/^"|"$/g, '');
        const time = new Date(value).getTime();
        return Number.isNaN(time) ? line : new Date(time).toISOString();
      });
    })
    .toEqual(expected);
}

const STANDARD_CLOCK = new Date('2026-12-31T01:30:00Z');

const nextUTC = [
  '2026-12-31T01:40:00.000Z',
  '2026-12-31T02:40:00.000Z',
  '2026-12-31T03:40:00.000Z',
  '2026-12-31T04:40:00.000Z',
  '2026-12-31T05:40:00.000Z',
];

test.describe('Tool - Crontab generator', () => {
  test('describes standard expressions, toggles every option and follows the selected timezone', async ({
    page,
  }) => {
    await page.clock.setFixedTime(STANDARD_CLOCK);
    await page.goto('/crontab-generator?tz=UTC');

    await expect(expressionInput(page)).toHaveValue('40 * * * *');
    await expect(timezoneSelect(page)).toContainText('UTC');
    await expect(description(page)).toHaveText('At 40 minutes past the hour, every hour, every day');
    await expectExecutions(page, nextUTC);

    await expressionInput(page).fill('*/10 * * * *');
    await expect(description(page)).toHaveText('Every 10 minutes, every hour, every day');
    await expectExecutions(page, [
      '2026-12-31T01:40:00.000Z',
      '2026-12-31T01:50:00.000Z',
      '2026-12-31T02:00:00.000Z',
      '2026-12-31T02:10:00.000Z',
      '2026-12-31T02:20:00.000Z',
    ]);

    await toggle(page, 'Verbose');
    await expect(description(page)).toHaveText('Every 10 minutes');
    await toggle(page, 'Verbose');
    await expect(description(page)).toHaveText('Every 10 minutes, every hour, every day');

    await expressionInput(page).fill('0 0 * * *');
    await expect(description(page)).toHaveText('At 00:00, every day');
    await expectExecutions(page, [
      '2027-01-01T00:00:00.000Z',
      '2027-01-02T00:00:00.000Z',
      '2027-01-03T00:00:00.000Z',
      '2027-01-04T00:00:00.000Z',
      '2027-01-05T00:00:00.000Z',
    ]);

    await toggle(page, 'Use 24 hour time format');
    await expect(description(page)).toHaveText('At 12:00 AM, every day');
    await toggle(page, 'Use 24 hour time format');
    await expect(description(page)).toHaveText('At 00:00, every day');

    await expressionInput(page).fill('0 0 * * 1');
    await expect(description(page)).toHaveText('At 00:00, only on Monday');
    await toggle(page, 'Days start at 0');
    await expect(description(page)).toHaveText('At 00:00, only on Sunday');
    await toggle(page, 'Days start at 0');
    await expect(description(page)).toHaveText('At 00:00, only on Monday');

    await expressionInput(page).fill('0 0 1 1 *');
    await expect(description(page)).toHaveText('At 00:00, on day 1 of the month, only in January');
    await toggle(page, 'Months start at 0');
    await expect(description(page)).toHaveText('At 00:00, on day 1 of the month, only in February');
    await toggle(page, 'Months start at 0');
    await expect(description(page)).toHaveText('At 00:00, on day 1 of the month, only in January');

    await expressionInput(page).fill('40 * * * *');
    await expect(description(page)).toHaveText('At 40 minutes past the hour, every hour, every day');
    await expectExecutions(page, nextUTC);

    await timezoneSelect(page).click();
    await timezoneSelect(page).locator('.search-input').fill('Kolkata');
    const kolkata = page.locator('.c-select-dropdown-option:visible').filter({ hasText: 'Asia/Kolkata' });
    await expect(kolkata).toHaveCount(1);
    await kolkata.click();
    await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
    await expect(timezoneSelect(page)).toContainText('Asia/Kolkata');
    await expect(description(page)).toHaveText('At 40 minutes past the hour, every hour, every day');
    await expectExecutions(page, [
      '2026-12-31T02:10:00.000Z',
      '2026-12-31T03:10:00.000Z',
      '2026-12-31T04:10:00.000Z',
      '2026-12-31T05:10:00.000Z',
      '2026-12-31T06:10:00.000Z',
    ]);
  });

  test('supports AWS expressions with AWS day numbering and reports invalid cron expressions', async ({
    page,
  }) => {
    await page.clock.setFixedTime(STANDARD_CLOCK);
    await page.goto('/crontab-generator');

    await page.locator('.n-radio').filter({ hasText: 'AWS' }).click();
    await expect(page.locator('.c-card').nth(1)).toContainText('-- AWS CRON Syntax --');
    await expect(expressionInput(page)).toHaveValue('0 0 ? * 1 *');
    await expect(description(page)).toHaveText('At 00:00, only on Sunday');
    await expectExecutions(page, [
      '1970-01-04T00:00:00.000Z',
      '1970-01-11T00:00:00.000Z',
      '1970-01-18T00:00:00.000Z',
      '1970-01-25T00:00:00.000Z',
      '1970-02-01T00:00:00.000Z',
    ]);

    await expressionInput(page).fill('0 11-22 ? * MON-FRI *');
    await expect(description(page)).toHaveText('Every hour, between 11:00 and 22:00, Monday through Friday');
    await expectExecutions(page, [
      '1970-01-01T11:00:00.000Z',
      '1970-01-01T12:00:00.000Z',
      '1970-01-01T13:00:00.000Z',
      '1970-01-01T14:00:00.000Z',
      '1970-01-01T15:00:00.000Z',
    ]);

    await toggle(page, 'Verbose');
    await expect(description(page)).toHaveText('Every hour, between 11:00 and 22:00, Monday through Friday');

    await expressionInput(page).fill('*/10 * ? * * 2027');
    await expect(description(page)).toHaveText('Every 10 minutes, only in 2027');
    await expectExecutions(page, [
      '2027-01-01T00:00:00.000Z',
      '2027-01-01T00:10:00.000Z',
      '2027-01-01T00:20:00.000Z',
      '2027-01-01T00:30:00.000Z',
      '2027-01-01T00:40:00.000Z',
    ]);
    await toggle(page, 'Verbose');
    await expect(description(page)).toHaveText('Every 10 minutes, every hour, every day, only in 2027');

    await expressionInput(page).fill('not a cron');
    await expect(page.locator('.c-input-text.error .feedback')).toHaveText('This cron is invalid');
    await expect.poll(async () => (await description(page).innerText()).trim()).toBe('');
    await expect.poll(async () => (await executions(page).innerText()).trim()).toBe('');

    await expressionInput(page).fill('0 0 ? * 1 *');
    await expect(page.locator('.c-input-text.error .feedback')).toHaveCount(0);
    await expect(description(page)).toHaveText('At 00:00, only on Sunday');
    await expectExecutions(page, [
      '1970-01-04T00:00:00.000Z',
      '1970-01-11T00:00:00.000Z',
      '1970-01-18T00:00:00.000Z',
      '1970-01-25T00:00:00.000Z',
      '1970-02-01T00:00:00.000Z',
    ]);
  });
});