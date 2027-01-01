import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';
import { parse, parseAllDocuments } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const area = (page: Page, nth = 0) => page.getByTestId('area-content').nth(nth);

async function replaceMonacoText(page: Page, value: string, index = 0) {
  const editor = page.locator('.monaco-editor').nth(index);
  await expect(editor.locator('.view-lines')).toBeVisible();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate((text) => navigator.clipboard.writeText(text), value);
  await editor.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+V');
  await expect
    .poll(async () => {
      await page.evaluate((sentinel) => navigator.clipboard.writeText(sentinel), `${value} [stale clipboard]`);
      await editor.click();
      await page.keyboard.press('Control+A');
      await page.keyboard.press('Control+C');
      return (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n?/g, '\n');
    })
    .toBe(value);
}

async function outputText(page: Page, nth = 0) {
  return (await area(page, nth).innerText()).replace(/\u00a0/g, ' ').replace(/\r/g, '').trim();
}

async function choose(page: Page, option: string, nth = 0) {
  await page.locator('.tool-content .c-select-input').nth(nth).click();
  await page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true }).click();
}

async function chooseNative(page: Page, option: string, nth = 0) {
  await page.locator('.tool-content .n-select:visible').nth(nth).click();
  await page.locator('.n-base-select-option:visible').getByText(option, { exact: true }).click();
}

async function addTag(page: Page, index: number, value: string) {
  const group = page.locator('.tool-content .n-dynamic-tags').nth(index);
  await group.locator('.n-button').click();
  const input = group.locator('input');
  await expect(input).toHaveCount(1);
  await input.fill(value);
  await input.press('Enter');
  await expect(group).toContainText(value);
}

async function downloadedText(page: Page, buttonName: string) {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: buttonName, exact: true }).click();
  const download = await downloadPromise;
  return { filename: download.suggestedFilename(), content: await readFile((await download.path())!, 'utf8') };
}

test('docker-compose-converter: converts every format, expands ports and volumes and downloads YAML', async ({ page }) => {
  const tool = texts('docker-compose-converter');
  await page.goto('/docker-compose-converter');
  const v1Compose = 'nginx:\n  image: nginx:1.25\n  ports:\n    - "8080:80"\n  volumes:\n    - /host/data:/data\n    - named:/var/lib/data\n';
  const v2Compose = "version: '2.4'\nservices:\n  web:\n    image: nginx:1.25\n    ports:\n      - '8080:80'\n";
  const v3Compose =
    "version: '3.3'\nservices:\n  web:\n    image: nginx:1.25\n    deploy:\n      resources:\n        limits:\n          cpus: '0.50'\n          memory: 512M\n";

  await replaceMonacoText(page, v1Compose);
  await expect.poll(async () => parse(await outputText(page))).toMatchObject({
    services: { nginx: { image: 'nginx:1.25', ports: ['8080:80'], volumes: ['/host/data:/data', 'named:/var/lib/data'] } },
  });
  expect(parse(await outputText(page)).version).toBeUndefined();

  await choose(page, tool['label-v1-to-v2-2-x']);
  await expect.poll(async () => parse(await outputText(page))).toMatchObject({
    version: '2.4',
    services: { nginx: { image: 'nginx:1.25' } },
  });

  await choose(page, tool['label-v1-to-v2-3-x']);
  await expect.poll(async () => parse(await outputText(page))).toMatchObject({
    version: '3',
    services: { nginx: { image: 'nginx:1.25' } },
  });

  await replaceMonacoText(page, v2Compose);
  await choose(page, tool['label-v2-2-x-to-3-x']);
  await expect.poll(async () => parse(await outputText(page))).toMatchObject({
    version: '3',
    services: { web: { image: 'nginx:1.25', ports: ['8080:80'] } },
  });

  await replaceMonacoText(page, v3Compose);
  await choose(page, tool['label-v2-3-x-to-2-x']);
  await expect.poll(async () => {
    const result = parse(await outputText(page));
    return {
      version: result.version,
      image: result.services.web.image,
      memory: result.services.web.mem_limit,
      cpus: Number(result.services.web.cpus),
      hasDeploy: 'deploy' in result.services.web,
    };
  }).toEqual({ version: '2.4', image: 'nginx:1.25', memory: '512M', cpus: 0.5, hasDeploy: false });

  await replaceMonacoText(page, v1Compose);
  await choose(page, tool['label-to-commonspec']);
  await expect.poll(async () => parse(await outputText(page))).toMatchObject({
    services: { nginx: { ports: ['8080:80'], volumes: ['/host/data:/data', 'named:/var/lib/data'] } },
  });

  await page.getByRole('checkbox', { name: tool['tag-expand-ports'], exact: true }).check();
  await expect.poll(async () => parse(await outputText(page)).services.nginx.ports).toEqual([
    { target: 80, published: '8080', mode: 'ingress' },
  ]);

  await page.getByRole('checkbox', { name: tool['tag-expand-volumes'], exact: true }).check();
  await expect.poll(async () => parse(await outputText(page)).services.nginx.volumes).toEqual([
    { type: 'bind', source: '/host/data', target: '/data' },
    { type: 'volume', source: 'named', target: '/var/lib/data' },
  ]);

  const indent = page
    .locator('.n-form-item')
    .filter({ hasText: tool['label-indent-size'] })
    .locator('.n-input-number input');
  await indent.fill('2');
  await indent.press('Tab');
  await expect.poll(async () => outputText(page)).toContain('\n  nginx:');
  await indent.fill('8');
  await indent.press('Tab');
  await expect.poll(async () => outputText(page)).toContain('\n        nginx:');

  const download = await downloadedText(page, tool['tag-download-converted-docker-compose-yml']);
  expect(download.filename).toBe('docker-compose.yml');
  expect(parse(download.content)).toMatchObject({
    services: { nginx: { image: 'nginx:1.25', ports: [{ target: 80, published: '8080' }] } },
  });

  await replaceMonacoText(page, 'services: {}\n');
  await expect.poll(async () => outputText(page)).toBe('#see error messages');
  await expect(page.locator('.n-alert li').first()).toContainText(tool['message-invalid-docker-compose']);

  await replaceMonacoText(page, 'foo: bar: baz');
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toBeVisible();
  await expect.poll(async () => outputText(page)).toBe('#see error messages');
  await expect(page.locator('.n-alert li').first()).not.toBeEmpty();

  await replaceMonacoText(page, v1Compose);
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toHaveCount(0);
  await expect.poll(async () => parse(await outputText(page))).toMatchObject({
    services: { nginx: { image: 'nginx:1.25' } },
  });
});

