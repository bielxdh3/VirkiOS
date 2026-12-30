import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['card-picker'].texts;

test('card-picker: draws a single full deck and the exact contents of two joker decks', async ({ page }) => {
  await page.goto('/card-picker');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

  const numberInputs = page.locator('.tool-content .n-input-number input:visible');
  await expect(numberInputs).toHaveCount(2);
  const cardCount = numberInputs.nth(0);
  const packCount = numberInputs.nth(1);
  const jokers = page.getByRole('checkbox', { name: tool['tag-use-jokers'], exact: true });
  const picked = page.getByTestId('area-content');
  const images = page.locator('.tool-content .n-space img');

  await expect(jokers).toHaveAttribute('aria-checked', 'true');
  await jokers.click();
  await cardCount.fill('52');
  await cardCount.press('Enter');
  await page.getByRole('button', { name: tool['tag-refresh-deck'], exact: true }).click();

  await expect.poll(async () => (await picked.textContent())?.split(', ').length).toBe(52);
  const oneDeck = (await picked.textContent())?.split(', ') ?? [];
  expect(oneDeck).toHaveLength(52);
  expect(new Set(oneDeck).size).toBe(52);
  expect(oneDeck).not.toContain('joker');
  await expect(images).toHaveCount(52);

  await page.getByRole('button', { name: tool['tag-copy-deck'], exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(oneDeck.join(', '));

  await jokers.click();
  await packCount.fill('2');
  await packCount.press('Enter');
  await cardCount.fill('108');
  await cardCount.press('Enter');
  await page.getByRole('button', { name: tool['tag-refresh-deck'], exact: true }).click();

  await expect.poll(async () => (await picked.textContent())?.split(', ').length).toBe(108);
  const twoDecks = (await picked.textContent())?.split(', ') ?? [];
  expect(twoDecks).toHaveLength(108);
  expect(twoDecks).not.toContain('undefined');
  expect(twoDecks.filter((card) => card === 'joker')).toHaveLength(4);
  const counts = new Map<string, number>();
  for (const card of twoDecks) {
    if (card !== 'joker') {
      counts.set(card, (counts.get(card) ?? 0) + 1);
    }
  }
  expect(counts.size).toBe(52);
  expect([...counts.values()].every((count) => count === 2)).toBe(true);
  await expect(images).toHaveCount(108);
});
