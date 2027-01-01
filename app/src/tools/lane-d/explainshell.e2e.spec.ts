import { createServer } from 'node:http';
import { type AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character]!);
}

test.describe('Tool - Explain Shell command', () => {
  test('sends trimmed commands to a self-hosted server, validates input and clears stale output', async ({ page }) => {
    const requests: string[] = [];
    const server = createServer((request, response) => {
      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      if (url.pathname !== '/explain') {
        response.statusCode = 404;
        response.end('Not found');
        return;
      }
      const command = url.searchParams.get('cmd') ?? '';
      requests.push(command);
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      const escaped = escapeHtml(command);
      response.end(
        `<!doctype html><html><body><h1>Self-hosted Explain Shell</h1><div data-test-id="command">${escaped}</div></body></html>`,
      );
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      await page.route('**/tools-filter.json', route => route.fulfill({ json: {} }));
      await page.goto('/explainshell');
      const explain = page.getByRole('button', { name: 'Explain', exact: true });
      const commandInput = page
        .locator('.n-form-item')
        .filter({ has: page.getByText('Shell command:', { exact: true }) })
        .locator('input');
      await expect(page.getByText('Enter a shell command to explain', { exact: true })).toBeVisible();
      await expect(explain).toBeDisabled();

      await page.getByText('Explain Shell Configuration', { exact: true }).click();
      const urlInput = page.getByPlaceholder('Put your custom explainshell url here...', { exact: true });
      await expect(urlInput).toHaveValue('https://explainshell.com');
      await urlInput.fill(`${baseUrl}/`);

      await commandInput.fill('   ');
      await expect(page.getByText('Enter a non-empty shell command', { exact: true })).toBeVisible();
      await expect(explain).toBeDisabled();
      await expect(page.locator('iframe')).toHaveCount(0);

      await commandInput.fill('');
      await expect(page.getByText('Enter a non-empty shell command', { exact: true })).toHaveCount(0);

      await urlInput.fill('ftp://127.0.0.1');
      await expect(page.getByText('Explain Shell URL must start with http:// or https://', { exact: true })).toBeVisible();
      await commandInput.fill('ls -la');
      await expect(explain).toBeDisabled();

      await urlInput.fill(`${baseUrl}/`);
      await expect(page.getByText('Explain Shell URL must start with http:// or https://', { exact: true })).toHaveCount(0);
      await expect(explain).toBeEnabled();

      await commandInput.fill('  ls -la  ');
      await explain.click();
      const iframe = page.locator('iframe');
      await expect(iframe).toHaveAttribute('src', `${baseUrl}/explain?cmd=ls%20-la`);
      const frame = page.frameLocator('iframe');
      await expect(frame.locator('[data-test-id="command"]')).toHaveText('ls -la');
      await expect(frame.getByRole('heading', { name: 'Self-hosted Explain Shell', exact: true })).toBeVisible();
      expect(requests).toEqual(['ls -la']);

      const secondCommand = 'echo "hello world" | wc -l';
      await commandInput.fill(secondCommand);
      await expect(iframe).toHaveCount(0);
      await expect(explain).toBeEnabled();
      await explain.click();
      await expect(iframe).toHaveAttribute('src', `${baseUrl}/explain?cmd=${encodeURIComponent(secondCommand)}`);
      await expect(page.frameLocator('iframe').locator('[data-test-id="command"]')).toHaveText(secondCommand);
      expect(requests).toEqual(['ls -la', secondCommand]);

      await urlInput.fill('not a url');
      await expect(page.getByText('Explain Shell URL must start with http:// or https://', { exact: true })).toBeVisible();
      await expect(iframe).toHaveCount(0);
      await expect(explain).toBeDisabled();

      await urlInput.fill(`${baseUrl}///`);
      await expect(explain).toBeEnabled();
      await explain.click();
      await expect(iframe).toHaveAttribute('src', `${baseUrl}/explain?cmd=${encodeURIComponent(secondCommand)}`);
      await expect(page.frameLocator('iframe').locator('[data-test-id="command"]')).toHaveText(secondCommand);
      expect(requests).toEqual(['ls -la', secondCommand, secondCommand]);

      await commandInput.fill('');
      await expect(iframe).toHaveCount(0);
      await expect(explain).toBeDisabled();
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => {
        server.close(error => (error ? reject(error) : resolve()));
      });
    }
  });
});