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
    .poll(async () => (await editor.locator('.view-line').allInnerTexts()).join('\n').replace(/\u00a0/g, ' '))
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

function formItem(page: Page, label: string) {
  return page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
}

test('docker-run-to-compose: converts run commands for every format, merges compose and downloads YAML', async ({ page }) => {
  const tool = texts('docker-run-to-docker-compose-converter');
  await page.goto('/docker-run-to-docker-compose-converter');
  const commandInput = page.getByPlaceholder(tool['placeholder-your-docker-run-command-s-to-convert'], {
    exact: true,
  });
  const command =
    'docker run --name app -p 127.0.0.1:8080:80 -e MODE=test -v data:/var/lib/data --restart unless-stopped nginx:1.25';
  await commandInput.fill(command);
  await expect.poll(async () => parse(await outputText(page))).toMatchObject({
    services: {
      nginx: {
        image: 'nginx:1.25',
        container_name: 'app',
        ports: ['127.0.0.1:8080:80'],
        environment: ['MODE=test'],
        volumes: ['data:/var/lib/data'],
        restart: 'unless-stopped',
      },
    },
    volumes: { data: { external: true, name: 'data' } },
  });
  expect(parse(await outputText(page)).version).toBeUndefined();

  await choose(page, tool['label-v2-2-x']);
  await expect.poll(async () => parse(await outputText(page)).version).toBe('2.4');

  await choose(page, tool['label-v2-3-x']);
  await expect.poll(async () => parse(await outputText(page)).version).toBe('3');

  await choose(page, tool['label-commonspec']);
  await expect.poll(async () => parse(await outputText(page)).version).toBeUndefined();

  const indent = formItem(page, tool['label-indent-size']).locator('.n-input-number input');
  await indent.fill('6');
  await indent.press('Tab');
  await expect.poll(async () => outputText(page)).toContain('\n      nginx:');

  await replaceMonacoText(page, 'services:\n  redis:\n    image: redis:7\n');
  await expect.poll(async () => parse(await outputText(page))).toMatchObject({
    services: { redis: { image: 'redis:7' }, nginx: { image: 'nginx:1.25', container_name: 'app' } },
  });

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: tool['tag-download-docker-compose-yml'], exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('docker-compose.yml');
  const downloaded = parse(await readFile((await download.path())!, 'utf8'));
  expect(downloaded).toMatchObject({
    services: { redis: { image: 'redis:7' }, nginx: { image: 'nginx:1.25', container_name: 'app' } },
  });
  expect(downloaded).toEqual(parse(await outputText(page)));

  await commandInput.fill('echo hello');
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toBeVisible();
  await expect(page.locator('.n-alert li').first()).toContainText('must have at least a valid docker/podman');
  await expect.poll(async () => outputText(page)).toBe('#see error messages');

  await commandInput.fill(command);
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toHaveCount(0);
  await expect.poll(async () => parse(await outputText(page)).services.nginx.image).toBe('nginx:1.25');
});

test('docker-run-to-kubernetes: builds Deployment and Service manifests and reports bad commands', async ({ page }) => {
  const tool = texts('docker-run-to-kubernetes');
  await page.goto('/docker-run-to-kubernetes');
  const input = page.getByPlaceholder(tool['placeholder-your-docker-run-command-s-to-convert'], { exact: true });
  await input.fill('docker run --name api -p 9090:80 -e MODE=test nginx:1.25');
  await expect.poll(async () => parseAllDocuments(await outputText(page)).length).toBe(2);
  const documents = parseAllDocuments(await outputText(page)).map(document => document.toJS()) as any[];
  const deployment = documents.find(document => document.kind === 'Deployment');
  const service = documents.find(document => document.kind === 'Service');
  expect(deployment.metadata).toMatchObject({ name: 'api', namespace: 'default', labels: { app: 'api' } });
  expect(deployment.spec.replicas).toBe(1);
  expect(deployment.spec.selector.matchLabels).toEqual({ app: 'api' });
  expect(deployment.spec.template.spec.containers[0]).toMatchObject({
    name: 'api',
    image: 'nginx:1.25',
    env: [{ name: 'MODE', value: 'test' }],
    ports: [{ containerPort: 80, protocol: 'TCP' }],
  });
  expect(service).toMatchObject({
    apiVersion: 'v1',
    metadata: { name: 'api-9090', labels: { app: 'api' } },
    spec: { ports: [{ appProtocol: 'TCP', targetPort: 80, port: 9090 }], selector: { app: 'api' } },
  });

  await input.fill('echo hello');
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toBeVisible();
  await expect(page.locator('.n-alert li').first()).toContainText('must have at least a valid docker/podman');
  await expect.poll(async () => outputText(page)).toBe('#see error messages');

  await input.fill('docker run --name api -p 9090:80 -e MODE=test nginx:1.25');
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toHaveCount(0);
  await expect.poll(async () => parseAllDocuments(await outputText(page)).length).toBe(2);
});

