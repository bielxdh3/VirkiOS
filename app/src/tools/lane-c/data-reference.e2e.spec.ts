import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const tableInputs = (page: Page) => page.locator('tbody tr input');
const inputValues = (page: Page) =>
  tableInputs(page).evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value));
const rowInputValues = (page: Page) =>
  page.locator('tbody tr').evaluateAll(trs =>
    trs.map(tr => [...tr.querySelectorAll('input')].map(input => (input as HTMLInputElement).value)),
  );

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

async function setLimit(page: Page, label: string, value: string) {
  const input = formItem(page, label).locator('input');
  await input.fill(value);
  await input.press('Enter');
  await input.blur();
}

test.describe('Data - isbn-validator-and-parser', () => {
  const tool = texts('isbn-validator-and-parser');
  const input = (page: Page) =>
    page.getByPlaceholder(tool['placeholder-enter-an-isbn-to-check-for-validity']);

  test('shows exact infos for ISBN-13 and ISBN-10 input, and a clear error for non-ISBN text', async ({ page }) => {
    await page.goto('/isbn-validator-and-parser');

    await input(page).fill('9784873113364');
    const info = page.locator('[data-test-id="isbn-info"] .c-key-value-list__value');
    await expect(info).toHaveText([
      'Yes',
      'Japan',
      '9784873113364',
      '978-4-87311-336-4',
      '4873113369',
      '4-87311-336-9',
    ]);
    await expect(page.locator('.n-alert')).toHaveCount(0);

    await input(page).fill('1-933988-03-7');
    await expect(info).toHaveText([
      'Yes',
      'English language',
      '9781933988030',
      '978-1-933988-03-0',
      '1933988037',
      '1-933988-03-7',
    ]);

    await input(page).fill('not an isbn');
    await expect(page.locator('.n-alert')).toContainText(tool['tag-invalid-isbn']);
    await expect(page.locator('.n-alert')).not.toContainText(tool['label-probably-correct']);
    await expect(page.locator('[data-test-id="isbn-info"]')).toHaveCount(0);

    await input(page).fill('978-1-0906-4852-4');
    await expect(page.locator('.n-alert')).toContainText(tool['tag-invalid-isbn']);
    const probablyCorrect = page.locator('.n-alert .c-input-text').filter({ hasText: tool['label-probably-correct'] });
    await expect(probablyCorrect.locator('input')).toHaveValue('978-1-0906-4852-5');
    const auditCard = page.locator('.c-card').filter({ hasText: tool['title-isbn-audit-infos'] }).first();
    await expect(auditCard.locator('.c-key-value-list__key')).toHaveText([
      "Found a matching group and publisher range, but the checksum didn't match. Could the checksum be wrong? (English language)",
      'Checksum hints different prefix (France)',
    ]);
    await expect(auditCard.locator('.c-key-value-list__value')).toHaveText([
      '978-1-0906-4852-5 / 1-0906-4852-9',
      '979-10-90648-52-4',
    ]);
    await expect(auditCard).not.toContainText('[object Object]');
  });
});

test.describe('Data - iso-3166-searcher', () => {
  const tool = texts('iso-3166-searcher');
  const search = (page: Page) =>
    page.getByPlaceholder(tool['placeholder-search-countries-by-name-iso2-iso3']);

  test('finds exact country fields, caps results, and reports no matches', async ({ page }) => {
    await page.goto('/iso-3166-searcher');
    await search(page).fill('Luxembourg');
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(1);
    await expect.poll(() => inputValues(page)).toEqual([
      'LU',
      'LUX',
      'Luxembourg',
      'The Grand Duchy of Luxembourg',
      '.lu',
      '🇱🇺',
      '442',
      'EU',
      '406',
      '497538',
      '2586',
      'Europe/Luxembourg',
      'EUR / Euro',
      'L-#### / ^(?:L-)?\\d{4}$',
      '+352',
      'Germany, Belgium, France',
      'lb (Luxembourgish), de (German), fr (French)',
      'lb (Luxembourgish), de-LU, fr-LU',
    ]);

    await search(page).fill('United');
    await expect.poll(async () => await rows.count()).toBeGreaterThan(1);
    await setLimit(page, tool['label-max-results'], '1');
    await expect(rows).toHaveCount(1);
    await search(page).fill('United States of America');
    await expect(rows).toHaveCount(1);
    await expect.poll(async () => (await inputValues(page)).slice(0, 4)).toEqual([
      'US',
      'USA',
      'United States of America',
      'The United States of America',
    ]);

    await search(page).fill('zzzznotacountry');
    await expect(page.getByText(tool['tag-no-results'], { exact: true })).toBeVisible();
    await expect(rows).toHaveCount(0);
  });
});

