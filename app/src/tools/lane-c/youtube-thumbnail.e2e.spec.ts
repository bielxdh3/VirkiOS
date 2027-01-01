import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['youtube-thumbnail'].texts;

const VIDEO_ID = 'dQw4w9WgXcQ';
const QUALITIES = ['maxresdefault', 'sddefault', 'hqdefault', 'mqdefault', 'default'] as const;

test.describe('YouTube - youtube-thumbnail', () => {
  const input = (page: Page) => page.getByLabel(tool['label-youtube-url-or-video-id'], { exact: true });

  test('extracts the video ID from every supported URL shape and lists every thumbnail quality', async ({ page }) => {
    await page.goto('/youtube-thumbnail');
    const field = input(page);

    for (const value of [
      VIDEO_ID,
      `  ${VIDEO_ID}  `,
      `https://www.youtube.com/watch?v=${VIDEO_ID}&t=42s`,
      `https://youtu.be/${VIDEO_ID}?si=abc`,
      `https://www.youtube.com/shorts/${VIDEO_ID}`,
      `https://www.youtube.com/embed/${VIDEO_ID}`,
      `https://www.youtube.com/live/${VIDEO_ID}`,
      `https://www.youtube.com/v/${VIDEO_ID}`,
      `https://m.youtube.com/watch?v=${VIDEO_ID}`,
      `https://music.youtube.com/watch?v=${VIDEO_ID}`,
      `https://www.youtube-nocookie.com/embed/${VIDEO_ID}`,
    ]) {
      await field.fill(value);
      await expect(page.locator('code')).toHaveText(VIDEO_ID);
      await expect(page.locator('.c-alert')).toHaveCount(0);
    }

    for (const quality of QUALITIES) {
      const url = `https://i.ytimg.com/vi/${VIDEO_ID}/${quality}.jpg`;
      const card = page.locator('.c-card').filter({
        has: page.locator('.c-card-title').getByText(quality, { exact: true }),
      });
      await expect(card).toHaveCount(1);
      await expect(card.locator(`img[alt="${quality}"]`)).toHaveAttribute('src', url);
      await expect(card.getByRole('link', { name: tool['tag-open'], exact: true })).toHaveAttribute('href', url);
      const download = card.getByRole('link', { name: tool['tag-download'], exact: true });
      await expect(download).toHaveAttribute('href', url);
      await expect(download).toHaveAttribute('download', `${VIDEO_ID}-${quality}.jpg`);
    }
  });

  test('reports invalid URLs and clears the warning for empty input', async ({ page }) => {
    await page.goto('/youtube-thumbnail');
    const field = input(page);

    for (const value of [
      'not a video',
      'https://example.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/watch?v=short',
      'https://youtu.be/',
    ]) {
      await field.fill(value);
      await expect(page.locator('.c-alert')).toHaveText(tool['tag-invalid-url']);
      await expect(page.locator('code')).toHaveCount(0);
      await expect(page.locator('.c-card-title')).toHaveCount(0);
    }

    await field.fill('');
    await expect(page.locator('.c-alert')).toHaveCount(0);
    await expect(page.locator('code')).toHaveCount(0);
    await expect(page.locator('.c-card-title')).toHaveCount(0);
  });
});