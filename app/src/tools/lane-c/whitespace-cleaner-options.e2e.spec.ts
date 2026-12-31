import { type Page, expect, test } from '@playwright/test';

async function clean(page: Page, input: string) {
  await page.getByTestId('input').fill(input);
  return page.getByTestId('output');
}

test.describe('Text - whitespace-cleaner options', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/whitespace-cleaner');
  });

  test('toggles the default cleanup options with exact output', async ({ page }) => {
    await expect(await clean(page, '1\tone\n2\ttwo')).toHaveValue('one\ntwo');
    await page.getByTestId('option-stripLineNumbers').click();
    await expect(page.getByTestId('output')).toHaveValue('1\tone\n2\ttwo');

    await expect(await clean(page, 'a\u001B[31mred\u001B[0mz')).toHaveValue('aredz');
    await page.getByTestId('option-removeAnsi').click();
    await expect(page.getByTestId('output')).toHaveValue('a\u001B[31mred\u001B[0mz');

    await expect(await clean(page, '● a\n○ b')).toHaveValue('a\nb');
    await page.getByTestId('option-stripBulletMarkers').click();
    await expect(page.getByTestId('output')).toHaveValue('● a\n○ b');

    await expect(await clean(page, 'a\n│ b │')).toHaveValue('a\n  b');
    await page.getByTestId('option-stripBoxDrawing').click();
    await expect(page.getByTestId('output')).toHaveValue('a\n│ b │');

    await expect(await clean(page, 'a   \nb\t')).toHaveValue('a\nb');
    await page.getByTestId('option-trimTrailing').click();
    await expect(page.getByTestId('output')).toHaveValue('a   \nb\t');

    await expect(await clean(page, 'a\n\n\n\nb')).toHaveValue('a\n\nb');
    await page.getByTestId('option-collapseBlankLines').click();
    await expect(page.getByTestId('output')).toHaveValue('a\n\n\n\nb');

    await expect(await clean(page, '  a\n  b')).toHaveValue('a\nb');
    await page.getByTestId('option-normalizeIndent').click();
    await expect(page.getByTestId('output')).toHaveValue('  a\n  b');
  });

  test('enables diff markers, smart unwrap, and Markdown mode with exact output', async ({ page }) => {
    const diff = '@@ -1 +1 @@\n-old\n+new\n keep';
    await expect(await clean(page, diff)).toHaveValue(diff);
    await expect(page.getByTestId('option-removeDiffMarkers')).toHaveAttribute('aria-pressed', 'false');
    await page.getByTestId('option-removeDiffMarkers').click();
    await expect(page.getByTestId('output')).toHaveValue('new\nkeep');

    await expect(await clean(page, 'hello\nworld')).toHaveValue('hello\nworld');
    await expect(page.getByTestId('option-smartUnwrap')).toHaveAttribute('aria-pressed', 'false');
    await page.getByTestId('option-smartUnwrap').click();
    await expect(page.getByTestId('output')).toHaveValue('hello world');
    await page.getByTestId('option-smartUnwrap').click();
    await expect(page.getByTestId('output')).toHaveValue('hello\nworld');

    await expect(await clean(page, 'a\nb')).toHaveValue('a\nb');
    await expect(page.getByTestId('option-markdownMode')).toHaveAttribute('aria-pressed', 'false');
    await page.getByTestId('option-markdownMode').click();
    await expect(page.getByTestId('output')).toHaveValue('a b');
  });

  test('keeps the line-ending option on by default and persists toggling it off', async ({ page }) => {
    const chip = page.getByTestId('option-unifyLineEndings');
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed', 'false');
    await page.reload();
    await expect(chip).toHaveAttribute('aria-pressed', 'false');
  });

  test('reports output stats and line counts for known input', async ({ page }) => {
    await clean(page, 'a\n\n\n\nb');
    await expect(page.getByTestId('output-badge')).toHaveText('3 lines · 4 chars · −33%');
  });
});