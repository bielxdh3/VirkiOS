import { expect, test } from '@playwright/test';

test('css-js-prettify-minify: exact formatting and minification for CSS and JavaScript', async ({ page }) => {
  await page.goto('/css-js-prettify-minify');

  const inputs = page.locator('.tool-content .n-form-item').filter({ hasText: 'Your code' }).locator('textarea');
  await expect(inputs).toHaveCount(2);
  const outputs = page.getByTestId('area-content');
  await expect(outputs).toHaveCount(2);

  const javascript = 'const answer={value:42};';
  await inputs.nth(0).fill(javascript);
  await inputs.nth(1).fill(javascript);
  await expect(outputs.nth(0)).toHaveText('const answer = {\n  value: 42\n};');
  await expect(outputs.nth(1)).toHaveText('const answer={value:42};');

  const language = page.locator('.tool-content .c-select-input').first();
  await language.click();
  await page.locator('.c-select-dropdown-option:visible').getByText('CSS', { exact: true }).click();

  const css = 'body{color:red;}';
  await inputs.nth(0).fill(css);
  await inputs.nth(1).fill(css);
  await expect(outputs.nth(0)).toHaveText('body {\n  color: red;\n}');
  await expect(outputs.nth(1)).toHaveText('body{color:red}');

  await page.getByPlaceholder('2', { exact: true }).fill('4');
  await expect(outputs.nth(0)).toHaveText('body {\n    color: red;\n}');
});
