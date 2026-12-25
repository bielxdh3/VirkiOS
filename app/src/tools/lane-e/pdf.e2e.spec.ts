import { type Page, expect, test } from '@playwright/test';
import { download, file, pdfWithPages, readPdf, upload } from './helpers';

const pdfFile = (name: string, bytes: Uint8Array) => file(name, bytes, 'application/pdf');
const broken = () => file('broken.pdf', 'this is not a PDF', 'application/pdf');
const expectError = (page: Page) => expect(page.locator('.c-alert')).toContainText('An error occured processing');

test('pdf-extract keeps the requested pages, in order, under the typed name', async ({ page }) => {
  await page.goto('/pdf-extract');
  await upload(page, pdfFile('three.pdf', await pdfWithPages('Page one', 'Page two', 'Page three')));
  await page.getByLabel('Output file:').fill('picked.pdf');
  const run = page.getByRole('button', { name: 'Extract PDF pages' });
  for (const [range, pages] of [
    ['3,1', ['Page three', 'Page one']],
    ['2-z', ['Page two', 'Page three']],
  ] as const) {
    await page.getByLabel('Range:').fill(range);
    const result = await download(page, () => run.click());
    expect(result.name).toBe('picked.pdf');
    expect((await readPdf(result.bytes)).pages).toEqual(pages);
  }
  await page.getByLabel('Range:').fill('9');
  await run.click();
  await expectError(page);
});

test('pdf-extract rejects a file that is not a PDF', async ({ page }) => {
  await page.goto('/pdf-extract');
  await upload(page, broken());
  await page.getByLabel('Range:').fill('1');
  await page.getByRole('button', { name: 'Extract PDF pages' }).click();
  await expectError(page);
});

test('pdf-concat joins files by range and order under the typed name', async ({ page }) => {
  await page.goto('/pdf-concat');
  await upload(page, [
    pdfFile('a.pdf', await pdfWithPages('A one', 'A two')),
    pdfFile('b.pdf', await pdfWithPages('B one')),
  ]);
  await page.getByLabel('Output file:').fill('joined.pdf');
  const run = page.getByRole('button', { name: 'Concat PDFs' });
  const all = await download(page, () => run.click());
  expect(all.name).toBe('joined.pdf');
  expect((await readPdf(all.bytes)).pages).toEqual(['A one', 'A two', 'B one']);

  await page.getByLabel('Range:').first().fill('2');
  expect((await readPdf((await download(page, () => run.click())).bytes)).pages).toEqual(['A two', 'B one']);

  // Row actions are remove, up, down: move the second file up.
  await page.locator('.n-dynamic-input-item').nth(1).locator('button.n-button').nth(1).click();
  expect((await readPdf((await download(page, () => run.click())).bytes)).pages).toEqual(['B one', 'A two']);

  await page.locator('.n-dynamic-input-item').nth(0).locator('button.n-button').nth(0).click();
  expect((await readPdf((await download(page, () => run.click())).bytes)).pages).toEqual(['A two']);
});

test('pdf-concat rejects a file that is not a PDF', async ({ page }) => {
  await page.goto('/pdf-concat');
  await upload(page, [broken()]);
  await page.getByRole('button', { name: 'Concat PDFs' }).click();
  await expectError(page);
});

test('pdf-linearize writes a linearized PDF with the same pages', async ({ page }) => {
  await page.goto('/pdf-linearize');
  const source = await pdfWithPages('First', 'Second');
  const result = await download(page, async () => upload(page, pdfFile('web.pdf', source)));
  expect(result.name).toBe('linearized_web.pdf');
  expect(result.bytes.subarray(0, 1024).toString('latin1')).toContain('/Linearized');
  expect((await readPdf(result.bytes)).pages).toEqual(['First', 'Second']);
  await upload(page, broken());
  await expectError(page);
});

test('pdf-text-extractor extracts each page, merged or not', async ({ page }) => {
  await page.goto('/pdf-text-extractor');
  await upload(page, pdfFile('words.pdf', await pdfWithPages('Alpha', 'Beta')));
  const run = page.getByRole('button', { name: 'Extract text' });
  const output = async () => {
    const result = await download(page, () => page.getByRole('button', { name: 'Download', exact: true }).click());
    expect(result.name).toBe('output.txt');
    return result.bytes.toString('utf8');
  };
  await run.click();
  await expect(page.getByLabel('Total Pages:')).toHaveValue('2');
  await expect(page.getByLabel('File name:')).toHaveValue('words.pdf');
  expect(await output()).toBe('Alpha\nBeta');
  await page.getByRole('checkbox').click();
  await run.click();
  await expect.poll(output).toBe('Alpha Beta');

  await upload(page, broken());
  await run.click();
  await expect(page.locator('.c-alert')).toContainText('Invalid PDF');
});