test.describe('Data - iso-639-searcher', () => {
  const tool = texts('iso-639-searcher');
  const search = (page: Page) =>
    page.getByPlaceholder(
      tool['placeholder-search-iso-639-language-code-by-iso-1-iso-2t-2b-iso-3-name'],
    );

  test('finds exact language fields by name and code, caps results, and reports no matches', async ({ page }) => {
    await page.goto('/iso-639-searcher');
    await search(page).fill('French');
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(1);
    await expect.poll(() => inputValues(page)).toEqual(['fr', 'fre', 'fra', 'fra', 'French', 'Français']);

    await search(page).fill('ger');
    await expect(rows).toHaveCount(1);
    await expect.poll(() => inputValues(page)).toEqual(['de', 'ger', 'deu', 'deu', 'German', 'Deutsch']);

    await search(page).fill('a');
    await expect.poll(async () => await rows.count()).toBeGreaterThan(1);
    await setLimit(page, tool['label-max-results'], '1');
    await expect(rows).toHaveCount(1);

    await search(page).fill('zzzznotalanguage');
    await expect(page.getByText(tool['tag-no-results'], { exact: true })).toBeVisible();
    await expect(rows).toHaveCount(0);
  });
});

test.describe('Data - ies-lighting-guidelines', () => {
  const tool = texts('ies-lighting-guidelines');
  const search = (page: Page) =>
    page.getByPlaceholder(
      tool['placeholder-search-ies-recommendation-by-industry-or-application'],
    );

  test('shows exact IES rows for a unique application and three welding matches', async ({ page }) => {
    await page.goto('/ies-lighting-guidelines');
    await expect(page.getByText(tool['tag-no-results'], { exact: true })).toHaveCount(0);

    await search(page).fill('Drilling, riveting, screw fastening');
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(1);
    await expect.poll(() => inputValues(page)).toEqual([
      'Airplane Manufacturing',
      'Drilling, riveting, screw fastening',
      '75',
      'High Bay',
    ]);

    await search(page).fill('Welding');
    await expect.poll(async () => (await rowInputValues(page)).map(row => row.join('|')).sort()).toEqual([
      'Airplane Manufacturing|Welding|50|High Bay',
      'Printing|Welding|50|High Bay/Flood',
      'Welding|General|20-50|High Bay/Flood',
    ]);

    await search(page).fill('zzzznotalightingapplication');
    await expect(page.getByText(tool['tag-no-results'], { exact: true })).toBeVisible();
    await expect(rows).toHaveCount(0);
  });
});

test.describe('Data - unicode-search', () => {
  const tool = texts('unicode-search');
  const search = (page: Page) =>
    page.getByPlaceholder(tool['placeholder-search-unicode-by-name-e-g-zero-width-or-code-point']);

  test('finds exact Unicode character rows from notation, raw character, and max-result limiting', async ({ page }) => {
    await page.goto('/unicode-search');
    const rows = page.locator('tbody tr');
    const grinning = [
      'U+1F600',
      '😀',
      '\\xF0\\x9F\\x98\\x80',
      'Other_Symbol',
      '&#x1F600;',
      '&#128512;',
      'GRINNING FACE (U+1F600)',
    ];

    await search(page).fill('U+1F600');
    await expect(rows).toHaveCount(1);
    await expect.poll(() => inputValues(page)).toEqual(grinning);

    await search(page).fill('');
    await expect(rows).toHaveCount(0);
    await search(page).fill('😀');
    await expect(rows).toHaveCount(1);
    await expect.poll(() => inputValues(page)).toEqual(grinning);

    await search(page).fill('face');
    await expect.poll(async () => await rows.count()).toBeGreaterThan(1);
    await setLimit(page, tool['label-max-results'], '1');
    await expect(rows).toHaveCount(1);
    await search(page).fill('0041');
    await expect(rows).toHaveCount(1);
    await expect.poll(() => inputValues(page)).toEqual([
      'U+0041',
      'A',
      '\\x41',
      'Uppercase_Letter',
      '&#x0041;',
      '&#65;',
      'LATIN CAPITAL LETTER A (U+0041)',
    ]);

    await search(page).fill('zzzznotunicode');
    await expect(page.getByText(tool['tag-no-results'], { exact: true })).toBeVisible();
    await expect(rows).toHaveCount(0);
  });
});

