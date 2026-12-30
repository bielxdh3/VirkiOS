import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = en.tools['color-wheel'].texts;

const paletteCases = [
  { label: 'label-monochromatic', colors: ['#ff6945', '#ff0000', '#ba1908'] },
  { label: 'label-complementary', colors: ['#ff0000', '#00ffff'] },
  { label: 'label-analogous', colors: ['#ff0000', '#ff0080', '#ff8000'] },
  { label: 'label-triad', colors: ['#ff0000', '#00ff00', '#0000ff'] },
  { label: 'label-split', colors: ['#ff0000', '#0080ff', '#00ff80'] },
  { label: 'label-compound', colors: ['#ff0000', '#ff8000', '#00ff80', '#00ffff'] },
  { label: 'label-tetradic', colors: ['#ff0000', '#ffff00', '#00ffff', '#0000ff'] },
  { label: 'label-square', colors: ['#ff0000', '#80ff00', '#00ffff', '#8000ff'] },
  { label: 'label-double-split', colors: ['#ff0000', '#0080ff', '#ff0080', '#ff8000', '#00ff80'] },
] as const;

test('color-wheel: every harmony shows its exact palette for red', async ({ page }) => {
  await page.goto('/color-wheel');
  await page.locator('.tool-content .n-color-picker').click();
  const pickerInput = page.locator('.n-color-picker-panel:visible input').last();
  await pickerInput.fill('#ff0000');
  await pickerInput.press('Enter');
  await page.keyboard.press('Escape');
  const paletteTypeTitle = page.getByText(texts['title-pick-a-palette-type'], { exact: true });
  await expect(paletteTypeTitle).toBeVisible();
  const paletteTitleBounds = await paletteTypeTitle.boundingBox();
  expect(paletteTitleBounds).not.toBeNull();
  await page.mouse.click(
    paletteTitleBounds!.x + paletteTitleBounds!.width / 2,
    paletteTitleBounds!.y + paletteTitleBounds!.height / 2,
  );
  await expect(page.locator('.n-color-picker-panel')).toBeHidden();

  const visibleColors = async () => {
    const swatches = await page.locator('.tool-content div[style*="background-color"]').allInnerTexts();
    return swatches.map((text) => text.trim()).filter((text) => /^#[0-9a-f]{6}$/i.test(text));
  };

  for (const palette of paletteCases) {
    await page.locator('.tool-content .n-radio').filter({ hasText: texts[palette.label] }).click();
    await expect.poll(visibleColors).toEqual([...palette.colors]);
  }
});