test('docker-compose-to-docker-run: turns compose into docker run and exercises every option and error', async ({ page }) => {
  const tool = texts('docker-compose-to-docker-run-converter');
  await page.goto('/docker-compose-to-docker-run-converter');
  const compose = `version: '3.3'
services:
  web:
    image: nginx:1.25
    ports:
      - '8080:80'
    environment:
      - MODE=test
    volumes:
      - '/data:/usr/share/nginx/html:ro'
    restart: always
`;
  await replaceMonacoText(page, compose);
  await expect.poll(async () => outputText(page)).toContain('docker run');
  const initial = await outputText(page);
  expect(initial).toContain('-p 8080:80');
  expect(initial).toContain('-e MODE=test');
  expect(initial).toContain('-v /data:/usr/share/nginx/html:ro');
  expect(initial).toContain('--restart always');
  expect(initial).toContain('nginx:1.25');
  expect(initial).not.toMatch(/(?:^|\s)-d(?:\s|$)/);

  await page.getByRole('checkbox', { name: tool['tag-detach-d'], exact: true }).check();
  await expect.poll(async () => outputText(page)).toMatch(/docker run -d /);
  await page.getByRole('checkbox', { name: tool['tag-remove-rm'], exact: true }).check();
  await expect.poll(async () => outputText(page)).toMatch(/docker run --rm -d /);

  await page.getByRole('checkbox', { name: tool['tag-long-arguments'], exact: true }).check();
  const long = await outputText(page);
  expect(long).toContain('--publish 8080:80');
  expect(long).toContain('--env MODE=test');
  expect(long).toContain('--volume /data:/usr/share/nginx/html:ro');
  expect(long).toContain('--restart always');

  await page.getByRole('checkbox', { name: tool['tag-equal-sep'], exact: true }).check();
  const equal = await outputText(page);
  expect(equal).toContain('--publish=8080:80');
  expect(equal).toContain('--env=MODE=test');
  expect(equal).toContain('--volume=/data:/usr/share/nginx/html:ro');
  expect(equal).toContain('--restart=always');

  await page.getByRole('checkbox', { name: tool['tag-multiline'], exact: true }).check();
  await expect.poll(async () => outputText(page)).toMatch(/ \\\r?\n/);

  for (const key of ['tag-detach-d', 'tag-remove-rm', 'tag-long-arguments', 'tag-equal-sep', 'tag-multiline']) {
    await page.getByRole('checkbox', { name: tool[key], exact: true }).uncheck();
  }

  await replaceMonacoText(page, 'services: {}\n');
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toBeVisible();
  await expect(page.locator('.n-alert li').first()).toContainText(tool['message-invalid-docker-compose']);
  await expect.poll(async () => outputText(page)).toBe('#see error messages');

  await replaceMonacoText(page, 'foo: bar: baz');
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toBeVisible();
  await expect.poll(async () => outputText(page)).toBe('#see error messages');
  await expect(page.locator('.n-alert li').first()).not.toBeEmpty();

  await replaceMonacoText(page, compose);
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toHaveCount(0);
  await expect.poll(async () => outputText(page)).toContain('docker run');
});

