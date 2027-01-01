import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
const definitionInput = (page: Page) => page.getByTestId('input');
const output = (page: Page) => page.getByTestId('area-content').last();

async function setIndentSize(page: Page, value: string) {
  const input = formItem(page, 'Indent size:').locator('.n-input-number input');
  await input.fill(value);
  await input.press('Tab');
  await expect(input).toHaveValue(value);
}

test.describe('Tool - ObjGen to JSON', () => {
  test('generates JSON for every supported value type, indent size and property name', async ({ page }) => {
    await page.goto('/objgen-json');

    const definition = [
      'product = Live JSON generator',
      'version n = 3.1',
      'releaseDate d = 2014-06-25',
      'demo b = true',
      'person',
      '  id number = 12345',
      '  name = John Doe',
      '  email[] s = jd@example.com, jd@example.org',
      '  emergencyContacts[]',
      '    name s = Jane Doe',
      '    relationship = spouse',
      '  emergencyContacts[]',
      '    name s = Justin Doe',
      '    relationship = parent',
    ].join('\n');
    const expected = {
      product: 'Live JSON generator',
      version: 3.1,
      releaseDate: '2014-06-25T00:00:00.000Z',
      demo: true,
      person: {
        id: 12345,
        name: 'John Doe',
        email: ['jd@example.com', 'jd@example.org'],
        emergencyContacts: [
          { name: 'Jane Doe', relationship: 'spouse' },
          { name: 'Justin Doe', relationship: 'parent' },
        ],
      },
    };

    await definitionInput(page).fill(definition);
    await expect.poll(() => output(page).innerText()).toBe(JSON.stringify(expected, undefined, 2));

    await setIndentSize(page, '4');
    await expect.poll(() => output(page).innerText()).toBe(JSON.stringify(expected, undefined, 4));

    await setIndentSize(page, '0');
    await expect.poll(() => output(page).innerText()).toBe(JSON.stringify(expected));

    await setIndentSize(page, '2');
    await definitionInput(page).fill(
      'constructor = value\n__proto__ = proto\ntoString = text\nparent\n  constructor = nested',
    );
    await expect.poll(() => output(page).innerText()).toBe(
      '{\n'
      + '  "constructor": "value",\n'
      + '  "__proto__": "proto",\n'
      + '  "toString": "text",\n'
      + '  "parent": {\n'
      + '    "constructor": "nested"\n'
      + '  }\n'
      + '}',
    );

    await definitionInput(page).fill('= value');
    await expect(page.getByText('Provided ObjGen definition is not valid.', { exact: true })).toBeVisible();
    await expect.poll(() => output(page).innerText()).toBe('');

    await definitionInput(page).fill('parent\n  = value');
    await expect(page.getByText('Provided ObjGen definition is not valid.', { exact: true })).toBeVisible();
    await expect.poll(() => output(page).innerText()).toBe('');

    await definitionInput(page).fill('name = valid');
    await expect(page.getByText('Provided ObjGen definition is not valid.', { exact: true })).toHaveCount(0);
    await expect.poll(() => output(page).innerText()).toBe('{\n  "name": "valid"\n}');
  });
});