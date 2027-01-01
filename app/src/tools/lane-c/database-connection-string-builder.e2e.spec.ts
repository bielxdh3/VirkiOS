import { expect, test } from '@playwright/test';

test('database-connection-string-builder: exact dialect and authentication strings', async ({ page }) => {
  await page.goto('/database-connection-string-builder');

  const selects = page.locator('.tool-content .c-select-input');
  await expect(selects).toHaveCount(2);
  const output = page.getByTestId('area-content');
  const chooseOption = async (selectIndex: number, label: string) => {
    await selects.nth(selectIndex).click();
    await page.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true }).click();
  };
  const field = (label: string) =>
    page.locator('.tool-content .n-form-item').filter({ hasText: label }).locator('input');

  await field('Host').fill('db.example.test');
  await field('Username').fill('app');
  await field('Password').fill('secret');
  await field('Database').fill('catalog');

  const uriCases = [
    ['MySQL', 'mysql://app:secret@db.example.test:3306/catalog?ssl=false'],
    ['PostgreSQL', 'postgresql://app:secret@db.example.test:5432/catalog?ssl=false'],
    ['SQL Server', 'mssql://app:secret@db.example.test:1433/catalog?ssl=false'],
    ['MongoDB', 'mongodb://app:secret@db.example.test:27017/catalog?ssl=false'],
  ] as const;
  for (const [database, expected] of uriCases) {
    await chooseOption(0, database);
    await expect.poll(async () => output.textContent()).toBe(expected);
  }

  await chooseOption(0, 'SQLite');
  await field('File Path').fill('/tmp/catalog.sqlite');
  await expect.poll(async () => output.textContent()).toBe('sqlite:///tmp/catalog.sqlite?ssl=false');

  await chooseOption(0, 'PostgreSQL');
  const auth = page
    .locator('.tool-content .n-form-item')
    .filter({ hasText: 'Authentication Type' })
    .locator('.n-select');
  await auth.click();
  await page.locator('.n-base-select-option:visible').getByText('Peer', { exact: true }).click();
  await expect.poll(async () => output.textContent()).toBe('postgresql://db.example.test/catalog?ssl=false');

  await auth.click();
  await page.locator('.n-base-select-option:visible').getByText('GSSAPI/SSPI', { exact: true }).click();
  await expect.poll(async () => output.textContent()).toBe(
    'postgresql://db.example.test:5432/catalog?auth=gssapi&ssl=false',
  );

  await chooseOption(1, 'Keyword-Value Pairs');
  await expect.poll(async () => output.textContent()).toBe(
    'Host=db.example.test;Port=5432;Database=catalog;Integrated Security=SSPI;Encrypt=false;',
  );
});