test('docker-compose-to-kubernetes: builds Deployment and Service manifests and reports invalid YAML', async ({ page }) => {
  const tool = texts('docker-compose-to-kubernetes');
  await page.goto('/docker-compose-to-kubernetes');
  const compose = `version: '3.3'
services:
  web:
    image: nginx:1.25
    container_name: web-app
    ports:
      - '8080:80'
    volumes:
      - data:/data
    deploy:
      replicas: 2
`;
  await replaceMonacoText(page, compose);
  await expect.poll(async () => parseAllDocuments(await outputText(page)).length).toBe(2);
  const documents = parseAllDocuments(await outputText(page)).map(document => document.toJS()) as any[];
  const deployment = documents.find(document => document.kind === 'Deployment');
  const service = documents.find(document => document.kind === 'Service');
  expect(deployment.apiVersion).toBe('apps/v1');
  expect(deployment.metadata).toMatchObject({ name: 'web-app', namespace: 'default', labels: { app: 'web-app' } });
  expect(deployment.spec.replicas).toBe(2);
  expect(deployment.spec.selector.matchLabels).toEqual({ app: 'web-app' });
  expect(deployment.spec.template.spec.containers[0]).toMatchObject({
    name: 'web-app',
    image: 'nginx:1.25',
    ports: [{ containerPort: 80, protocol: 'TCP' }],
    volumeMounts: [{ name: 'data', mountPath: '/data' }],
  });
  expect(deployment.spec.template.spec.volumes).toEqual([{ name: 'data', emptyDir: {} }]);
  expect(service).toMatchObject({
    apiVersion: 'v1',
    metadata: { name: 'web-app-8080', labels: { app: 'web-app' } },
    spec: { ports: [{ appProtocol: 'TCP', targetPort: 80, port: 8080 }], selector: { app: 'web-app' } },
  });

  await replaceMonacoText(page, compose.replace('    container_name: web-app\n', ''));
  await expect.poll(async () => parseAllDocuments(await outputText(page)).map(document => document.toJS()).find(d => d.kind === 'Deployment').metadata.name).toBe('web');

  await replaceMonacoText(page, 'services: {}\n');
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toBeVisible();
  await expect(page.locator('.n-alert li').first()).toContainText(tool['message-invalid-docker-compose']);
  await expect.poll(async () => outputText(page)).toBe('#see error messages');

  await replaceMonacoText(page, 'foo: bar: baz');
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toBeVisible();
  await expect.poll(async () => outputText(page)).toBe('#see error messages');

  await replaceMonacoText(page, compose);
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toHaveCount(0);
  await expect.poll(async () => parseAllDocuments(await outputText(page)).length).toBe(2);
});

