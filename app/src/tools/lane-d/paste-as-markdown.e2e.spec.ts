import { type Locator, type Page, expect, test } from '@playwright/test';

const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: title }) }).first();

async function pasteInto(
  textarea: Locator,
  {
    plainText,
    html,
    uriList,
  }: {
    plainText?: string;
    html?: string;
    uriList?: string;
  },
) {
  await textarea.evaluate((element, payload) => {
    const field = element as HTMLTextAreaElement;
    field.focus();
    const transfer = new DataTransfer();
    if (payload.plainText !== undefined) {
      transfer.setData('text/plain', payload.plainText);
    }
    if (payload.html !== undefined) {
      transfer.setData('text/html', payload.html);
    }
    if (payload.uriList !== undefined) {
      transfer.setData('text/uri-list', payload.uriList);
    }
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: transfer });
    field.dispatchEvent(event);
  }, { plainText, html, uriList });
}

test.describe('Tool - Paste as Markdown', () => {
  test('pastes HTML tables, HTML links, selected-text URLs and image URLs as Markdown', async ({ page }) => {
    await page.goto('/paste-as-markdown');
    const toolCard = card(page, 'Paste in Markdown');
    await expect(toolCard.locator('li')).toHaveCount(4);
    const textarea = page.locator('textarea');

    await textarea.fill('Click docs now');
    await textarea.evaluate((element) => {
      const field = element as HTMLTextAreaElement;
      field.focus();
      field.setSelectionRange(6, 10);
    });
    await pasteInto(textarea, { plainText: 'https://example.com/docs' });
    await expect.poll(() => textarea.inputValue()).toBe('Click [docs](https://example.com/docs) now');

    await textarea.fill('');
    await pasteInto(textarea, {
      plainText: 'Example docs and Example site',
      html: '<a href="https://example.com/docs">Example docs</a> and <a href="https://example.com/home">Example site</a>',
    });
    await expect.poll(() => textarea.inputValue())
      .toBe('[Example docs](https://example.com/docs) and [Example site](https://example.com/home)');

    await textarea.fill('');
    await pasteInto(textarea, {
      plainText: 'Name\tValue\nA | B\t1\nC\t2',
      html: '<meta charset="utf-8"><table><tr><th>Name</th><th>Value</th></tr><tr><td>A | B</td><td>1</td></tr><tr><td>C</td><td>2</td></tr></table>',
    });
    await expect.poll(() => textarea.inputValue())
      .toBe('\nName | Value\n-- | --\nA \\| B | 1\nC | 2\n\n');

    await textarea.fill('');
    await pasteInto(textarea, { uriList: 'https://example.com/picture.png' });
    await expect.poll(() => textarea.inputValue()).toBe('\n![](https://example.com/picture.png)\n');

    await textarea.fill('');
    await pasteInto(textarea, {
      uriList: 'https://example.com/one.png\r\nhttps://example.com/two.jpg',
    });
    await expect.poll(() => textarea.inputValue())
      .toBe('\n![](https://example.com/one.png)\n\n![](https://example.com/two.jpg)\n');
  });
});