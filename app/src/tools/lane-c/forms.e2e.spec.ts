import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const area = (page: Page) => page.getByTestId('area-content').first();

async function shows(page: Page, expected: string) {
  await expect.poll(async () => (await area(page).innerText()).replace(/\r/g, '').trim()).toBe(expected);
}

test('mailto-generator: writes spaces as %20 and every field', async ({ page }) => {
  const tool = texts('mailto-generator');
  await page.goto('/mailto-generator');
  // The locale file writes "@" as the literal {'@'}.
  const field = (key: string) => page.getByPlaceholder(tool[key].replace("{'@'}", '@'), { exact: true });
  await field('placeholder-recipient-example-com').fill('a@example.com');
  await shows(page, 'mailto:a@example.com');
  await field('placeholder-email-subject').fill('Hello world');
  await field('placeholder-email-body').fill('1 + 1 & more\nbye');
  await field('placeholder-cc-example-com').fill('c@example.com');
  await field('placeholder-bcc-example-com').fill('b@example.com');
  await shows(page, 'mailto:a@example.com?subject=Hello%20world&body=1%20%2B%201%20%26%20more%0Abye&cc=c%40example.com&bcc=b%40example.com');
});

test('bimi-dns-generator: writes the record with and without a certificate', async ({ page }) => {
  const tool = texts('bimi-dns-generator');
  await page.goto('/bimi-dns-generator');
  const inputs = page.locator('.n-form input');
  await inputs.nth(0).fill('example.com');
  await inputs.nth(1).fill('https://example.com/logo.svg');
  await shows(page, 'default._bimi.example.com IN TXT "v=BIMI1; l=https://example.com/logo.svg"');
  await inputs.nth(2).fill('https://example.com/vmc.pem');
  await shows(page, 'default._bimi.example.com IN TXT "v=BIMI1; l=https://example.com/logo.svg; a=https://example.com/vmc.pem"');
  await expect(page.getByText(tool['title-generated-bimi-record'])).toBeVisible();
});

test('utm-url-generator: adds every parameter and reports an invalid address', async ({ page }) => {
  const tool = texts('utm-url-generator');
  await page.goto('/utm-url-generator');
  const field = (key: string) => page.getByPlaceholder(tool[`placeholder-put-your-${key}-here`]);
  const result = page.locator('.c-card').last();
  await field('website-url').fill('https://example.com/p');
  await field('utm-source').fill('news');
  await field('utm-medium').fill('email');
  await field('utm-campaign').fill('spring sale');
  const base = 'https://example.com/p?utm_source=news&utm_medium=email&utm_campaign=spring+sale';
  await expect(result).toHaveText(base);
  // The term does not depend on the content.
  await field('utm-term').fill('shoes');
  await expect(result).toHaveText(`${base}&utm_term=shoes`);
  await field('utm-content').fill('top');
  await expect(result).toHaveText(`${base}&utm_content=top&utm_term=shoes`);
  await field('website-url').fill('example');
  await expect(result).toHaveText('# invalid inputs');
  await expect(page.getByText(tool['message-invalid-url-string'])).toBeVisible();
});

test('url-text-fragment-maker: builds the fragment and rejects other addresses', async ({ page }) => {
  const tool = texts('url-text-fragment-maker');
  const parser = texts('url-parser');
  await page.goto('/url-text-fragment-maker');
  const field = (key: string) => page.getByPlaceholder(tool[key], { exact: true });
  const url = field('placeholder-base-url');
  await url.fill('https://example.com/p');
  await field('placeholder-start-search-es-comma-separated').fill('hello world');
  await shows(page, 'https://example.com/p#:~:text=hello%20world');
  await field('placeholder-stop-search-text').fill('end');
  await field('placeholder-prefix-search').fill('pre');
  await field('placeholder-suffix-search').fill('post');
  await shows(page, 'https://example.com/p#:~:text=pre-,hello%20world,end,-post');
  await field('placeholder-start-search-es-comma-separated').fill('a, b');
  await shows(page, 'https://example.com/p#:~:text=pre-,a,end,-post&text=b');
  await url.fill('example');
  await shows(page, `Error: ${parser['message-invalid-url']}`);
  await url.fill('ftp://example.com');
  await shows(page, `Error: ${parser['url-must-have-http-or-https-prefix']}`);
});

