import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { type Page, expect, test } from '@playwright/test';

async function convert(page: Page, name: string, text: string) {
  await page.goto('/vcf-to-csv');
  await page.locator('[data-test="file-input"]').setInputFiles({ name, mimeType: 'text/vcard', buffer: Buffer.from(text) });
  await page.locator('[data-test="run"]').click();
}

test.describe('Tool - contacts (VCF) to CSV', () => {
  test('writes every field of each contact, joining repeated ones', async ({ page }) => {
    await convert(
      page,
      'contacts.vcf',
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'FN:Ana "Nina" Souza',
        'N:Souza;Ana;;;',
        'TEL;TYPE=CELL:+55 11 90000-0001',
        'tel;TYPE=HOME:+55 11 3000-0002',
        'EMAIL:ana@exam',
        ' ple.com',
        'ORG:Example Ltd;Sales',
        'END:VCARD',
        'BEGIN:VCARD',
        'FN:João',
        'END:VCARD',
      ].join('\r\n'),
    );

    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-test="download-one"]').click()]);
    expect(download.suggestedFilename()).toBe('contacts.csv');
    expect(await readFile((await download.path())!, 'utf8')).toBe(
      [
        '\uFEFFFull Name,Last Name,First Name,Phone,Email,Organization',
        '"Ana ""Nina"" Souza","Souza","Ana","+55 11 90000-0001; +55 11 3000-0002","ana@example.com","Example Ltd"',
        '"João","","","","",""',
      ].join('\n'),
    );
  });

  test('explains a file without contacts', async ({ page }) => {
    await convert(page, 'empty.vcf', 'nothing here');

    await expect(page.getByText('this file has no contact in vCard format.').first()).toBeVisible();
  });
});