test('docker-compose-to-quadlets: writes both Quadlet files, applies every option and downloads a file', async ({ page }) => {
  const tool = texts('docker-compose-to-quadlets');
  await page.goto('/docker-compose-to-quadlets');
  const compose = `version: '3.8'
services:
  web:
    image: nginx:alpine
    ports:
      - '8080:80'
    environment:
      MODE: production
    depends_on:
      - db
  db:
    image: postgres:15
    volumes:
      - db_data:/var/lib/postgresql/data
volumes:
  db_data:
`;
  await replaceMonacoText(page, compose);
  const card = (name: string) => page.locator('.c-card').filter({ hasText: `Quadlet file: ${name}` });
  const webCard = card('web.container');
  const dbCard = card('db.container');
  await expect(webCard).toHaveCount(1);
  await expect(dbCard).toHaveCount(1);

  const text = (target: ReturnType<typeof card>) =>
    target.getByTestId('area-content').innerText().then(value => value.replace(/\u00a0/g, ' ').replace(/\r/g, ''));
  await expect.poll(async () => text(webCard)).toContain('Image=nginx:alpine');
  let web = await text(webCard);
  expect(web).toContain('[Container]');
  expect(web).toContain('Image=nginx:alpine');
  expect(web).toContain('PublishPort=8080:80');
  expect(web).toContain('Environment=MODE=production');
  expect(web).toContain('Description=My Application Stack');
  expect(web).toContain('After=network-online.target db.service');
  expect(web).toContain('Wants=network-online.target db.service');
  expect(web).toContain('Restart=always');
  expect(web).toContain('WantedBy=multi-user.target');
  const db = await text(dbCard);
  expect(db).toContain('Image=postgres:15');
  expect(db).toContain('Volume=db_data:/var/lib/postgresql/data');
  await expect(webCard.locator('input')).toHaveValue('/etc/containers/systemd/web.container');

  const downloadPromise = page.waitForEvent('download');
  await webCard.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('web.container');
  expect(await readFile((await download.path())!, 'utf8')).toContain('Image=nginx:alpine');

  const description = page
    .locator('.n-form-item')
    .filter({ hasText: tool['label-description'] })
    .locator('input');
  await description.fill('Custom Stack');
  await expect.poll(async () => text(webCard)).toContain('Description=Custom Stack');

  await addTag(page, 0, 'network.target');
  await addTag(page, 1, 'time-sync.target');
  await addTag(page, 2, 'default.target');
  await expect.poll(async () => text(webCard)).toContain('After=network-online.target network.target db.service');
  await expect.poll(async () => text(webCard)).toContain('Wants=network-online.target time-sync.target db.service');
  await expect.poll(async () => text(webCard)).toContain('WantedBy=multi-user.target default.target');

  for (const [option, expected] of [
    ['on-failure', 'Restart=on-failure'],
    ['No', 'Restart=no'],
    ['always', 'Restart=always'],
  ] as const) {
    await chooseNative(page, option);
    await expect.poll(async () => text(webCard)).toContain(expected);
    await expect.poll(async () => text(dbCard)).toContain(expected);
  }

  await replaceMonacoText(page, 'services: {}\n');
  await expect(page.locator('.n-alert')).toBeVisible();
  await expect(page.locator('.n-alert')).toContainText(tool['message-invalid-docker-compose']);
  await expect(page.locator('.c-card').filter({ hasText: 'Quadlet file:' })).toHaveCount(0);

  await replaceMonacoText(page, 'foo: bar: baz');
  await expect(page.locator('.n-alert')).toBeVisible();
  await expect(page.locator('.c-card').filter({ hasText: 'Quadlet file:' })).toHaveCount(0);
  await replaceMonacoText(page, compose);
  await expect(page.locator('.n-alert')).toHaveCount(0);
  await expect(card('web.container')).toHaveCount(1);
  await expect(card('db.container')).toHaveCount(1);
});

test('docker-compose-validator: accepts valid compose and explains schema and YAML errors', async ({ page }) => {
  const tool = texts('docker-compose-validator');
  await page.goto('/docker-compose-validator');
  await expect(page.getByText(tool['tag-validation-successful'], { exact: true })).toBeVisible();

  await replaceMonacoText(page, 'services:\n  web:\n    image: nginx:1.25\n    unknown-option: true\n');
  const errorTitle = page.getByText(tool['title-the-following-errors-occured'], { exact: true });
  const errorItem = page.locator('.n-alert li').first();
  await expect(errorTitle).toBeVisible();
  await expect(errorItem).toContainText("'unknown-option' is unknown");
  const helpLink = page.getByRole('link', { name: tool['tag-see-docker-compose-help'], exact: true });
  await expect(helpLink).toBeVisible();
  await expect(helpLink).toHaveText(tool['tag-see-docker-compose-help']);
  await expect(helpLink).toHaveAttribute('href', /docs\.docker\.com\/compose\/compose-file/u);
  await expect
    .poll(async () => (await errorItem.textContent())?.trim())
    .toBe(
      "Line 4(/services/web/unknown-option): 'unknown-option' is unknown for '/services/web/unknown-option' (See Docker Compose help)",
    );
  await expect(page.getByText(tool['tag-validation-successful'], { exact: true })).toHaveCount(0);

  await replaceMonacoText(page, 'foo: bar: baz');
  await expect(errorTitle).toBeVisible();
  await expect(errorItem).toContainText('YamlSyntaxError');
  await expect(errorItem).not.toContainText('(See Docker Compose help)');

  await replaceMonacoText(page, 'services:\n  web:\n    image: nginx:1.25\n');
  await expect(errorTitle).toHaveCount(0);
  await expect(page.getByText(tool['tag-validation-successful'], { exact: true })).toBeVisible();
});

