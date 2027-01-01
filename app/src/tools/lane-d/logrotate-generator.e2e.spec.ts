import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page
    .locator('.n-form-item')
    .filter({ has: page.locator('.n-form-item-label').getByText(label, { exact: true }) });

const outputLines = async (page: Page) =>
  (await page.getByTestId('area-content').innerText())
    .trim()
    .split('\n')
    .map(line => line.trim());

const fillText = async (page: Page, label: string, value: string) => {
  const input = formItem(page, label).locator('input');
  await input.fill(value);
  await input.blur();
};

const fillNumber = async (page: Page, label: string, value: string) => {
  const input = formItem(page, label).locator('.n-input-number input');
  await input.fill(value);
  await input.press('Enter');
  await input.blur();
  await expect(input).toHaveValue(value);
};

const toggle = async (page: Page, label: string) => {
  await formItem(page, label).locator('.n-switch').click();
};

const chooseFrequency = async (page: Page, value: string) => {
  await formItem(page, 'Frequency:').locator('.n-base-selection').click();
  await page.locator('.n-base-select-option:visible').filter({ hasText: value }).click();
};

test.describe('Tool - Logrotate generator', () => {
  test('renders the default configuration and clears empty optional fields', async ({ page }) => {
    await page.goto('/logrotate-generator');

    await expect.poll(() => outputLines(page)).toEqual([
      '/var/log/apache2/*.log {',
      'rotate 1',
      'weekly',
      'minsize 10M',
      'size 10M',
      'create',
      'nocopy',
      'nocopytruncate',
      'start 1',
      'extension .log',
      'nodateext',
      'missingok',
      'compress',
      'compressext .gz',
      'compresscmd gzip',
      'compressoptions -9',
      'uncompresscmd gunzip',
      'olddir /path/foo/',
      'noshred',
      'shredcycles 1',
      '}',
    ]);

    await fillText(page, 'Min Size:', '');
    await fillText(page, 'Size:', '');
    await fillText(page, 'Extension:', '');
    await fillText(page, 'Compress Ext:', '');
    await fillText(page, 'Compress Cmd:', '');
    await fillText(page, 'Compress Options:', '');
    await fillText(page, 'Uncompress Cmd:', '');
    await fillText(page, 'Old Dir:', '');
    await expect.poll(() => outputLines(page)).toEqual([
      '/var/log/apache2/*.log {',
      'rotate 1',
      'weekly',
      'create',
      'nocopy',
      'nocopytruncate',
      'start 1',
      'nodateext',
      'missingok',
      'compress',
      'noshred',
      'shredcycles 1',
      '}',
    ]);
  });

  test('uses every configured option, scripts and date/compression directives', async ({ page }) => {
    await page.goto('/logrotate-generator');

    await fillText(page, 'Path:', '/var/log/app/*.log');
    await fillNumber(page, 'Rotate Count:', '5');
    await chooseFrequency(page, 'monthly');
    await fillText(page, 'Min Size:', '');
    await fillText(page, 'Size:', '50M');
    await toggle(page, 'Create File:');
    await toggle(page, 'Copy:');
    await toggle(page, 'Copy Truncate:');
    await fillNumber(page, 'Start Number:', '10');
    await fillText(page, 'Extension:', '');
    await toggle(page, 'Date Ext:');
    await fillText(page, 'Date Format:', '-%Y%m%d%H');
    await toggle(page, 'Missing OK:');
    await toggle(page, 'Compress:');
    await toggle(page, 'Delay Compress:');
    await fillText(page, 'Compress Ext:', '.bz2');
    await fillText(page, 'Compress Cmd:', 'bzip2');
    await fillText(page, 'Compress Options:', '-1');
    await fillText(page, 'Uncompress Cmd:', 'bunzip2');
    await fillText(page, 'Old Dir:', '/archive');
    await fillText(page, 'Mail:', 'ops@example.com');
    await toggle(page, 'Mail First:');
    await toggle(page, 'Mail Last:');
    await toggle(page, 'Shred:');
    await fillNumber(page, 'Shred Cycles:', '3');
    await fillText(page, 'First Action:', 'echo first');
    await fillText(page, 'Pre Rotate:', 'echo pre');
    await fillText(page, 'Post Rotate:', 'echo post');
    await fillText(page, 'Last Action:', 'echo last');

    await expect.poll(() => outputLines(page)).toEqual([
      '/var/log/app/*.log {',
      'rotate 5',
      'monthly',
      'size 50M',
      'nocreate',
      'copy',
      'copytruncate',
      'start 10',
      'dateext',
      'dateformat -%Y%m%d%H',
      'nomissingok',
      'nocompress',
      'delaycompress',
      'compressext .bz2',
      'compresscmd bzip2',
      'compressoptions -1',
      'uncompresscmd bunzip2',
      'olddir /archive',
      'mail ops@example.com',
      'mailfirst',
      'maillast',
      'shred',
      'shredcycles 3',
      'firstaction',
      'echo first',
      'endscript',
      'prerotate',
      'echo pre',
      'endscript',
      'postrotate',
      'echo post',
      'endscript',
      'lastaction',
      'echo last',
      'endscript',
      '}',
    ]);

    // An empty date format must not emit a dangling `dateformat` directive.
    await fillText(page, 'Date Format:', '');
    await expect.poll(() => outputLines(page)).toEqual([
      '/var/log/app/*.log {',
      'rotate 5',
      'monthly',
      'size 50M',
      'nocreate',
      'copy',
      'copytruncate',
      'start 10',
      'dateext',
      'nomissingok',
      'nocompress',
      'delaycompress',
      'compressext .bz2',
      'compresscmd bzip2',
      'compressoptions -1',
      'uncompresscmd bunzip2',
      'olddir /archive',
      'mail ops@example.com',
      'mailfirst',
      'maillast',
      'shred',
      'shredcycles 3',
      'firstaction',
      'echo first',
      'endscript',
      'prerotate',
      'echo pre',
      'endscript',
      'postrotate',
      'echo post',
      'endscript',
      'lastaction',
      'echo last',
      'endscript',
      '}',
    ]);

    // Switching the frequency cycles through the other select values.
    for (const frequency of ['daily', 'weekly', 'yearly']) {
      await chooseFrequency(page, frequency);
      await expect.poll(() => outputLines(page)).toContain(frequency);
    }
  });

  test('shows clear errors for missing paths and invalid counts, then recovers', async ({ page }) => {
    await page.goto('/logrotate-generator');

    await fillText(page, 'Path:', '');
    await expect.poll(() => outputLines(page)).toEqual(['Error: Log path or pattern is required.']);

    await fillText(page, 'Path:', '/var/log/app/*.log');
    await fillNumber(page, 'Rotate Count:', '-1');
    await expect.poll(() => outputLines(page)).toEqual([
      'Error: Rotate count must be a non-negative whole number.',
    ]);
    await fillNumber(page, 'Rotate Count:', '5');
    await expect.poll(() => outputLines(page)).toContain('/var/log/app/*.log {');

    await fillNumber(page, 'Start Number:', '-1');
    await expect.poll(() => outputLines(page)).toEqual([
      'Error: Start number must be a non-negative whole number.',
    ]);
    await fillNumber(page, 'Start Number:', '10');

    await fillNumber(page, 'Shred Cycles:', '0');
    await expect.poll(() => outputLines(page)).toEqual([
      'Error: Shred cycles must be a positive whole number.',
    ]);
    await fillNumber(page, 'Shred Cycles:', '1');
    await expect.poll(() => outputLines(page)).toEqual([
      '/var/log/app/*.log {',
      'rotate 5',
      'weekly',
      'minsize 10M',
      'size 10M',
      'create',
      'nocopy',
      'nocopytruncate',
      'start 10',
      'extension .log',
      'nodateext',
      'missingok',
      'compress',
      'compressext .gz',
      'compresscmd gzip',
      'compressoptions -9',
      'uncompresscmd gunzip',
      'olddir /path/foo/',
      'noshred',
      'shredcycles 1',
      '}',
    ]);
  });
});