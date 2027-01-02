import { expect, test } from '@playwright/test';

test('database-builder: each database dialect creates exact SQL with every selected permission', async ({ page }) => {
  await page.goto('/database-builder');

  const databaseType = page
    .locator('.tool-content .n-form-item')
    .filter({ hasText: 'Database Type:' })
    .locator('.n-select');
  const field = (label: string) =>
    page.locator('.tool-content .n-form-item').filter({ hasText: label }).locator('input');
  const output = page.getByTestId('area-content');
  const chooseType = async (label: string) => {
    await databaseType.click();
    await page.locator('.n-base-select-option:visible').getByText(label, { exact: true }).click();
  };

  await field('Database Name:').fill('catalog');
  await field('Server Address:').fill('10.0.0.7');
  await field('Account:').fill('service');
  await field('Password (leave empty to generate):').fill('pass');

  const permissions = [
    'SELECT',
    'INSERT',
    'UPDATE',
    'DELETE',
    'CREATE',
    'DROP',
    'ALTER',
    'INDEX',
    'EXECUTE',
    'REFERENCES',
    'TRIGGER',
    'USAGE',
    'REPLICATION CLIENT',
    'REPLICATION SLAVE',
  ];
  const checkboxes = page.locator('.tool-content .n-checkbox');
  await expect(checkboxes).toHaveCount(permissions.length);
  for (let i = 0; i < permissions.length; i++) {
    await checkboxes.nth(i).click();
  }
  const grants = permissions.join(', ');

  const cases = [
    {
      name: 'MySQL',
      sql:
        `CREATE DATABASE IF NOT EXISTS \`catalog\`;\n` +
        `CREATE USER IF NOT EXISTS 'service'@'10.0.0.7' IDENTIFIED BY 'pass';\n` +
        `GRANT ${grants} ON \`catalog\`.* TO 'service'@'10.0.0.7';\n` +
        'FLUSH PRIVILEGES;',
    },
    {
      name: 'PostgreSQL',
      sql:
        `CREATE DATABASE "catalog";\n` +
        `CREATE ROLE "service" LOGIN PASSWORD 'pass';\n` +
        `GRANT ${grants} ON DATABASE "catalog" TO "service";`,
    },
    {
      name: 'SQL Server',
      sql:
        `CREATE DATABASE [catalog];\n` +
        `CREATE LOGIN [service] WITH PASSWORD = 'pass';\n` +
        `USE [catalog];\n` +
        `CREATE USER [service] FOR LOGIN [service];\n` +
        `GRANT ${grants} TO [service];`,
    },
    {
      name: 'Oracle',
      sql:
        `CREATE USER service IDENTIFIED BY "pass";\n` +
        `GRANT ${grants} TO service;\n` +
        '-- Oracle typically uses schemas; adjust database creation as needed\n' +
        '-- for quota, you may want: ALTER USER service QUOTA UNLIMITED ON USERS;',
    },
    {
      name: 'SQLite',
      sql:
        '-- SQLite does not support user management or GRANT statements.\n' +
        '-- Database is created as a file: catalog.db\n' +
        '-- Permissions are handled at the OS/file system level.',
    },
  ] as const;

  for (const database of cases) {
    await chooseType(database.name);
    await page.getByRole('button', { name: 'Generate SQL Instructions', exact: true }).click();
    await expect.poll(async () => output.textContent()).toBe(database.sql);
  }
});
