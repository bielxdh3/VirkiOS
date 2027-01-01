import { expect, test, type Locator, type Page } from '@playwright/test';

async function expectCodeOutput(page: Page, expected: string) {
  const output = page.getByTestId('area-content').last();
  await expect.poll(async () => (await output.innerText()).trim()).toBe(expected);
}

async function visibleNormalizedText(locator: Locator): Promise<string> {
  return (await locator.innerText()).replace(/\s+/g, ' ').trim();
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

test.describe('Tool - ObjGen HTML', () => {
  test('generates exact nested HTML from the definition', async ({ page }) => {
    await page.goto('/objgen-html');
    await page.getByTestId('input').fill('div#app.card\n  p=Hello');

    await expectCodeOutput(page, '<div id="app" class="card">\n    <p>Hello</p>\n  </div>');
  });
});

test.describe('Tool - XML diff', () => {
  test('compares equivalent and changed XML and applies the only-differences option', async ({ page }) => {
    await page.goto('/xml-diff');
    const leftXml = page.getByTestId('leftXml');
    const rightXml = page.getByTestId('rightXml');
    const result = page.getByTestId('diff-result');

    await leftXml.fill('<root><value>Ada</value></root>');
    await rightXml.fill('<root>\n  <value>Ada</value>\n</root>');
    await expect(result).toHaveText('The provided XMLs are the same', { useInnerText: true });

    await leftXml.fill('<root><keep>same</keep><name>Ada</name></root>');
    await rightXml.fill('<root><keep>same</keep><name>Lin</name><id>7</id></root>');
    await expect.poll(() => visibleNormalizedText(result)).toBe('{ keep: "same", name: "Ada""Lin", id: "7", },');

    await page
      .locator('.n-form-item')
      .filter({ hasText: 'Only show differences' })
      .getByRole('switch')
      .click();
    await expect.poll(() => visibleNormalizedText(result)).toBe('{ name: "Ada""Lin", id: "7", },');

    await leftXml.fill('<root><broken></root>');
    await expect(page.getByText('Invalid XML format', { exact: true })).toBeVisible();
  });
});

test.describe('Tool - XML formatter', () => {
  test('formats every indent size, toggles collapsed content, and explains invalid XML', async ({ page }) => {
    await page.goto('/xml-formatter');
    const input = page.getByTestId('input');
    const indentSize = page.locator('.n-form-item').filter({ hasText: 'Indent size:' }).locator('input');
    const collapseContent = page.locator('.n-form-item').filter({ hasText: 'Collapse content:' }).getByRole('switch');
    await input.fill('<root><child>value</child></root>');

    for (let indent = 0; indent <= 10; indent += 1) {
      await indentSize.fill(String(indent));
      await indentSize.press('Tab');
      const spaces = ' '.repeat(indent);
      await expectCodeOutput(page, `<root>\n${spaces}<child>value</child>\n</root>`);
    }

    await collapseContent.click();
    await indentSize.fill('2');
    await indentSize.press('Tab');
    await expectCodeOutput(page, '<root>\n  <child>\n    value\n  </child>\n</root>');

    await input.fill('not XML');
    await input.press('Tab');
    await expect(page.getByText('Provided XML is not valid.', { exact: true })).toBeVisible();
    await expectCodeOutput(page, '');
  });
});

test.describe('Tool - XML linter', () => {
  test('shows exact valid status and a parser error for malformed XML', async ({ page }) => {
    await page.goto('/xml-linter');
    await replaceMonacoText(page, '<root><item>2</item></root>');

    const alert = page.locator('.n-alert');
    await expect(alert).toHaveCount(1);
    await expect.poll(() => visibleNormalizedText(alert)).toBe('Valid XML No errors found. Your XML is valid!');

    await replaceMonacoText(page, '<root><item></root>');
    await expect(alert).toContainText('Linting Error');
    await expect.poll(async () => (await alert.locator('pre').innerText()).trim().length).toBeGreaterThan(0);
  });
});

test.describe('Tool - XML to JSON', () => {
  test('shows exact JSON fields and rejects invalid XML', async ({ page }) => {
    await page.goto('/xml-to-json');
    const input = page.getByTestId('input');
    await input.fill('<root code="A"><id>7</id><tag>ok</tag></root>');

    await expectCodeOutput(
      page,
      '{\n  "root": {\n    "_attributes": {\n      "code": "A"\n    },\n    "id": {\n      "_text": "7"\n    },\n    "tag": {\n      "_text": "ok"\n    }\n  }\n}',
    );

    await input.fill('not XML');
    await expect(page.getByText('Provided XML is not valid.', { exact: true })).toBeVisible();
    await expectCodeOutput(page, '');
  });
});

test.describe('Tool - XPath tester', () => {
  test('evaluates string and number expressions and displays an invalid-expression error', async ({ page }) => {
    await page.goto('/xpath-tester');
    const expression = page.getByRole('textbox', { name: 'XPath Expression', exact: true });
    const xml = page.getByRole('textbox', { name: 'XML', exact: true });
    const results = page.locator('.c-card').filter({ hasText: 'Result(s)' }).getByRole('listitem');

    await expression.fill('string(/library/book/title)');
    await xml.fill('<library><book><title>Ada</title><chapter>A</chapter><chapter>B</chapter></book></library>');
    await expect(results).toHaveText(['Ada']);

    await expression.fill('count(/library/book/chapter)');
    await expect(results).toHaveText(['2']);

    await expression.fill('//*[');
    await expect
      .poll(async () => (await results.first().innerText()).trim().toLowerCase())
      .toContain('error');
  });
});

test.describe('Tool - XSLT tester', () => {
  test('shows transformed XML with and without output formatting', async ({ page }) => {
    await page.goto('/xslt-tester');
    const xslt = page.getByRole('textbox', { name: 'XLST', exact: true });
    const xml = page.getByRole('textbox', { name: 'XML', exact: true });
    const output = page.locator('.code-block__editor .cm-content');
    const stylesheet =
      '<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"><xsl:template match="/"><result><title><xsl:value-of select="/catalog/title"/></title><count><xsl:value-of select="count(/catalog/item)"/></count></result></xsl:template></xsl:stylesheet>';

    await xslt.fill(stylesheet);
    await xml.fill('<catalog><title>Red</title><item/><item/></catalog>');
    await expect.poll(async () => (await output.innerText()).trim()).toBe(
      '<result><title>Red</title><count>2</count></result>',
    );

    await page.getByRole('checkbox', { name: 'Format XML Output?', exact: true }).click();
    await expect.poll(async () => (await output.innerText()).trim()).toBe(
      '<result>\n    <title>\n        Red\n    </title>\n    <count>\n        2\n    </count>\n</result>',
    );
  });
});

test.describe('Tool - JSON to XML', () => {
  test('shows the exact nested XML and a clear JSON validation error', async ({ page }) => {
    await page.goto('/json-to-xml');
    const input = page.getByRole('textbox', { name: 'Your JSON content', exact: true });
    const knownJson = JSON.stringify({
      catalog: {
        _attributes: { code: 'A' },
        title: { _text: 'Red' },
        item: [{ _text: 'one' }, { _text: 'two' }],
      },
    });
    await input.fill(knownJson);

    await expectCodeOutput(page, '<catalog code="A"><title>Red</title><item>one</item><item>two</item></catalog>');

    await input.fill('not JSON');
    await expect(page.getByText('Provided JSON is not valid.', { exact: true })).toBeVisible();
    await expectCodeOutput(page, '');
  });
});

test.describe('Tool - XPath cheatsheet', () => {
  test('shows an exact XPath 1.0 example from the reference', async ({ page }) => {
    await page.goto('/xpath-memo');

    const example = page.locator('pre code').filter({ hasText: '//p[2]' });
    await expect(example).toBeVisible();
    await expect(example).toContainText('//p[2]');
  });
});

test.describe('Tool - CSS XPath converter', () => {
  test('converts both selector directions to exact visible output', async ({ page }) => {
    await page.goto('/css-xpath-converter');
    const cssInput = page.getByRole('textbox', { name: 'CSS selector to convert', exact: true });
    const xpathOutput = page.getByRole('textbox', { name: 'XPath expression', exact: true });
    const xpathInput = page.getByRole('textbox', { name: 'XPath expression to convert', exact: true });
    const cssOutput = page.getByRole('textbox', { name: 'CSS Selector', exact: true });

    await cssInput.fill('div > p');
    await expect.poll(async () => xpathOutput.innerText()).toBe('//div/p');

    await xpathInput.fill('//div/p');
    await expect.poll(async () => cssOutput.innerText()).toBe('div > p');

    await xpathInput.fill('//*[');
    await expect.poll(async () => cssOutput.innerText()).toMatch(/error/i);

    const xpathCopy = page.getByRole('button', { name: 'Copy to clipboard: XPath expression', exact: true });
    const cssCopy = page.getByRole('button', { name: 'Copy to clipboard: CSS Selector', exact: true });
    await expect(xpathCopy).toBeVisible();
    await expect(cssCopy).toBeVisible();
    await expect(xpathOutput).toHaveAttribute('tabindex', '0');
    await expect(cssOutput).toHaveAttribute('tabindex', '0');
    await xpathCopy.focus();
    await page.keyboard.press('Tab');
    await expect(xpathOutput).toBeFocused();
  });
});