test('sql-parameters: fills named values, downloads them and reports a missing one', async ({ page }) => {
  const tool = texts('sql-parameters');
  await page.goto('/sql-parameters');
  const sql = page.locator('textarea').first();
  await sql.fill('SELECT * FROM t WHERE name = :name AND id = @id');
  const keys = page.getByPlaceholder(tool['placeholder-name-e-g-name-or-type']);
  const values = page.getByPlaceholder(tool['placeholder-value-e-g-alice-or-42-or-1-3']);
  await keys.first().fill('name');
  await values.first().fill('O\'Hara');
  await page.locator('.n-dynamic-input-item__action button').nth(1).click();
  await keys.nth(1).fill('id');
  await values.nth(1).fill('12345678901234567890');
  const generate = page.getByRole('button', { name: tool['tag-generate-sql'], exact: true });
  await generate.click();
  const expected = 'SELECT * FROM t WHERE name = \'O\'\'Hara\' AND id = 12345678901234567890';
  await shows(page, expected);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: en.textareaCopyable.download, exact: true }).last().click(),
  ]);
  expect(readFileSync(await file.path(), 'utf8')).toBe(expected);
  await sql.fill('SELECT :other');
  await generate.click();
  await expect(page.locator('.n-alert')).toContainText('Missing value for named parameter ":other"');
});

test('cookies-parser: lists each cookie and says when there is none', async ({ page }) => {
  const tool = texts('cookies-parser');
  await page.goto('/cookies-parser');
  const input = page.getByPlaceholder(tool['placeholder-enter-cookie-header']);
  const rows = page.locator('tbody tr');
  await expect(page.getByText(tool['tag-no-cookies-found'])).toBeVisible();
  await input.fill('Cookie: a=1; token=x%20y=z;rate=50%');
  await expect(rows).toHaveCount(3);
  await expect(rows.locator('td')).toHaveText(['a', '1', 'token', 'x y=z', 'rate', '50%']);
});

test('json-to-java: declares the classes, downloads them and reports invalid JSON', async ({ page }) => {
  const tool = texts('json-to-java');
  await page.goto('/json-to-java');
  await page.getByPlaceholder(tool['placeholder-custom-class-name']).fill('user');
  const json = page.getByPlaceholder(tool['placeholder-put-your-josn-string-here']);
  await json.fill('{"name":"x","age":1,"ok":true,"none":null,"tags":["a"],"pets":[{"id":2}]}');
  const expected = 'public class User {\n\tpublic String name;\n\tpublic Long age;\n\tpublic Boolean ok;\n\tpublic Object none;\n'
    + '\tpublic List<String> tags;\n\tpublic List<Pet> pets;\n}\npublic class Pet {\n\tpublic Long id;\n}';
  await expect.poll(async () => (await area(page).innerText()).replace(/\r/g, '').trim()).toBe(expected);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: en.textareaCopyable.download, exact: true }).last().click(),
  ]);
  expect(readFileSync(await file.path(), 'utf8').trim()).toBe(expected);
  await json.fill('{');
  await expect(page.getByText(tool['message-provided-json-is-not-valid'])).toBeVisible();
});

test('json-to-sql-insert: writes null as NULL and keeps quotes safe', async ({ page }) => {
  await page.goto('/json-to-sql-insert');
  await page.locator('textarea').first().fill('{"a":null,"b":"O\'Hara","c":1,"d":true}');
  await shows(page, 'INSERT INTO TableName (a, b, c, d) VALUES (NULL, \'O\'\'Hara\', 1, true);');
});

test('json-size-analyzer: drops the old analysis when the JSON turns invalid', async ({ page }) => {
  const tool = texts('json-size-analyzer');
  await page.goto('/json-size-analyzer');
  const analysis = page.getByText(tool['title-analysis'], { exact: true });
  await expect(analysis).toBeVisible();
  await page.locator('textarea').first().fill('{');
  await expect(page.getByText(tool['message-provided-json-is-not-valid'])).toBeVisible();
  await expect(analysis).toHaveCount(0);
});

test('json-to-java: types lists from every item, keeps fractions and downloads the exact output', async ({ page }) => {
  const tool = texts('json-to-java');
  await page.goto('/json-to-java');
  await page.getByPlaceholder(tool['placeholder-put-your-josn-string-here']).fill('{"prices":[1,2.5],"values":["a",2],"ratio":1.5,"ids":[1,null,2]}');
  const expected = 'public class Result {\n\tpublic List<Double> prices;\n\tpublic List<Object> values;\n\tpublic Double ratio;\n\tpublic List<Long> ids;\n}';
  await shows(page, expected);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: en.textareaCopyable.download, exact: true }).last().click(),
  ]);
  expect(readFileSync(await file.path(), 'utf8').trim()).toBe(expected);
});