test('docker-pangolin-labels: converts both directions, handles array/object labels and surfaces errors', async ({ page }) => {
  const tool = texts('docker-pangolin-labels');
  await page.goto('/docker-pangolin-labels');
  const composeInput = page.getByPlaceholder(tool['placeholder-paste-full-docker-compose-yml-here'], { exact: true });
  const compose = `services:
  nginx:
    image: nginx
    labels:
      - pangolin.public-resources.site.name=Demo Site
      - pangolin.public-resources.site.full-domain=demo.example.com
      - pangolin.public-resources.site.protocol=http
      - pangolin.public-resources.site.headers[0].name=X-Test
      - pangolin.public-resources.site.headers[0].value=yes
      - pangolin.public-resources.site.targets[0].port=8080
  ignored:
    image: busybox
    labels:
      - something.else=1
`;
  await composeInput.fill(compose);
  await page.getByRole('button', { name: tool['tag-extract-pangolin-blueprint'], exact: true }).click();
  const visibleArea = page.locator('[data-test-id="area-content"]:visible');
  const visibleOutput = async () =>
    (await visibleArea.innerText()).replace(/\u00a0/g, ' ').replace(/\r/g, '');
  await expect(visibleArea).toHaveCount(1);
  await expect.poll(async () => parse(await visibleOutput())).toMatchObject({
    'public-resources': {
      site: {
        name: 'Demo Site',
        'full-domain': 'demo.example.com',
        protocol: 'http',
        headers: [{ name: 'X-Test', value: 'yes' }],
        targets: [{ port: 8080 }],
      },
    },
  });

  await composeInput.fill('services: {}\n');
  await page.getByRole('button', { name: tool['tag-extract-pangolin-blueprint'], exact: true }).click();
  await expect(page.locator('.n-alert')).toContainText('Invalid docker-compose.yml');
  await expect(visibleArea).toHaveCount(0);

  await composeInput.fill('foo: bar');
  await page.getByRole('button', { name: tool['tag-extract-pangolin-blueprint'], exact: true }).click();
  await expect(page.locator('.n-alert')).toBeVisible();
  await expect(page.locator('.n-alert')).toContainText('Invalid docker-compose.yml');
  await expect(visibleArea).toHaveCount(0);

  await composeInput.fill(compose);
  await page.getByRole('button', { name: tool['tag-extract-pangolin-blueprint'], exact: true }).click();
  await expect(page.locator('.n-alert')).toHaveCount(0);
  await expect(visibleArea).toHaveCount(1);

  await page.getByText(tool['tab-blueprint-labels'], { exact: true }).click();
  const blueprintInput = page.getByPlaceholder(tool['placeholder-paste-pangolin-blueprint-yaml-here'], { exact: true });
  const blueprint = `public-resources:
  app:
    name: Demo
    protocol: https
    targets:
      - hostname: 127.0.0.1
        port: 8443
        enabled: true
`;
  await blueprintInput.fill(blueprint);
  const convert = page.getByRole('button', { name: tool['tag-convert-to-docker-labels'], exact: true });
  await convert.click();
  await expect(visibleArea).toHaveCount(1);
  await expect.poll(async () => parse(await visibleOutput())).toEqual([
    'pangolin.public-resources.app.name=Demo',
    'pangolin.public-resources.app.protocol=https',
    'pangolin.public-resources.app.targets[0].hostname=127.0.0.1',
    'pangolin.public-resources.app.targets[0].port=8443',
    'pangolin.public-resources.app.targets[0].enabled=true',
  ]);

  await page.locator('.n-switch').click();
  await convert.click();
  await expect.poll(async () => parse(await visibleOutput())).toEqual({
    'pangolin.public-resources.app.name': 'Demo',
    'pangolin.public-resources.app.protocol': 'https',
    'pangolin.public-resources.app.targets[0].hostname': '127.0.0.1',
    'pangolin.public-resources.app.targets[0].port': '8443',
    'pangolin.public-resources.app.targets[0].enabled': 'true',
  });

  await blueprintInput.fill('- just\n- a\n- list\n');
  await convert.click();
  await expect(page.locator('.n-alert')).toBeVisible();
  await expect(page.locator('.n-alert')).toContainText(tool['invalid-blueprint-yaml']);
  await expect(visibleArea).toHaveCount(0);

  await blueprintInput.fill(blueprint);
  await convert.click();
  await expect(page.locator('.n-alert')).toHaveCount(0);
  await expect.poll(async () => parse(await visibleOutput())).toMatchObject({
    'pangolin.public-resources.app.name': 'Demo',
    'pangolin.public-resources.app.targets[0].port': '8443',
  });
});