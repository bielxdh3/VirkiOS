import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'UTC' });

test('dockerfile-label-generator: every OCI field renders in order and escapes text values', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-01T00:00:00.000Z') });
  await page.goto('/dockerfile-label-generator');

  const formItems = page.locator('.tool-content .n-form-item');
  await expect(formItems).toHaveCount(10);
  await expect(page.getByTestId('area-content')).toHaveText('');

  const values = [
    'My "project"',
    'line\\break',
    'https://example.test/repo',
    'https://git.example.test/project',
    'https://docs.example.test/project',
    'MIT',
    '1.2.3',
    'abcdef123456',
  ];
  for (const [index, value] of values.entries()) {
    await formItems.nth(index).getByRole('textbox').fill(value);
  }

  const created = formItems.nth(8).locator('input');
  await created.fill('2026-03-01');
  await created.press('Enter');
  await expect(created).toHaveValue('2026-03-01');
  await formItems.nth(9).getByRole('textbox').fill('Ada Lovelace <ada@example.test>');

  const expected = [
    'LABEL \\',
    '    org.opencontainers.image.title="My \\"project\\"" \\',
    '    org.opencontainers.image.description="line\\\\break" \\',
    '    org.opencontainers.image.url="https://example.test/repo" \\',
    '    org.opencontainers.image.source="https://git.example.test/project" \\',
    '    org.opencontainers.image.documentation="https://docs.example.test/project" \\',
    '    org.opencontainers.image.licenses="MIT" \\',
    '    org.opencontainers.image.version="1.2.3" \\',
    '    org.opencontainers.image.revision="abcdef123456" \\',
    '    org.opencontainers.image.created="2026-03-01T00:00:00.000Z" \\',
    '    org.opencontainers.image.authors="Ada Lovelace <ada@example.test>"',
  ].join('\n');
  await expect.poll(async () => (await page.getByTestId('area-content').innerText()).trim()).toBe(expected);
});