test('json-to-java: builds one class from every object of a list and downloads it', async ({ page }) => {
  const tool = texts('json-to-java');
  await page.goto('/json-to-java');
  await page.getByPlaceholder(tool['placeholder-put-your-josn-string-here']).fill('{"items":[{"p":1},{"p":2.5,"q":["a"]},{"p":3,"q":[2]}]}');
  const expected = 'public class Result {\n\tpublic List<Item> items;\n}\npublic class Item {\n\tpublic Double p;\n\tpublic List<Object> q;\n}';
  await shows(page, expected);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: en.textareaCopyable.download, exact: true }).last().click(),
  ]);
  expect(readFileSync(await file.path(), 'utf8').trim()).toBe(expected);
});

test('citation-generator: respects the displayed Last, First author format for every style', async ({ page }) => {
  const tool = texts('citation-generator');
  await page.goto('/citation-generator');
  await page.getByPlaceholder(tool['placeholder-enter-author-name']).fill('Doe, John');
  await page.getByPlaceholder(tool['placeholder-e-g-introduction-to-vue-3']).fill('Title');
  await page.getByPlaceholder(tool['placeholder-e-g-o-reilly-media']).fill('Publisher');
  const year = page.locator('.n-form-item').filter({ hasText: tool['label-publication-year'] }).locator('input');
  await year.fill('2021');
  await year.press('Enter');
  await page.getByPlaceholder(tool['placeholder-e-g-https-example-com']).fill('https://example.com/link-to-article');

  const chooseStyle = async (option: string) => {
    await page.locator('.n-select').last().click();
    await page.locator('.n-base-select-option:visible').getByText(option, { exact: true }).click();
  };

  await shows(page, 'Doe, J. (2021). Title. Publisher. https://example.com/link-to-article');
  await chooseStyle(tool['label-mla']);
  await shows(page, 'Doe, John. (2021). "Title." Publisher. https://example.com/link-to-article');
  await chooseStyle(tool['label-vancouver']);
  await shows(page, 'Doe J. Title. Publisher; 2021. Available from: https://example.com/link-to-article');
});

async function fillCitationAuthors(page: Page, authors: string[]) {
  const tool = texts('citation-generator');
  const authorInputs = page.getByPlaceholder(tool['placeholder-enter-author-name']);
  await authorInputs.first().fill(authors[0]);
  const authorList = page.locator('.n-dynamic-input').first();
  for (let index = 1; index < authors.length; index++) {
    await authorList.getByRole('button').last().click();
    await authorInputs.nth(index).fill(authors[index]);
  }
  await page.getByPlaceholder(tool['placeholder-e-g-introduction-to-vue-3']).fill('Title');
  await page.getByPlaceholder(tool['placeholder-e-g-o-reilly-media']).fill('Publisher');
  const year = page.locator('.n-form-item').filter({ hasText: tool['label-publication-year'] }).locator('input');
  await year.fill('2021');
  await year.press('Enter');
  await page.getByPlaceholder(tool['placeholder-e-g-https-example-com']).fill('https://example.com/link-to-article');
}

test('citation-generator: MLA names two authors with the conjunction', async ({ page }) => {
  const tool = texts('citation-generator');
  await page.goto('/citation-generator');
  await fillCitationAuthors(page, ['Doe, John', 'Roe, Jane']);
  await page.locator('.n-select').last().click();
  await page.locator('.n-base-select-option:visible').getByText(tool['label-mla'], { exact: true }).click();
  await shows(page, 'Doe, John, and Jane Roe. (2021). "Title." Publisher. https://example.com/link-to-article');
});

test('citation-generator: MLA shortens three or more authors after the first', async ({ page }) => {
  const tool = texts('citation-generator');
  await page.goto('/citation-generator');
  await fillCitationAuthors(page, ['Doe, John', 'Roe, Jane', 'Smith, Sam']);
  await page.locator('.n-select').last().click();
  await page.locator('.n-base-select-option:visible').getByText(tool['label-mla'], { exact: true }).click();
  await shows(page, 'Doe, John, et al. (2021). "Title." Publisher. https://example.com/link-to-article');
});