// pdf.js permission bits.
const PRINT = 4;
const MODIFY = 8;
const COPY = 16;
const ANNOTATE = 32;
const FORMS = 256;
const ACCESSIBILITY = 512;
const ASSEMBLE = 1024;
const PRINT_HIGH = 2048;
const ALL = [PRINT, MODIFY, COPY, ANNOTATE, FORMS, ACCESSIBILITY, ASSEMBLE, PRINT_HIGH];
const without = (...bits: number[]) => ALL.filter(bit => !bits.includes(bit));

async function choose(page: Page, index: number, option: string) {
  await page.locator('.c-select-input').nth(index).click();
  await page.locator('.c-select').nth(index).getByText(option, { exact: true }).last().click();
}

test('pdf-encrypt applies both passwords, every restriction and every level', async ({ page }) => {
  await page.goto('/pdf-encrypt');
  await upload(page, pdfFile('plain.pdf', await pdfWithPages('Secret page')));
  const run = async () => {
    const result = await download(page, () => page.getByRole('button', { name: 'Encrypt PDF' }).click());
    expect(result.name).toBe('encrypted_plain.pdf');
    expect(result.bytes.toString('latin1')).toContain('/Encrypt');
    return result.bytes;
  };
  const passwords = page.locator('input[type="password"]');
  await passwords.nth(0).fill('owner-pass');
  await passwords.nth(1).fill('user-pass');
  const locked = await run();
  await expect(readPdf(locked)).rejects.toThrow(/password/i);
  await expect(readPdf(locked, 'wrong')).rejects.toThrow(/password/i);
  expect((await readPdf(locked, 'user-pass')).pages).toEqual(['Secret page']);
  expect((await readPdf(locked, 'owner-pass')).pages).toEqual(['Secret page']);

  await passwords.nth(1).fill('');
  const permissions = async () => (await readPdf(await run())).permissions;
  expect(await permissions()).toEqual(ALL);

  for (const [label, expected] of [
    // 128-bit AES always allows accessibility; the label says the restriction is usually ignored.
    ['Restrict accessibility (usually ignored)', ALL],
    ['Restrict commenting/filling form fields', without(ANNOTATE)],
    ['Restrict document assembly', without(ASSEMBLE)],
    ['Restrict text/graphic extraction', without(COPY)],
    ['Restrict filling form fields', without(FORMS)],
    ['Restrict other modifications', without(MODIFY)],
  ] as const) {
    const box = page.getByRole('checkbox', { name: label });
    await box.click();
    expect(await permissions(), label).toEqual(expected);
    await box.click();
  }

  await page.getByRole('checkbox', { name: 'Prevent encryption of metadata' }).click();
  expect((await run()).toString('latin1')).toContain('/EncryptMetadata false');
  await page.getByRole('checkbox', { name: 'Prevent encryption of metadata' }).click();

  for (const [label, expected] of [
    ['Allow no modifications', without(MODIFY, ANNOTATE, FORMS, ASSEMBLE)],
    ['Allow document assembly only', without(MODIFY, ANNOTATE, FORMS)],
    ['Allow document assembly only + filling in form fields and signing', without(MODIFY, ANNOTATE)],
    ['Allow document assembly only + filling in form fields and signing + commenting and modifying forms', without(MODIFY)],
    ['Allow full document modification', ALL],
  ] as const) {
    await choose(page, 0, label);
    expect(await permissions(), label).toEqual(expected);
  }

  for (const [label, expected] of [
    ['Disallow printing', without(PRINT, PRINT_HIGH)],
    ['Allow only low-resolution printing', without(PRINT_HIGH)],
    ['Allow full printing', ALL],
  ] as const) {
    await choose(page, 1, label);
    expect(await permissions(), label).toEqual(expected);
  }

  await upload(page, broken());
  await page.getByRole('button', { name: 'Encrypt PDF' }).click();
  await expectError(page);
});

test('pdf-unlock removes encryption only with the right password', async ({ page }) => {
  await page.goto('/pdf-encrypt');
  await upload(page, pdfFile('plain.pdf', await pdfWithPages('Locked words')));
  await page.locator('input[type="password"]').nth(0).fill('owner-pass');
  await page.locator('input[type="password"]').nth(1).fill('user-pass');
  const locked = (await download(page, () => page.getByRole('button', { name: 'Encrypt PDF' }).click())).bytes;
  await expect(readPdf(locked)).rejects.toThrow(/password/i);

  await page.goto('/pdf-unlock');
  await upload(page, pdfFile('locked.pdf', locked));
  await expectError(page);
  await page.getByRole('checkbox', { name: 'Password:' }).click();
  const password = page.locator('input[type="password"]');
  await password.fill('wrong');
  const run = page.getByRole('button', { name: 'Decrypt PDF' });
  await run.click();
  await expect(page.locator('pre')).toContainText('invalid password');
  await password.fill('user-pass');
  const result = await download(page, () => run.click());
  expect(result.name).toBe('decrypted_locked.pdf');
  expect(result.bytes.toString('latin1')).not.toContain('/Encrypt');
  expect((await readPdf(result.bytes)).pages).toEqual(['Locked words']);

  await upload(page, broken());
  await expectError(page);
});
