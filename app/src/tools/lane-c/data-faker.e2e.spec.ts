import { expect, test } from '@playwright/test';

test('data-faker: every output format serializes the exact constant records', async ({ page }) => {
  await page.goto('/data-faker');

  const template = page
    .locator('.tool-content .n-form-item')
    .filter({ hasText: 'JSON Template:' })
    .locator('textarea');
  await template.fill('{"name":"Ada","message":"hello"}');
  const count = page
    .locator('.tool-content .n-form-item')
    .filter({ hasText: 'Number of objects to generate:' })
    .locator('input');
  await count.fill('2');
  await count.press('Enter');

  const format = page
    .locator('.tool-content .n-form-item')
    .filter({ hasText: 'Select output format:' })
    .locator('.n-select');
  const output = page.getByTestId('area-content');
  const chooseFormat = async (label: string, expected: string) => {
    await format.click();
    await page.locator('.n-base-select-option:visible').getByText(label, { exact: true }).click();
    await page.getByRole('button', { name: 'Generate Fake Data', exact: true }).click();
    await expect.poll(async () => output.textContent()).toBe(expected);
  };

  await chooseFormat(
    'JSON',
    '[\n  {\n    "name": "Ada",\n    "message": "hello"\n  },\n  {\n    "name": "Ada",\n    "message": "hello"\n  }\n]',
  );
  await chooseFormat('YAML', '- name: Ada\n  message: hello\n- name: Ada\n  message: hello\n');
  await chooseFormat(
    'SQL INSERT',
    "INSERT INTO TableName (name, message) VALUES ('Ada', 'hello');\n" +
      "INSERT INTO TableName (name, message) VALUES ('Ada', 'hello');",
  );
  await chooseFormat('CSV (comma)', '"name","message"\n"Ada","hello"\n"Ada","hello"');
  await chooseFormat('CSV (semicolon)', '"name";"message"\n"Ada";"hello"\n"Ada";"hello"');
  await chooseFormat('CSV (tab)', '"name"\t"message"\n"Ada"\t"hello"\n"Ada"\t"hello"');
  await chooseFormat(
    'Markdown',
    '| name | message |\n| --- | --- |\n| Ada | hello |\n| Ada | hello |',
  );
  await chooseFormat(
    'XML',
    '<root><name>Ada</name><message>hello</message></root><root><name>Ada</name><message>hello</message></root>',
  );
});