test.describe('Data - software-licence-compatibility', () => {
  const tool = texts('software-licence-compatibility');
  const firstLicense = (page: Page) =>
    page.getByPlaceholder(tool['placeholder-put-your-first-licence-spdx-licence']);
  const secondLicense = (page: Page) =>
    page.getByPlaceholder(tool['placeholder-put-your-second-licence-spdx-licence']);
  const field = (page: Page, label: string) => formItem(page, label);
  const inputField = (page: Page, label: string) => field(page, label).locator('input');
  const contentField = (page: Page, label: string) => field(page, label).getByTestId('area-content');

  test('checks compatibility pairs and reports an invalid SPDX licence', async ({ page }) => {
    await page.goto('/software-licence-compatibility');
    await expect(page.getByText(tool['tag-not-compatible'], { exact: true })).toBeVisible();

    await firstLicense(page).fill('MIT');
    await expect(page.getByText(tool['tag-compatible'], { exact: true })).toBeVisible();

    await secondLicense(page).fill('GPL-3.0');
    await expect(page.getByText(tool['tag-not-compatible'], { exact: true })).toBeVisible();

    await firstLicense(page).fill('GPL-3.0');
    await secondLicense(page).fill('GPL-2.0+');
    await expect(page.getByText(tool['tag-compatible'], { exact: true })).toBeVisible();

    await firstLicense(page).fill('NOT-A-LICENSE');
    await expect(page.locator('.n-alert')).toContainText('Unexpected `N` at offset 0');
    await expect(page.getByText(tool['tag-compatible'], { exact: true })).toHaveCount(0);
    await expect(page.getByText(tool['tag-not-compatible'], { exact: true })).toHaveCount(0);
  });

  test('shows exact MIT details, switches licence, and applies every permission, condition, and limitation filter', async ({ page }) => {
    await page.goto('/software-licence-compatibility');
    await expect(page.getByText('Applicable licences: 45', { exact: true })).toBeVisible();

    await expect(inputField(page, tool['label-id'])).toHaveValue('MIT');
    await expect(inputField(page, tool['label-title'])).toHaveValue('MIT License');
    await expect(contentField(page, tool['label-description'])).toHaveText(
      'A short and simple permissive license with conditions only requiring preservation of copyright and license notices. Licensed works, modifications, and larger works may be distributed under different terms and without source code.',
    );
    await expect(contentField(page, tool['label-how'])).toHaveText(
      'Create a text file (typically named LICENSE or LICENSE.txt) in the root of your source code and copy the text of the license into the file. Replace [year] with the current year and [fullname] with the name (or names) of the copyright holders.',
    );
    await expect(contentField(page, tool['label-used-by'])).toHaveText('Babel, .NET, Rails');
    await expect(contentField(page, tool['label-content'])).toContainText('MIT License');
    await expect(contentField(page, tool['label-content'])).toContainText(
      'Permission is hereby granted, free of charge, to any person obtaining a copy',
    );
    await expect(contentField(page, tool['label-content'])).toContainText('SOFTWARE.');

    const licenceSelect = page.locator('.n-select').filter({ hasText: 'MIT: MIT License' });
    await licenceSelect.click();
    await page.keyboard.type('Apache-2.0');
    await page.locator('.n-base-select-option:visible').getByText('Apache-2.0: Apache License 2.0', { exact: true }).click();
    await expect(inputField(page, tool['label-id'])).toHaveValue('Apache-2.0');
    await expect(inputField(page, tool['label-title'])).toHaveValue('Apache License 2.0');
    await expect(contentField(page, tool['label-used-by'])).toHaveText('Kubernetes, PDF.js, Swift');
    await expect(contentField(page, tool['label-content'])).toContainText('Apache License');
    const permissionsCard = page.locator('.n-card').filter({ hasText: tool['title-permissions'] }).first();
    await expect(permissionsCard).toContainText('patent-use');

    const filters: Array<[string, string, number]> = [
      [tool['label-allowed-permission-s'], 'patent-use', 21],
      [tool['label-disallowed-permission-s'], 'patent-use', 24],
      [tool['label-allowed-condition-s'], 'network-use-disclose', 5],
      [tool['label-disallowed-condition-s'], 'disclose-source', 26],
      [tool['label-allowed-limitation-s'], 'patent-use', 5],
      [tool['label-disallowed-limitation-s'], 'warranty', 2],
    ];

    for (const [label, option, count] of filters) {
      await page.goto('/software-licence-compatibility');
      const select = formItem(page, label).locator('.n-select');
      await select.click();
      await page.locator('.n-base-select-option:visible').getByText(option, { exact: true }).click();
      await expect(page.getByText(`Applicable licences: ${count}`, { exact: true })).toBeVisible();
    }
  });
});