test('docker-run-to-quadlets: converts a command, applies every option and reports invalid input', async ({ page }) => {
  const tool = texts('docker-run-to-quadlets');
  await page.goto('/docker-run-to-quadlets');
  const input = page.getByPlaceholder(tool['placeholder-your-docker-run-command-s-to-convert'], { exact: true });
  const command = 'docker run --name api -p 9090:80 -e MODE=test nginx:alpine';
  await input.fill(command);
  await expect.poll(async () => outputText(page)).toContain('Image=nginx:alpine');
  let output = await outputText(page);
  expect(output).toContain('[Container]');
  expect(output).toContain('Image=nginx:alpine');
  expect(output).toContain('ContainerName=api');
  expect(output).toContain('PublishPort=9090:80');
  expect(output).toContain('Environment=MODE=test');
  expect(output).toContain('Description=My Application Stack');
  expect(output).toContain('After=network-online.target');
  expect(output).toContain('Wants=network-online.target');
  expect(output).toContain('Restart=always');
  expect(output).toContain('WantedBy=multi-user.target');

  const description = formItem(page, tool['label-description']).locator('input');
  await description.fill('API service');
  await expect.poll(async () => outputText(page)).toContain('Description=API service');

  await addTag(page, 0, 'network.target');
  await addTag(page, 1, 'time-sync.target');
  await addTag(page, 2, 'default.target');
  await expect.poll(async () => outputText(page)).toContain('After=network-online.target network.target');
  await expect.poll(async () => outputText(page)).toContain('Wants=network-online.target time-sync.target');
  await expect.poll(async () => outputText(page)).toContain('WantedBy=multi-user.target default.target');

  for (const [option, expected] of [
    ['on-failure', 'Restart=on-failure'],
    ['No', 'Restart=no'],
    ['always', 'Restart=always'],
  ] as const) {
    await chooseNative(page, option);
    await expect.poll(async () => outputText(page)).toContain(expected);
  }

  await input.fill('echo hello');
  await expect(page.locator('.n-alert')).toBeVisible();
  await expect(page.locator('.n-alert')).toContainText('must have at least a valid docker/podman');
  await expect(area(page)).toHaveCount(0);

  await input.fill(command);
  await expect(page.locator('.n-alert')).toHaveCount(0);
  await expect.poll(async () => outputText(page)).toContain('Image=nginx:alpine');
});

test('docker-inspect-to-docker-run: turns inspect JSON into docker run and rejects invalid JSON', async ({ page }) => {
  const tool = texts('docker-inspect-to-docker-run');
  await page.goto('/docker-inspect-to-docker-run');
  const inspect = [
    {
      Id: 'abcdef1234567890abcdef',
      Image: 'sha256:abcdef1234567890abcdef',
      Name: '/web',
      HostConfig: {
        PortBindings: { '80/tcp': [{ HostIp: '127.0.0.1', HostPort: '8080' }] },
        Binds: ['/data:/app:ro'],
        RestartPolicy: { Name: 'always' },
        NetworkMode: 'bridge',
      },
      Config: {
        Image: 'nginx:1.25',
        Hostname: 'web-host',
        Env: ['MODE=test'],
        Labels: { app: 'demo' },
        Cmd: ['nginx', '-g', 'daemon off;'],
      },
    },
  ];
  await replaceMonacoText(page, JSON.stringify(inspect, null, 2));
  await expect.poll(async () => outputText(page)).toBe(
    "docker run --name web -v /data:/app:ro -p 127.0.0.1:8080:80/tcp --net bridge --restart always -h web-host " +
      "-l app='demo' -e 'MODE=test' -d nginx:1.25 'nginx' '-g' 'daemon off;'",
  );

  const single = {
    Name: '/api',
    HostConfig: {},
    Config: { Image: 'redis:7', AttachStdin: true, Tty: true, Cmd: ['redis-server'] },
  };
  await replaceMonacoText(page, JSON.stringify(single));
  await expect.poll(async () => outputText(page)).toBe("docker run --name api -a stdin -t redis:7 'redis-server'");

  await replaceMonacoText(page, 'not json');
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toBeVisible();
  await expect.poll(async () => outputText(page)).toBe('#see error messages');
  await expect(page.locator('.n-alert li').first()).not.toBeEmpty();

  await replaceMonacoText(page, JSON.stringify(inspect, null, 2));
  await expect(page.getByText(tool['title-the-following-errors-occured'], { exact: true })).toHaveCount(0);
  await expect.poll(async () => outputText(page)).toContain('docker run --name web');
});
