import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page
    .locator('.n-form-item')
    .filter({ has: page.locator('.n-form-item-label').getByText(label, { exact: true }) });

const inputFor = (page: Page, label: string) => formItem(page, label).locator('input');

const LEFT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="red"/></svg>';
const RIGHT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="blue"/></svg>';
const REPLACED_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="3" height="2"><rect width="3" height="2" fill="green"/></svg>';

const dataUrl = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

async function blobText(page: Page, selector: string) {
  const source = await page.locator(selector).getAttribute('src');
  expect(source).toMatch(/^blob:/);
  return page.evaluate(async (url) => {
    const response = await fetch(url);
    return new TextDecoder().decode(await response.arrayBuffer());
  }, source!);
}

test.describe('Tool - Image comparer', () => {
  test('compares two image URLs, rejects missing URLs and replaces the viewer on a new comparison', async ({
    page,
  }) => {
    await page.goto('/image-comparer');
    await expect(page.locator('.image-compare')).toHaveCount(0);
    await expect(page.locator('.c-alert')).toHaveCount(0);

    await page.getByRole('button', { name: 'Compare', exact: true }).click();
    await expect(page.locator('.c-alert')).toHaveText('Enter both image URLs.');
    await expect(page.locator('.image-compare')).toHaveCount(0);

    await inputFor(page, 'Left Image URL:').fill(dataUrl(LEFT_SVG));
    await page.getByRole('button', { name: 'Compare', exact: true }).click();
    await expect(page.locator('.c-alert')).toHaveText('Enter both image URLs.');
    await expect(page.locator('.image-compare')).toHaveCount(0);

    await inputFor(page, 'Right Image URL:').fill(dataUrl(RIGHT_SVG));
    await page.getByRole('button', { name: 'Compare', exact: true }).click();
    await expect(page.locator('.c-alert')).toHaveCount(0);
    const viewer = page.locator('.image-compare.icv');
    await expect(viewer).toHaveCount(1);
    await expect(viewer).toHaveClass(/icv__icv--horizontal/);
    await expect(page.locator('.icv__img-a')).toHaveAttribute('src', dataUrl(LEFT_SVG));
    await expect(page.locator('.icv__img-b')).toHaveAttribute('src', dataUrl(RIGHT_SVG));
    await expect(page.locator('.icv__wrapper')).toHaveCount(1);
    await expect(page.locator('.icv__control')).toHaveCount(1);
    await expect(page.locator('.icv__circle')).toHaveCount(1);
    await expect(page.locator('.icv__control')).toHaveAttribute('style', /left: calc\(50% - 25px\)/);
    expect(
      await page.locator('.icv__control-line').first().evaluate((element) => getComputedStyle(element).backgroundColor),
    ).toBe('rgb(64, 158, 255)');

    await inputFor(page, 'Left Image URL:').fill(`  ${dataUrl(REPLACED_SVG)}  `);
    await page.getByRole('button', { name: 'Compare', exact: true }).click();
    await expect(page.locator('.image-compare')).toHaveCount(1);
    await expect(page.locator('.icv__img-a')).toHaveAttribute('src', dataUrl(REPLACED_SVG));
    await expect(page.locator('.icv__img-b')).toHaveAttribute('src', dataUrl(RIGHT_SVG));

    await inputFor(page, 'Right Image URL:').fill('   ');
    await page.getByRole('button', { name: 'Compare', exact: true }).click();
    await expect(page.locator('.c-alert')).toHaveText('Enter both image URLs.');
    await expect(page.locator('.image-compare')).toHaveCount(0);
  });

  test('compares uploaded images and preserves the exact uploaded bytes across replacements', async ({ page }) => {
    await page.goto('/image-comparer');
    await page.locator('.n-tabs-tab').filter({ hasText: 'Compare by Upload' }).click();

    const inputs = page.locator('input[type=file]');
    await expect(inputs).toHaveCount(2);

    await inputs.nth(0).setInputFiles({ name: 'left.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(LEFT_SVG) });
    await expect(page.locator('.image-compare')).toHaveCount(0);

    await inputs.nth(1).setInputFiles({ name: 'right.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(RIGHT_SVG) });
    await expect(page.locator('.image-compare.icv')).toHaveCount(1);
    await expect(page.locator('.c-alert')).toHaveCount(0);
    expect(await blobText(page, '.icv__img-a')).toBe(LEFT_SVG);
    expect(await blobText(page, '.icv__img-b')).toBe(RIGHT_SVG);

    await inputs.nth(0).setInputFiles({
      name: 'replaced.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(REPLACED_SVG),
    });
    await expect(page.locator('.image-compare')).toHaveCount(1);
    expect(await blobText(page, '.icv__img-a')).toBe(REPLACED_SVG);
    expect(await blobText(page, '.icv__img-b')).toBe(RIGHT_SVG);
  });
});
