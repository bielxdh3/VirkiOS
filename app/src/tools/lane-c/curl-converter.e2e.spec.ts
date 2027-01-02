import { expect, test } from '@playwright/test';

test('curl-converter: default Python output preserves exact GET and POST requests', async ({ page }) => {
  await page.goto('/curl-converter');

  const command = page.getByPlaceholder('Your curl command', { exact: true });
  const outputs = page.getByTestId('area-content');
  await expect(command).toHaveValue('curl --data "hello=world" example.com');
  await expect(outputs).toHaveCount(2);
  await expect(outputs.nth(0)).toHaveText(
    "import requests\n\ndata = {\n    'hello': 'world',\n}\n\nresponse = requests.post('http://example.com', data=data)",
  );
  await expect(outputs.nth(1)).toHaveText('');

  await command.fill('curl example.com');
  await expect(outputs.nth(0)).toHaveText("import requests\n\nresponse = requests.get('http://example.com')");
  await expect(outputs.nth(1)).toHaveText('');
});
