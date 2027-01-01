import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['crontab-generator'].texts;

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

const cronInput = (page: Page) => page.getByPlaceholder(tool['placeholder-'], { exact: true });
const cronString = (page: Page) => page.locator('.cron-string');
const executionString = (page: Page) => page.locator('.cron-execution-string');

async function expectText(target: Locator, expected: string) {
  await expect.poll(async () => (await target.innerText()).replace(/\r/g, '').trim(), { timeout: 15000 }).toBe(expected);
}

async function getExecutionLines(page: Page) {
  const text = (await executionString(page).innerText()).replace(/\r/g, '').trim();
  const lines = text.split('\n');
  expect(lines[0]).toBe('Next 5 execution times:');
  expect(lines).toHaveLength(6);
  return lines.slice(1);
}

function cSelect(page: Page, label: string) {
  return page
    .locator('label')
    .filter({ hasText: label })
    .locator('xpath=..')
    .locator('.c-select-input')
    .first();
}

test.describe('Network - crontab-generator', () => {
  test('describes cron expressions, computes next times, selects timezones and reports invalid input', async ({
    page,
  }) => {
    await page.goto('/crontab-generator?expr=40%20*%20*%20*%20*&tz=UTC');

    await expectText(cronString(page), 'At 40 minutes past the hour, every hour, every day');
    {
      const lines = await getExecutionLines(page);
      const times = lines.map((line) => new Date(line));
      for (const time of times) {
        expect(Number.isNaN(time.getTime())).toBe(false);
        expect(time.getUTCMinutes()).toBe(40);
        expect(time.getUTCSeconds()).toBe(0);
        expect(time.getUTCMilliseconds()).toBe(0);
      }
      const now = Date.now();
      expect(times[0].getTime()).toBeGreaterThanOrEqual(now - 60000);
      expect(times[0].getTime()).toBeLessThan(now + 2 * 3600000);
      for (let index = 1; index < times.length; index++) {
        expect(times[index].getTime() - times[index - 1].getTime()).toBe(3600000);
      }
    }

    const verbose = formItem(page, tool['label-verbose']).locator('.n-switch');
    await verbose.click();
    await expectText(cronString(page), 'At 40 minutes past the hour');
    await verbose.click();
    await expectText(cronString(page), 'At 40 minutes past the hour, every hour, every day');

    await cronInput(page).fill('*/15 * * * *');
    await expectText(cronString(page), 'Every 15 minutes, every hour, every day');
    {
      const times = (await getExecutionLines(page)).map((line) => new Date(line));
      for (const time of times) {
        expect([0, 15, 30, 45]).toContain(time.getUTCMinutes());
        expect(time.getUTCSeconds()).toBe(0);
      }
      for (let index = 1; index < times.length; index++) {
        expect(times[index].getTime() - times[index - 1].getTime()).toBe(900000);
      }
    }
    await verbose.click();
    await expectText(cronString(page), 'Every 15 minutes');
    await verbose.click();
    await expectText(cronString(page), 'Every 15 minutes, every hour, every day');

    await cronInput(page).fill('30 13 * * *');
    await expectText(cronString(page), 'At 13:30, every day');
    const hourFormat = formItem(page, tool['label-use-24-hour-time-format']).locator('.n-switch');
    await hourFormat.click();
    await expectText(cronString(page), 'At 01:30 PM, every day');
    await hourFormat.click();
    await expectText(cronString(page), 'At 13:30, every day');
    {
      const times = (await getExecutionLines(page)).map((line) => new Date(line));
      for (const time of times) {
        expect(time.getUTCHours()).toBe(13);
        expect(time.getUTCMinutes()).toBe(30);
      }
    }

    const monthsStart = formItem(page, tool['label-months-start-at-0']).locator('.n-switch');
    await cronInput(page).fill('30 13 * 1 *');
    await expectText(cronString(page), 'At 13:30, every day, only in January');
    await monthsStart.click();
    await expectText(cronString(page), 'At 13:30, every day, only in February');
    await monthsStart.click();
    await expectText(cronString(page), 'At 13:30, every day, only in January');

    const daysStart = formItem(page, tool['label-days-start-at-0']).locator('.n-switch');
    await cronInput(page).fill('30 13 * * 1');
    await expectText(cronString(page), 'At 13:30, only on Monday');
    await daysStart.click();
    await expectText(cronString(page), 'At 13:30, only on Sunday');
    await daysStart.click();
    await expectText(cronString(page), 'At 13:30, only on Monday');

    await cronInput(page).fill('40 * * * *');
    await page
      .locator('.n-radio')
      .filter({ has: page.getByText(tool['label-aws'], { exact: true }) })
      .click();
    await expect(cronInput(page)).toHaveValue('0 0 ? * 1 *');
    await expectText(cronString(page), 'At 00:00, only on Sunday');
    {
      const lines = await getExecutionLines(page);
      for (const line of lines) {
        expect(Number.isNaN(Date.parse(JSON.parse(line)))).toBe(false);
      }
    }

    await cronInput(page).fill('aert');
    await expect(page.getByText(tool['message-this-cron-is-invalid'], { exact: true })).toBeVisible();
    await expectText(cronString(page), '');
    await expectText(executionString(page), '');
    await page
      .locator('.n-radio')
      .filter({ has: page.getByText(tool['label-unix-standard'], { exact: true }) })
      .click();
    await expect(page.getByText(tool['message-this-cron-is-invalid'], { exact: true })).toBeVisible();
    await cronInput(page).fill('40 * * * *');
    await expect(page.getByText(tool['message-this-cron-is-invalid'], { exact: true })).toHaveCount(0);
    await expectText(cronString(page), 'At 40 minutes past the hour, every hour, every day');

    const timezoneTrigger = cSelect(page, tool['label-timezone']);
    await timezoneTrigger.click();
    await timezoneTrigger.locator('input.search-input').fill('America/New_York');
    await page
      .locator('.c-select-dropdown-option:visible')
      .filter({ hasText: /^America\/New_York \(/ })
      .first()
      .click();
    await cronInput(page).fill('0 12 * * *');
    await expectText(cronString(page), 'At 12:00, every day');
    {
      const lines = await getExecutionLines(page);
      for (const line of lines) {
        expect(line).toMatch(/^\d{4}-\d{2}-\d{2}T12:00:00\.000-(04|05):00$/);
        expect(Number.isNaN(Date.parse(line))).toBe(false);
      }
      const times = lines.map((line) => new Date(line));
      for (let index = 1; index < times.length; index++) {
        expect(times[index].getTime() - times[index - 1].getTime()).toBe(24 * 3600000);
      }
    }
  });
});