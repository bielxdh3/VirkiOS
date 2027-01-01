import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const yamlTool = en.tools['yaml-viewer'];
const tool = yamlTool.texts;

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

const output = (page: Page) => page.getByTestId('area-content');

async function expectOutput(page: Page, expected: string) {
  await expect
    .poll(async () => (await output(page).innerText()).replace(/\r/g, '').trim(), { timeout: 15000 })
    .toBe(expected);
}

async function replaceMonacoText(page: Page, value: string) {
  const editor = page.locator('.monaco-editor');
  await expect(editor.locator('.view-lines')).toBeVisible();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate((text) => navigator.clipboard.writeText(text), value);
  await editor.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+V');
  await expect
    .poll(async () => (await editor.locator('.view-line').allInnerTexts()).join('\n').replace(/\u00a0/g, ' '))
    .toBe(value);
}

async function chooseNSelect(select: Locator, option: string) {
  const page = select.page();
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
}

test.describe('YAML - yaml-viewer', () => {
  const rawYaml = 'b: 1\na:\n  z: 2\n  y: 3';

  test('sorts keys, applies every indent size and prettifies to exact YAML', async ({ page }) => {
    await page.goto('/yaml-prettify');
    await replaceMonacoText(page, rawYaml);
    await expectOutput(page, 'b: 1\na:\n  z: 2\n  y: 3');

    const sortSwitch = formItem(page, tool['label-sort-keys']).locator('.n-switch');
    await sortSwitch.click();
    await expectOutput(page, 'a:\n  y: 3\n  z: 2\nb: 1');
    await sortSwitch.click();
    await expectOutput(page, 'b: 1\na:\n  z: 2\n  y: 3');
    await sortSwitch.click();

    const indentSize = formItem(page, tool['label-indent-size']).locator('.n-input-number input');
    for (let indent = 1; indent <= 10; indent++) {
      await indentSize.fill(String(indent));
      await indentSize.blur();
      const spaces = ' '.repeat(indent);
      await expectOutput(page, `a:\n${spaces}y: 3\n${spaces}z: 2\nb: 1`);
    }
  });

  test('reports invalid YAML and recovers without retaining stale output', async ({ page }) => {
    await page.goto('/yaml-prettify');
    await replaceMonacoText(page, 'owner: [');

    const errorAlert = page.locator('.n-alert').filter({ hasText: tool['title-the-following-errors-occured'] });
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert.locator('li').first()).not.toBeEmpty();
    await expectOutput(page, yamlTool.text['see-error-messages']);

    await replaceMonacoText(page, 'owner: Ada');
    await expect(errorAlert).toHaveCount(0);
    await expectOutput(page, 'owner: Ada');
  });

  test('validates with a custom JSON schema and clears errors when validation is disabled', async ({ page }) => {
    await page.goto('/yaml-prettify');
    const schemaSelect = formItem(page, tool['label-json-schema']).locator('.n-select');
    await chooseNSelect(schemaSelect, tool['label-custom']);

    const schema = JSON.stringify({
      type: 'object',
      required: ['name'],
      properties: { name: { type: 'string' } },
      additionalProperties: false,
    });
    const schemaInput = page.getByPlaceholder(tool['placeholder-paste-your-json-schema-here']);
    await schemaInput.fill(schema);
    await replaceMonacoText(page, 'name: 3');

    const schemaAlert = page.locator('.n-alert').filter({ hasText: tool['title-schema-validation-errors'] });
    await expect(schemaAlert).toBeVisible();
    await expect(schemaAlert).toContainText('Line 1(/name): must be string (type: {"type":"string"})');

    await replaceMonacoText(page, 'name: Ada\nextra: true');
    await expect(schemaAlert).toContainText("Line 2(/extra): 'extra' is unknown for '/extra'");

    await replaceMonacoText(page, 'name: Ada');
    await expect(schemaAlert).toHaveCount(0);
    await expectOutput(page, 'name: Ada');

    await schemaInput.fill('not json');
    await expect(schemaAlert).toBeVisible();
    await expect(schemaAlert).toContainText('Schema parsing error:');

    await chooseNSelect(schemaSelect, tool['label-no-validation']);
    await expect(schemaAlert).toHaveCount(0);
    await expect(page.locator('.n-alert')).toHaveCount(0);
    await expectOutput(page, 'name: Ada');
  });
});