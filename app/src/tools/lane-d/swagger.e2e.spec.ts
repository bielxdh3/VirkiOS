import { type Page, expect, test } from '@playwright/test';

test.describe('Tool - Swagger UI tester', () => {
  const manifestInput = (page: Page) =>
    page.getByPlaceholder('Paste your Swagger/OpenAPI JSON manifest here', { exact: true });
  const renderButton = (page: Page) => page.getByRole('button', { name: 'Render Swagger UI', exact: true });
  const alert = (page: Page) => page.locator('.c-alert');
  const swagger = (page: Page) => page.locator('.swagger-ui');

  async function render(page: Page, manifest: string) {
    await manifestInput(page).fill(manifest);
    await renderButton(page).click();
  }

  const json5Manifest = `{
    // JSON5 supports comments and unquoted keys.
    openapi: '3.0.3',
    info: { title: 'Pet Store API', version: '2.4.0', description: 'A sample pet catalogue.' },
    paths: {
      '/pets/{petId}': {
        get: {
          summary: 'Get a pet by id',
          parameters: [
            { name: 'petId', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            200: { description: 'The requested pet' },
          },
        },
      },
    },
  }`;

  const yamlManifest = `openapi: 3.0.3
info:
  title: Todo API
  version: 1.2.3
paths:
  /todos:
    post:
      summary: Create a todo
      responses:
        '201':
          description: Created
`;

  test('renders JSON5 and YAML manifests, expands operations and replaces the previous render', async ({ page }) => {
    await page.goto('/swagger-ui-tester');
    await expect(page.locator('summary')).toHaveText('Swagger Manifest:');
    await page.locator('summary').click();
    await expect(manifestInput(page)).toBeVisible();

    await render(page, json5Manifest);
    await expect(alert(page)).toHaveCount(0);
    const info = swagger(page).locator('.info');
    await expect(info).toContainText('Pet Store API');
    await expect(info).toContainText('2.4.0');
    await expect(info).toContainText('A sample pet catalogue.');
    await expect(swagger(page).locator('.opblock-summary')).toHaveCount(1);
    await expect(swagger(page).locator('.opblock-summary-method')).toHaveText(/get/i);
    await expect(swagger(page).locator('.opblock-summary-path')).toContainText('/pets/');
    await expect(swagger(page).locator('.opblock-summary-path')).toContainText('{petId}');
    await expect(swagger(page)).toContainText('Get a pet by id');

    await swagger(page).locator('.opblock-summary').click();
    const openBlock = swagger(page).locator('.opblock.is-open');
    await expect(openBlock).toBeVisible();
    await expect(openBlock).toContainText('petId');
    await expect(openBlock).toContainText('200');
    await expect(openBlock).toContainText('The requested pet');

    await render(page, yamlManifest);
    await expect(alert(page)).toHaveCount(0);
    await expect(swagger(page).locator('.info')).toContainText('Todo API');
    await expect(swagger(page).locator('.info')).toContainText('1.2.3');
    await expect(swagger(page).locator('.info')).not.toContainText('Pet Store API');
    await expect(swagger(page).locator('.opblock-summary')).toHaveCount(1);
    await expect(swagger(page).locator('.opblock-summary-method')).toHaveText(/post/i);
    await expect(swagger(page).locator('.opblock-summary-path')).toContainText('/todos');
    await expect(swagger(page)).toContainText('Create a todo');
    await expect(page.locator('.swagger-ui .info')).toHaveCount(1);
  });

  test('shows clear errors for empty, malformed and invalid manifests, then recovers with Swagger 2', async ({ page }) => {
    await page.goto('/swagger-ui-tester');
    await page.locator('summary').click();

    await render(page, '');
    await expect(alert(page)).toContainText('Manifest is empty.');
    await expect(swagger(page).locator('.info')).toHaveCount(0);

    await render(page, 'openapi: [\n  unclosed');
    await expect(alert(page)).toBeVisible();
    await expect(alert(page)).toContainText(/YAML|parse/i);
    await expect(swagger(page).locator('.info')).toHaveCount(0);

    await render(page, '{ info: { title: "No Version", version: "1.0.0" } }');
    await expect(alert(page)).toContainText('Manifest must include an openapi or swagger version.');
    await expect(swagger(page).locator('.info')).toHaveCount(0);

    await render(page, '[]');
    await expect(alert(page)).toContainText('Manifest must be a JSON or YAML object.');
    await expect(swagger(page).locator('.info')).toHaveCount(0);

    await render(page, json5Manifest);
    await expect(alert(page)).toHaveCount(0);
    await expect(swagger(page).locator('.info')).toContainText('Pet Store API');

    await render(page, '{ info: { title: "Still Invalid", version: "1.0.0" } }');
    await expect(alert(page)).toContainText('Manifest must include an openapi or swagger version.');
    await expect(swagger(page).locator('.info')).toHaveCount(0);
    await expect(swagger(page).locator('.opblock')).toHaveCount(0);

    await render(
      page,
      `swagger: '2.0'
info:
  title: Health API
  version: '1.0'
paths:
  /health:
    get:
      summary: Health probe
      responses:
        '200':
          description: OK
`,
    );
    await expect(alert(page)).toHaveCount(0);
    await expect(swagger(page).locator('.info')).toContainText('Health API');
    await expect(swagger(page).locator('.opblock-summary-method')).toHaveText(/get/i);
    await expect(swagger(page).locator('.opblock-summary-path')).toContainText('/health');
    await expect(swagger(page)).toContainText('Health probe');
  });
});