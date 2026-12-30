import { expect, test } from '@playwright/test';

test('css-prettifier: compact CSS becomes the exact readable declaration', async ({ page }) => {
  await page.goto('/css-prettifier');

  const input = page.getByPlaceholder('Your CSS content...', { exact: true });
  await input.fill('h1{color:red;}');

  const output = page.getByTestId('area-content');
  await expect(output).toHaveText('h1 {\n  color: red;\n}');
});