test('citation-generator: APA does not add an initial for an organization author', async ({ page }) => {
  await page.goto('/citation-generator');
  await fillCitationAuthors(page, ['UNESCO']);
  await shows(page, 'UNESCO. (2021). Title. Publisher. https://example.com/link-to-article');
});

test('citation-generator: MLA keeps an organization author as one name', async ({ page }) => {
  const tool = texts('citation-generator');
  await page.goto('/citation-generator');
  await fillCitationAuthors(page, ['UNESCO']);
  await page.locator('.n-select').last().click();
  await page.locator('.n-base-select-option:visible').getByText(tool['label-mla'], { exact: true }).click();
  await shows(page, 'UNESCO. (2021). "Title." Publisher. https://example.com/link-to-article');
});

test('citation-generator: APA does not duplicate the period in an organization author', async ({ page }) => {
  await page.goto('/citation-generator');
  await fillCitationAuthors(page, ['Acme Inc.']);
  await shows(page, 'Acme Inc. (2021). Title. Publisher. https://example.com/link-to-article');
});

test('citation-generator: MLA preserves initials without a duplicate terminal period', async ({ page }) => {
  const tool = texts('citation-generator');
  await page.goto('/citation-generator');
  await fillCitationAuthors(page, ['Tolkien, J. R. R.']);
  await page.locator('.n-select').last().click();
  await page.locator('.n-base-select-option:visible').getByText(tool['label-mla'], { exact: true }).click();
  await shows(page, 'Tolkien, J. R. R. (2021). "Title." Publisher. https://example.com/link-to-article');
});

test('citation-generator: MLA does not duplicate a period in an organization author', async ({ page }) => {
  const tool = texts('citation-generator');
  await page.goto('/citation-generator');
  await fillCitationAuthors(page, ['Acme Inc.']);
  await page.locator('.n-select').last().click();
  await page.locator('.n-base-select-option:visible').getByText(tool['label-mla'], { exact: true }).click();
  await shows(page, 'Acme Inc. (2021). "Title." Publisher. https://example.com/link-to-article');
});

test('citation-generator: does not duplicate periods in APA title or publisher', async ({ page }) => {
  const tool = texts('citation-generator');
  await page.goto('/citation-generator');
  await fillCitationAuthors(page, ['Doe, John']);
  await page.getByPlaceholder(tool['placeholder-e-g-introduction-to-vue-3']).fill('Title.');
  await page.getByPlaceholder(tool['placeholder-e-g-o-reilly-media']).fill('Acme Inc.');
  await shows(page, 'Doe, J. (2021). Title. Acme Inc. https://example.com/link-to-article');
});

test('citation-generator: does not duplicate a period in MLA publisher', async ({ page }) => {
  const tool = texts('citation-generator');
  await page.goto('/citation-generator');
  await fillCitationAuthors(page, ['Doe, John']);
  await page.getByPlaceholder(tool['placeholder-e-g-o-reilly-media']).fill('Acme Inc.');
  await page.locator('.n-select').last().click();
  await page.locator('.n-base-select-option:visible').getByText(tool['label-mla'], { exact: true }).click();
  await shows(page, 'Doe, John. (2021). "Title." Acme Inc. https://example.com/link-to-article');
});

test('citation-generator: MLA and Vancouver do not duplicate periods in organization authors or titles', async ({ page }) => {
  const tool = texts('citation-generator');
  await page.goto('/citation-generator');
  await fillCitationAuthors(page, ['Acme Inc.']);
  await page.getByPlaceholder(tool['placeholder-e-g-introduction-to-vue-3']).fill('Title.');

  const chooseStyle = async (option: string) => {
    await page.locator('.n-select').last().click();
    await page.locator('.n-base-select-option:visible').getByText(option, { exact: true }).click();
  };

  await chooseStyle(tool['label-mla']);
  await shows(page, 'Acme Inc. (2021). "Title." Publisher. https://example.com/link-to-article');
  await chooseStyle(tool['label-vancouver']);
  await shows(page, 'Acme Inc. Title. Publisher; 2021. Available from: https://example.com/link-to-article');
});

test('citation-generator: explains missing required citation fields', async ({ page }) => {
  await page.goto('/citation-generator');
  await shows(page, '### Please fill Title, Publisher, Year and authors');
});
