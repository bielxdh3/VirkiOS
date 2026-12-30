import { expect, test } from '@playwright/test';

test('database-table-generator: each dialect emits the exact table schema', async ({ page }) => {
  await page.goto('/database-table-generator');

  const databaseType = page
    .locator('.tool-content .n-form-item')
    .filter({ hasText: 'Database Type:' })
    .locator('.n-select');
  const columnType = page.locator('.tool-content .n-dynamic-input .n-select').first();
  const output = page.getByTestId('area-content');
  await page.getByPlaceholder('Enter database name', { exact: true }).fill('catalog');
  await page.getByPlaceholder('Table name', { exact: true }).fill('users');
  await page.getByPlaceholder('Column name', { exact: true }).fill('id');

  const choose = async (select: typeof databaseType, label: string) => {
    await select.click();
    await page.locator('.n-base-select-option:visible').getByText(label, { exact: true }).click();
  };
  const generate = async (expected: string) => {
    await page.getByRole('button', { name: 'Generate SQL', exact: true }).click();
    await expect.poll(async () => output.textContent()).toBe(expected);
  };

  const columnChecks = page.locator('.tool-content .n-dynamic-input .n-checkbox');
  await expect(columnChecks).toHaveCount(4);
  await columnChecks.nth(0).click();
  await columnChecks.nth(1).click();
  await columnChecks.nth(2).click();
  await columnChecks.nth(3).click();

  await choose(columnType, 'INT');
  await generate(
    'CREATE DATABASE catalog;\n\nUSE catalog;\n\n' +
      'CREATE TABLE users (\n  id INT NOT NULL UNIQUE AUTO_INCREMENT,\n  PRIMARY KEY (id)\n);',
  );

  await choose(databaseType, 'PostgreSQL');
  await choose(columnType, 'SERIAL');
  await columnChecks.nth(2).click();
  await generate(
    'CREATE DATABASE catalog;\n\n\\c catalog;\n\nCREATE TABLE users (\n  id SERIAL,\n  PRIMARY KEY (id)\n);',
  );

  await choose(databaseType, 'SQLite');
  await choose(columnType, 'INTEGER');
  await generate(
    '-- SQLite creates DB as a file, no CREATE DATABASE needed\n' +
      'CREATE TABLE users (\n  id INTEGER NOT NULL AUTOINCREMENT,\n  PRIMARY KEY (id)\n);',
  );

  await choose(databaseType, 'SQL Server');
  await choose(columnType, 'INT');
  await columnChecks.nth(2).click();
  await generate(
    'CREATE DATABASE catalog;\n\nUSE catalog;\n\n' +
      'CREATE TABLE users (\n  id INT NOT NULL UNIQUE IDENTITY(1,1),\n  PRIMARY KEY (id)\n);',
  );
});
