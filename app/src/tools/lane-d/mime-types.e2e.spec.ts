import { extensions as mimeTypeToExtensions, types as extensionToMimeType } from 'mime-types';
import { type Locator, type Page, expect, test } from '@playwright/test';

const card = (page: Page, heading: string) =>
  page.locator('.c-card').filter({ hasText: heading }).first();

async function choose(page: Page, select: Locator, search: string, option: string) {
  await select.locator('.c-select-input').click();
  const searchInput = select.locator('input.search-input');
  await expect(searchInput).toBeVisible();
  await searchInput.fill(search);
  const entry = page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toBeVisible();
  await entry.click();
  await expect(select.locator('.c-select-input')).toContainText(option);
}

test.describe('Tool - MIME types', () => {
  test('looks up every MIME type and extension option and renders the complete reference table', async ({ page }) => {
    await page.goto('/mime-types');

    const mimeCard = card(page, 'Mime type to extension');
    const extensionCard = card(page, 'File extension to mime type');

    await expect(mimeCard.locator('.placeholder')).toHaveText(
      'Select your mimetype here... (ex: application/pdf)',
    );
    await expect(extensionCard.locator('.placeholder')).toHaveText(
      'Select your file extension here... (ex: .pdf)',
    );

    const mimeSelect = mimeCard.locator('.c-select');
    const extensionSelect = extensionCard.locator('.c-select');

    await choose(page, mimeSelect, 'image/jpeg', 'image/jpeg');
    const expectedJpegExtensions = mimeTypeToExtensions['image/jpeg'];
    await expect.poll(async () => (await mimeCard.locator('.n-tag').allInnerTexts()).map(text => text.trim())).toEqual([
      'image/jpeg',
      ...expectedJpegExtensions.map(extension => `.${extension}`),
    ]);
    await expect(mimeCard).toContainText('Extensions of files with the image/jpeg mime-type:');

    await choose(page, mimeSelect, 'application/pdf', 'application/pdf');
    await expect.poll(async () => (await mimeCard.locator('.n-tag').allInnerTexts()).map(text => text.trim())).toEqual([
      'application/pdf',
      '.pdf',
    ]);

    await choose(page, extensionSelect, '.jpg', '.jpg');
    await expect.poll(async () => (await extensionCard.locator('.n-tag').allInnerTexts()).map(text => text.trim())).toEqual([
      'jpg',
      extensionToMimeType['jpg'],
    ]);
    await expect(extensionCard).toContainText('Mime type associated to the extension');
    await expect(extensionCard).toContainText('file extension:');

    await choose(page, extensionSelect, '.pdf', '.pdf');
    await expect.poll(async () => (await extensionCard.locator('.n-tag').allInnerTexts()).map(text => text.trim())).toEqual([
      'pdf',
      'application/pdf',
    ]);

    const expectedRows = Object.entries(mimeTypeToExtensions).map(([mimeType, extensions]) => ({
      mimeType,
      extensions: extensions.map(extension => `.${extension}`),
    }));
    const actualRows = await page.locator('tbody tr').evaluateAll(rows =>
      rows.map((row) => {
        const cells = Array.from(row.querySelectorAll('td'));
        return {
          mimeType: cells[0]?.textContent?.trim() ?? '',
          extensions: Array.from(cells[1]?.querySelectorAll('.n-tag') ?? []).map(tag => tag.textContent?.trim() ?? ''),
        };
      }),
    );
    expect(actualRows).toEqual(expectedRows);
  });
});