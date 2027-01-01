import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse, parseAllDocuments } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const area = (page: Page, nth = 0) => page.getByTestId('area-content').nth(nth);
const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

async function shows(target: Locator, expected: string) {
  await expect
    .poll(async () => (await target.innerText()).replace(/\r/g, '').trim(), { timeout: 15000 })
    .toBe(expected);
}

async function replaceMonacoText(page: Page, index: number, value: string) {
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

async function chooseCustomSelect(page: Page, nth: number, option: string) {
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await page.locator('.c-select-input').nth(nth).click();
  const entry = page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await expect(page.locator('.c-select-input').nth(nth)).toContainText(option);
}

async function scrollOptionIntoView(page: Page, menu: Locator, option: string) {
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  if ((await entry.count()) > 0) {
    return entry;
  }
  const list = menu.locator('.v-vl');
  if ((await list.count()) === 0) {
    await expect(entry).toHaveCount(1);
    return entry;
  }
  await list.evaluate((element) => {
    (element as HTMLElement).scrollTop = 0;
  });
  await page.waitForTimeout(100);
  for (;;) {
    if ((await entry.count()) > 0) {
      return entry;
    }
    const moved = await list.evaluate((element) => {
      const target = element as HTMLElement;
      const before = target.scrollTop;
      target.scrollTop += Math.max(target.clientHeight, 40);
      return target.scrollTop !== before;
    });
    if (!moved) {
      break;
    }
    await page.waitForTimeout(50);
  }
  await expect(entry).toHaveCount(1);
  return entry;
}

async function chooseNSelect(select: Locator, option: string) {
  const page = select.page();
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = await scrollOptionIntoView(page, menu, option);
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
}

async function chooseMultiSelect(select: Locator, option: string) {
  const page = select.page();
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = await scrollOptionIntoView(page, menu, option);
  await expect(entry).toHaveCount(1);
  await entry.click();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
}

async function setCheckbox(page: Page, label: string, checked: boolean) {
  const checkbox = page.getByRole('checkbox', { name: label, exact: true });
  const current = (await checkbox.getAttribute('aria-checked')) === 'true';
  if (current !== checked) {
    await checkbox.click();
  }
  await expect(checkbox).toHaveAttribute('aria-checked', String(checked));
}

async function setNumber(input: Locator, value: string) {
  await input.fill(value);
  await input.press('Enter');
  await input.blur();
  await expect(input).toHaveValue(value);
}

async function downloadText(button: Locator) {
  const downloadPromise = button.page().waitForEvent('download');
  await button.click();
  const download = await downloadPromise;
  const path = await download.path();
  if (!path) {
    throw new Error('The browser did not provide a download path');
  }
  return { filename: download.suggestedFilename(), content: readFileSync(path, 'utf8').replace(/\r/g, '') };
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

async function deleteTag(page: Page, index: number, value: string) {
  const group = page.locator('.tool-content .n-dynamic-tags').nth(index);
  const tag = group.locator('.n-tag').filter({ hasText: value });
  await expect(tag).toHaveCount(1);
  await tag.locator('.n-tag__close').click();
  await expect(group).not.toContainText(value);
}

function parsedText(value: unknown) {
  return JSON.stringify(value);
}

test('docker-compose-converter: converts every version, indent, expansion and reports invalid YAML', async ({
  page,
}) => {
  const tool = texts('docker-compose-converter');
  await page.goto('/docker-compose-converter');
  const output = area(page);

  const v1 = 'web:\n  image: nginx\n  ports:\n    - "80:80"\n  volumes:\n    - "/a:/b"';
  const v2 = "version: '2'\nservices:\n  web:\n    image: nginx";
  const v3 = "version: '3'\nservices:\n  web:\n    image: nginx";

  await replaceMonacoText(page, 0, v1);
  const network = (text: string) => {
    const doc = parse(text);
    const service = doc?.services?.web ?? doc?.web;
    return { image: service?.image, ports: service?.ports, volumes: service?.volumes };
  };
  await expect
    .poll(async () => parsedText(network(await output.innerText())), { timeout: 15000 })
    .toBe(parsedText({ image: 'nginx', ports: ['80:80'], volumes: ['/a:/b'] }));

  for (const option of [
    tool['label-v1-to-v2-2-x'],
    tool['label-v1-to-v2-3-x'],
    tool['label-v2-2-x-to-3-x'],
    tool['label-v2-3-x-to-2-x'],
    tool['label-to-commonspec'],
  ]) {
    if (option === tool['label-v2-2-x-to-3-x'] || option === tool['label-v2-3-x-to-2-x']) {
      const input = option === tool['label-v2-2-x-to-3-x'] ? v2 : v3;
      await replaceMonacoText(page, 0, input);
    }
    else {
      await replaceMonacoText(page, 0, v1);
    }
    await chooseCustomSelect(page, 0, option);
    await expect
      .poll(
        async () => {
          try {
            const doc = parse((await output.innerText()).replace(/\r/g, ''));
            const service = doc?.services?.web ?? doc?.web;
            return service?.image === 'nginx';
          }
          catch {
            return false;
          }
        },
        { timeout: 15000 },
      )
      .toBe(true);
  }

  await replaceMonacoText(page, 0, v1);
  await chooseCustomSelect(page, 0, tool['label-to-commonspec']);
  const indent = formItem(page, tool['label-indent-size']).locator('input');
  await setNumber(indent, '2');
  await expect
    .poll(async () => {
      const line = (await output.innerText()).split('\n').find((l) => l.includes('image: nginx'));
      return line?.match(/^\s*/)?.[0].length ?? -1;
    })
    .toBe(4);

  await setCheckbox(page, tool['tag-expand-ports'], true);
  await setCheckbox(page, tool['tag-expand-volumes'], true);
  await expect
    .poll(async () => {
      try {
        const doc = parse((await output.innerText()).replace(/\r/g, ''));
        const service = doc?.services?.web ?? doc?.web;
        return parsedText({ ports: service?.ports, volumes: service?.volumes });
      }
      catch {
        return 'parse-error';
      }
    })
    .toBe(
      parsedText({
        ports: [{ target: 80, published: '80', mode: 'ingress' }],
        volumes: [{ type: 'bind', source: '/a', target: '/b' }],
      }),
    );

  const download = await downloadText(
    page.getByRole('button', { name: tool['tag-download-converted-docker-compose-yml'], exact: true }),
  );
  expect(download.filename).toBe('docker-compose.yml');
  expect(download.content.trim()).toBe((await output.innerText()).replace(/\r/g, '').trim());

  await replaceMonacoText(page, 0, ': [broken');
  await expect(page.locator('.n-alert').filter({ hasText: tool['title-the-following-errors-occured'] })).toBeVisible();
  await shows(output, '#see error messages');
});

test('docker-compose-validator: accepts a valid compose file and lists validation errors for invalid YAML', async ({
  page,
}) => {
  const tool = texts('docker-compose-validator');
  await page.goto('/docker-compose-validator');
  await expect(page.locator('.n-alert').filter({ hasText: tool['tag-validation-successful'] })).toBeVisible();

  await replaceMonacoText(page, 0, 'services: [');
  await expect(page.locator('.n-alert').filter({ hasText: tool['title-the-following-errors-occured'] })).toBeVisible();
  await expect(page.locator('.n-alert').filter({ hasText: tool['title-the-following-errors-occured'] }).locator('li').first()).toContainText(
    /./,
  );
  await expect(page.locator('.n-alert').filter({ hasText: tool['tag-validation-successful'] })).toHaveCount(0);

  await replaceMonacoText(page, 0, "version: '3.3'\nservices:\n  web:\n    image: nginx\n    ports:\n      - '80:80'");
  await expect(page.locator('.n-alert').filter({ hasText: tool['tag-validation-successful'] })).toBeVisible();
});

test('docker-compose-to-docker-run-converter: renders docker run commands for every option and rejects bad YAML', async ({
  page,
}) => {
  const tool = texts('docker-compose-to-docker-run-converter');
  await page.goto('/docker-compose-to-docker-run-converter');
  const output = area(page);
  const input = "services:\n  web:\n    image: nginx\n    ports:\n      - '80:80'";

  await replaceMonacoText(page, 0, input);
  const command = async () => (await output.innerText()).replace(/\r/g, '').trim();
  await expect.poll(command).toContain('docker run');
  await expect.poll(command).toContain('nginx');
  await expect.poll(command).toContain('80:80');

  await setCheckbox(page, tool['tag-detach-d'], true);
  await expect.poll(async () => /\s-d(?:\s|$)/.test(await command())).toBe(true);

  await setCheckbox(page, tool['tag-remove-rm'], true);
  await expect.poll(async () => (await command()).includes('--rm')).toBe(true);

  await setCheckbox(page, tool['tag-long-arguments'], true);
  await expect.poll(async () => (await command()).includes('--publish')).toBe(true);

  await setCheckbox(page, tool['tag-equal-sep'], true);
  await expect.poll(async () => (await command()).includes('--publish=80:80')).toBe(true);

  await setCheckbox(page, tool['tag-multiline'], true);
  await expect.poll(async () => (await command()).includes('\\\n')).toBe(true);

  await replaceMonacoText(page, 0, ': [');
  await expect(page.locator('.n-alert').filter({ hasText: tool['title-the-following-errors-occured'] })).toBeVisible();
  await shows(output, '#see error messages');
});

test('docker-run-to-docker-compose-converter: converts commands, merges existing compose and exercises every format and indent', async ({
  page,
}) => {
  const tool = texts('docker-run-to-docker-compose-converter');
  await page.goto('/docker-run-to-docker-compose-converter');
  const output = area(page);
  const commandInput = page.getByLabel(tool['label-your-docker-run-command-s'], { exact: true });

  await commandInput.fill('docker run -p 80:80 -v /data:/data --name web nginx');
  const serviceOf = (text: string) => {
    const doc = parse(text.replace(/\r/g, ''));
    const services = doc?.services ?? {};
    const first = Object.values<any>(services)[0];
    return {
      image: first?.image,
      containerName: first?.container_name,
      ports: first?.ports,
      volumes: first?.volumes,
    };
  };
  await expect
    .poll(async () => parsedText(serviceOf(await output.innerText())), { timeout: 15000 })
    .toBe(
      parsedText({
        image: 'nginx',
        containerName: 'web',
        ports: ['80:80'],
        volumes: ['/data:/data'],
      }),
    );

  await chooseCustomSelect(page, 0, tool['label-v2-2-x']);
  await expect.poll(async () => String(parse((await output.innerText()).replace(/\r/g, '')).version)).toMatch(/^2/);
  await chooseCustomSelect(page, 0, tool['label-v2-3-x']);
  await expect.poll(async () => String(parse((await output.innerText()).replace(/\r/g, '')).version)).toMatch(/^3/);
  await chooseCustomSelect(page, 0, tool['label-commonspec']);
  await expect.poll(async () => {
    try {
      return parsedText(serviceOf(await output.innerText()));
    }
    catch {
      return 'parse-error';
    }
  }).toBe(
    parsedText({
      image: 'nginx',
      containerName: 'web',
      ports: ['80:80'],
      volumes: ['/data:/data'],
    }),
  );

  const indent = formItem(page, tool['label-indent-size']).locator('input');
  await setNumber(indent, '2');
  await expect
    .poll(async () => {
      const line = (await output.innerText()).split('\n').find((l) => l.includes('image: nginx'));
      return line?.match(/^\s*/)?.[0].length ?? -1;
    })
    .toBe(4);

  await replaceMonacoText(
    page,
    0,
    "version: '3'\nservices:\n  existing:\n    image: redis",
  );
  await expect
    .poll(async () => {
      const doc = parse((await output.innerText()).replace(/\r/g, ''));
      const services = doc?.services ?? {};
      return parsedText({
        existing: services.existing?.image,
        newImages: Object.values<any>(services)
          .map((item) => item.image)
          .filter((image) => image === 'nginx'),
      });
    })
    .toBe(parsedText({ existing: 'redis', newImages: ['nginx'] }));

  const download = await downloadText(
    page.getByRole('button', { name: tool['tag-download-docker-compose-yml'], exact: true }),
  );
  expect(download.filename).toBe('docker-compose.yml');
  expect(download.content.trim()).toBe((await output.innerText()).replace(/\r/g, '').trim());

  await commandInput.fill('not a docker command');
  await expect(page.locator('.n-alert').filter({ hasText: tool['title-the-following-errors-occured'] })).toBeVisible();
  await shows(output, '#see error messages');
});

test('docker-compose-to-kubernetes: converts compose services and reports invalid input', async ({ page }) => {
  const tool = texts('docker-compose-to-kubernetes');
  await page.goto('/docker-compose-to-kubernetes');
  const output = area(page);
  await replaceMonacoText(
    page,
    0,
    "version: '3.3'\nservices:\n  web:\n    image: nginx\n    ports:\n      - '80:80'",
  );
  await expect
    .poll(async () => {
      const text = (await output.innerText()).replace(/\r/g, '');
      if (text.includes('#see error messages')) {
        return 'error';
      }
      try {
        const docs = parseAllDocuments(text).map((doc) => doc.toJSON());
        const json = JSON.stringify(docs);
        return JSON.stringify({
          hasDeployment: json.includes('Deployment'),
          hasImage: json.includes('nginx'),
          hasPort: json.includes('80'),
        });
      }
      catch {
        return 'parse-error';
      }
    })
    .toBe(parsedText({ hasDeployment: true, hasImage: true, hasPort: true }));

  await replaceMonacoText(page, 0, ': [');
  await expect(page.locator('.n-alert').filter({ hasText: tool['title-the-following-errors-occured'] })).toBeVisible();
  await shows(output, '#see error messages');
});

test('docker-run-to-kubernetes: converts a docker run command to Kubernetes YAML and reports invalid input', async ({
  page,
}) => {
  const tool = texts('docker-run-to-kubernetes');
  await page.goto('/docker-run-to-kubernetes');
  const output = area(page);
  const input = page.getByLabel(tool['label-your-docker-run-command-s'], { exact: true });

  await input.fill('docker run -p 80:80 --name web nginx');
  await expect
    .poll(async () => {
      const text = (await output.innerText()).replace(/\r/g, '');
      try {
        const docs = parseAllDocuments(text).map((doc) => doc.toJSON());
        const json = JSON.stringify(docs);
        return JSON.stringify({
          hasDeployment: json.includes('Deployment'),
          hasImage: json.includes('nginx'),
          hasPort: json.includes('80'),
        });
      }
      catch {
        return 'parse-error';
      }
    })
    .toBe(parsedText({ hasDeployment: true, hasImage: true, hasPort: true }));

  await input.fill('not a docker command');
  await expect(page.locator('.n-alert').filter({ hasText: tool['title-the-following-errors-occured'] })).toBeVisible();
  await shows(output, '#see error messages');
});

test('docker-inspect-to-docker-run: turns docker inspect JSON into a run command and reports invalid JSON', async ({
  page,
}) => {
  const tool = texts('docker-inspect-to-docker-run');
  await page.goto('/docker-inspect-to-docker-run');
  const output = area(page);
  const inspect = JSON.stringify([
    {
      Id: 'abc123',
      Name: '/web',
      Config: {
        Image: 'nginx:latest',
        Env: ['FOO=bar'],
        Cmd: ['nginx', '-g', 'daemon off;'],
      },
      HostConfig: {
        Binds: ['/data:/data'],
        PortBindings: { '80/tcp': [{ HostPort: '8080' }] },
        RestartPolicy: { Name: 'always' },
      },
    },
  ]);

  await shows(output, '');
  await replaceMonacoText(page, 0, inspect);
  await expect
    .poll(async () => {
      const text = (await output.innerText()).replace(/\r/g, '');
      return [
        text.includes('docker run'),
        text.includes('nginx:latest'),
        text.includes('--name web'),
        text.includes('8080'),
        text.includes('/data'),
      ].join(',');
    })
    .toBe('true,true,true,true,true');

  const downloadTextOutput = await output.innerText();
  expect(downloadTextOutput).toContain('docker run');

  await replaceMonacoText(page, 0, '{not json');
  await expect(page.locator('.n-alert').filter({ hasText: tool['title-the-following-errors-occured'] })).toBeVisible();
  await shows(output, '#see error messages');
});

test('docker-compose-to-quadlets: builds every quadlet and applies all unit, service and install options', async ({
  page,
}) => {
  const tool = texts('docker-compose-to-quadlets');
  await page.goto('/docker-compose-to-quadlets');
  const compose = "services:\n  web:\n    image: nginx:alpine\n    ports:\n      - '8080:80'";
  await replaceMonacoText(page, 0, compose);

  const description = formItem(page, tool['label-description']).locator('input');
  await description.fill('My Stack');
  const restart = formItem(page, tool['label-restart-policy']).locator('.n-select');
  await chooseNSelect(restart, tool['label-on-failure']);
  await addTag(page, 0, 'custom-after.target');
  await addTag(page, 1, 'custom-wants.target');
  await addTag(page, 2, 'custom-install.target');
  await deleteTag(page, 0, 'network-online.target');
  await deleteTag(page, 1, 'network-online.target');
  await deleteTag(page, 2, 'multi-user.target');

  await expect
    .poll(async () => {
      const joined = (await page.getByTestId('area-content').allInnerTexts()).join('\n');
      const pageText = await page.locator('.tool-content').innerText();
      return parsedText({
        file: pageText.includes('Quadlet file: web.container'),
        hasDescription: joined.includes('Description=My Stack'),
        hasAfter: joined.includes('After=custom-after.target'),
        hasNoOldAfter: !joined.includes('After=network-online.target'),
        hasWants: joined.includes('Wants=custom-wants.target'),
        hasRestart: joined.includes('Restart=on-failure'),
        hasWantedBy: joined.includes('WantedBy=custom-install.target'),
      });
    })
    .toBe(
      parsedText({
        file: true,
        hasDescription: true,
        hasAfter: true,
        hasNoOldAfter: true,
        hasWants: true,
        hasRestart: true,
        hasWantedBy: true,
      }),
    );
  await expect(page.getByLabel(tool['label-typical-storage-location'], { exact: true })).toHaveValue(
    '/etc/containers/systemd/web.container',
  );

  await replaceMonacoText(page, 0, ': [');
  await expect(page.locator('.c-alert')).toBeVisible();
  await expect(page.getByTestId('area-content')).toHaveCount(0);
});

test('docker-run-to-quadlets: converts the run command and applies every option', async ({ page }) => {
  const tool = texts('docker-run-to-quadlets');
  await page.goto('/docker-run-to-quadlets');
  const output = area(page);

  await expect(output).toContainText('nginx');
  await expect(output).toContainText('ContainerName=');

  const description = formItem(page, tool['label-description']).locator('input');
  await description.fill('Run Stack');
  const restart = formItem(page, tool['label-restart-policy']).locator('.n-select');
  await chooseNSelect(restart, tool['label-no']);
  await addTag(page, 0, 'after-run.target');
  await addTag(page, 1, 'wants-run.target');
  await addTag(page, 2, 'wanted-run.target');
  await deleteTag(page, 0, 'network-online.target');
  await deleteTag(page, 1, 'network-online.target');
  await deleteTag(page, 2, 'multi-user.target');

  await expect
    .poll(async () => {
      const text = (await output.innerText()).replace(/\r/g, '');
      return parsedText({
        description: text.includes('Description=Run Stack'),
        after: text.includes('After=after-run.target'),
        noOldAfter: !text.includes('After=network-online.target'),
        wants: text.includes('Wants=wants-run.target'),
        restart: text.includes('Restart=no'),
        wantedBy: text.includes('WantedBy=wanted-run.target'),
      });
    })
    .toBe(
      parsedText({
        description: true,
        after: true,
        noOldAfter: true,
        wants: true,
        restart: true,
        wantedBy: true,
      }),
    );
  await expect(page.getByLabel(tool['label-typical-storage-location'], { exact: true })).toHaveValue(
    '/etc/containers/systemd/<name of your service>.container',
  );

  const commandInput = page.getByLabel(tool['label-your-docker-run-command-s'], { exact: true });
  await commandInput.fill('not a docker command');
  await expect(page.locator('.c-alert')).toContainText('SyntaxError');
  await expect(page.getByTestId('area-content')).toHaveCount(0);
});

test('docker-pangolin-labels: extracts a blueprint from labels and converts both array and object label formats', async ({
  page,
}) => {
  const tool = texts('docker-pangolin-labels');
  await page.goto('/docker-pangolin-labels');

  const compose = `services:
  nginx:
    image: nginx
    labels:
      - pangolin.public-resources.nginx.name=nginx
      - pangolin.public-resources.nginx.full-domain=nginx.example.com
      - pangolin.public-resources.nginx.targets[0].port=80
`;
  const composeInput = page.getByLabel(tool['label-docker-compose-yaml'], { exact: true });
  await composeInput.fill(compose);
  await page.getByRole('button', { name: tool['tag-extract-pangolin-blueprint'], exact: true }).click();
  const visibleArea = () => page.locator('[data-test-id="area-content"]:visible');
  const generateBlueprint = visibleArea();
  await expect
    .poll(async () => {
      try {
        return parsedText(parse(await generateBlueprint.innerText()));
      }
      catch {
        return 'parse-error';
      }
    })
    .toBe(
      parsedText({
        'public-resources': {
          nginx: {
            name: 'nginx',
            'full-domain': 'nginx.example.com',
            targets: [{ port: 80 }],
          },
        },
      }),
    );

  await composeInput.fill('services: nope: [');
  await page.getByRole('button', { name: tool['tag-extract-pangolin-blueprint'], exact: true }).click();
  await expect(page.locator('.n-alert')).toBeVisible();

  await page.locator('.n-tabs-tab').getByText(tool['tab-blueprint-labels'], { exact: true }).click();
  await expect(page.locator('.n-tabs-tab--active')).toContainText(tool['tab-blueprint-labels']);
  const blueprintInput = page.getByLabel(tool['label-blueprint-yaml'], { exact: true });
  const blueprint = `public-resources:\n  nginx:\n    name: nginx\n    targets:\n      - port: 80\n`;
  await blueprintInput.fill(blueprint);
  const labelsOutput = page.locator('[data-test-id="area-content"]:visible');

  await page.getByRole('button', { name: tool['tag-convert-to-docker-labels'], exact: true }).click();
  await expect
    .poll(async () => parsedText(parse(await labelsOutput.innerText())))
    .toBe(
      parsedText([
        'pangolin.public-resources.nginx.name=nginx',
        'pangolin.public-resources.nginx.targets[0].port=80',
      ]),
    );

  await page.getByRole('switch').click();
  await page.getByRole('button', { name: tool['tag-convert-to-docker-labels'], exact: true }).click();
  await expect
    .poll(async () => parsedText(parse(await labelsOutput.innerText())))
    .toBe(
      parsedText({
        'pangolin.public-resources.nginx.name': 'nginx',
        'pangolin.public-resources.nginx.targets[0].port': '80',
      }),
    );

  await blueprintInput.fill('[]');
  await page.getByRole('button', { name: tool['tag-convert-to-docker-labels'], exact: true }).click();
  await expect(page.locator('.n-alert')).toContainText(tool['invalid-blueprint-yaml']);
});

test('k8s-rbac-generator: renders role and binding YAML and updates every rule, subject and cluster option', async ({
  page,
}) => {
  const tool = texts('k8s-rbac-generator');
  await page.goto('/k8s-rbac-generator');
  const tab = (label: string) =>
    page.locator('.n-tabs-tab').filter({
      has: page.locator('.n-tabs-tab__label').getByText(label, { exact: true }),
    });
  const roleTab = tab(tool['tab-role-yaml']);
  const bindingTab = tab(tool['tab-rolebinding-yaml']);
  const activeOutput = async (tab: Locator) => {
    if (!((await tab.getAttribute('class')) ?? '').includes('n-tabs-tab--active')) {
      await tab.click();
    }
    await expect(tab).toHaveClass(/n-tabs-tab--active/);
    const output = page.locator('.n-tab-pane:visible [data-test-id="area-content"]');
    await expect(output).toHaveCount(1);
    return parse((await output.innerText()).replace(/\u00a0/g, ' ').replace(/\r/g, '').trim());
  };
  const role = () => activeOutput(roleTab);
  const binding = () => activeOutput(bindingTab);

  await expect
    .poll(async () => parsedText(await role()))
    .toBe(
      parsedText({
        apiVersion: 'rbac.authorization.k8s.io/v1',
        kind: 'Role',
        metadata: { name: 'example-role', namespace: 'default' },
        rules: [{ apiGroups: ['*'], resources: ['*'], verbs: ['get', 'list'] }],
      }),
    );
  await expect
    .poll(async () => parsedText(await binding()))
    .toBe(
      parsedText({
        apiVersion: 'rbac.authorization.k8s.io/v1',
        kind: 'RoleBinding',
        metadata: { name: 'example-role-binding', namespace: 'default' },
        subjects: [{ kind: 'User', name: 'alice' }],
        roleRef: { apiGroup: 'rbac.authorization.k8s.io', kind: 'Role', name: 'example-role' },
      }),
    );

  const roleName = formItem(page, tool['label-role-name']).locator('input');
  const namespace = formItem(page, tool['label-namespace']).locator('input');
  await roleName.fill('reader');
  await namespace.fill('prod');
  await expect.poll(async () => parsedText((await role()).metadata)).toBe(parsedText({ name: 'reader', namespace: 'prod' }));
  await expect.poll(async () => parsedText((await binding()).metadata)).toBe(
    parsedText({ name: 'reader-binding', namespace: 'prod' }),
  );

  await page.getByRole('switch').click();
  await expect.poll(async () => (await role()).kind).toBe('ClusterRole');
  await expect.poll(async () => (await binding()).kind).toBe('ClusterRoleBinding');
  await expect.poll(async () => parsedText((await role()).metadata)).toBe(parsedText({ name: 'reader' }));
  await expect.poll(async () => (await binding()).roleRef.kind).toBe('ClusterRole');

  await page.getByRole('button', { name: tool['tag-add-rule'], exact: true }).click();
  await expect.poll(async () => (await role()).rules.length).toBe(2);
  await page.getByRole('button', { name: tool['tag-remove-rule'], exact: true }).last().click();
  await expect.poll(async () => (await role()).rules.length).toBe(1);

  await page.getByRole('button', { name: tool['tag-add-subject'], exact: true }).click();
  await expect.poll(async () => (await binding()).subjects.length).toBe(2);
  const kindSelect = formItem(page, tool['label-kind']).last().locator('.n-select');
  await chooseNSelect(kindSelect, tool['label-serviceaccount']);
  const subjectName = formItem(page, tool['label-name']).last().locator('input');
  await subjectName.fill('bot');
  await expect.poll(async () => parsedText((await binding()).subjects)).toBe(
    parsedText([
      { kind: 'User', name: 'alice' },
      { kind: 'ServiceAccount', name: 'bot', namespace: 'prod' },
    ]),
  );

  const resourceSelect = formItem(page, tool['label-resources']).locator('.n-select');
  await chooseMultiSelect(resourceSelect, 'pods (core)');
  await expect.poll(async () => parsedText((await role()).rules[0].resources)).toBe(parsedText(['pods']));
  await expect.poll(async () => parsedText((await role()).rules[0].apiGroups)).toBe(parsedText(['']));

  const verbSelect = formItem(page, tool['label-verbs']).locator('.n-select');
  await chooseMultiSelect(verbSelect, 'watch');
  await expect.poll(async () => parsedText((await role()).rules[0].verbs)).toBe(parsedText(['get', 'list', 'watch']));

  const resourceNames = formItem(page, tool['label-resource-names-optional']).locator('.n-dynamic-input');
  if ((await resourceNames.locator('input').count()) === 0) {
    await resourceNames.getByRole('button').click();
  }
  await resourceNames.locator('input').first().fill('pod-a');
  await expect.poll(async () => parsedText((await role()).rules[0].resourceNames)).toBe(parsedText(['pod-a']));

  await page.getByRole('button', { name: tool['tag-remove-subject'], exact: true }).last().click();
  await expect.poll(async () => (await binding()).subjects.length).toBe(1);
});

test('traefik-compose-maker: generates exact compose entries for every toggle and field', async ({ page }) => {
  const tool = texts('traefik-compose-maker');
  await page.goto('/traefik-compose-maker');
  const output = area(page);
  const input = (label: string) => formItem(page, label).locator('input');

  await expect(page.getByTestId('area-content')).toHaveCount(0);

  await input(tool['label-proxied-service-name']).fill('webapp');
  await input(tool['label-proxied-service-image']).fill('nginx:latest');
  await input(tool['label-proxied-service-host-name']).fill('example.com');
  await input(tool['label-cert-resolver-name']).fill('letsencrypt');
  await input(tool['label-postmaster-email']).fill('admin@example.com');

  await expect.poll(async () => (await output.innerText()).replace(/\r/g, ''))
    .toContain('--certificatesresolvers.letsencrypt.acme.email=admin@example.com');
  const base = (await output.innerText()).replace(/\r/g, '');
  expect(base).toContain('image: nginx:latest');
  expect(base).toContain('Host(`example.com`)');
  expect(base).toContain('--certificatesresolvers.letsencrypt.acme.storage=/letsencrypt/acme.json');
  expect(base).not.toContain('--log.level=DEBUG');
  expect(base).not.toContain('acme.caserver=');
  expect(base).not.toContain('loadbalancer.server.port');
  expect(base).not.toContain('traefik.http.routers.dashboard.rule');

  const switches = page.getByRole('switch');
  await expect(switches).toHaveCount(4);
  await switches.nth(0).click();
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '')).toContain(
    'traefik.http.services.webapp.loadbalancer.server.port=80',
  );
  await switches.nth(1).click();
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '')).toContain(
    '--certificatesresolvers.letsencrypt.acme.caserver=https://acme-staging-v02.api.letsencrypt.org/directory',
  );
  await switches.nth(2).click();
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '')).toContain(
    'traefik.http.routers.dashboard.service=api@internal',
  );
  await switches.nth(3).click();
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '')).toContain('--log.level=DEBUG');

  const port = formItem(page, tool['label-proxied-service-load-balancer-port']).locator('.n-input-number input');
  await setNumber(port, '8080');
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '')).toContain(
    'traefik.http.services.webapp.loadbalancer.server.port=8080',
  );

  await input(tool['label-traefik-dashboard-host-name']).fill('traefik.example.com');
  await input(tool['label-dashboard-user-and-password']).fill('admin:$apr1$hash');
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '')).toContain(
    'traefik.http.routers.dashboard.rule=Host(`traefik.example.com`)',
  );
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '')).toContain(
    'traefik.http.middlewares.auth.basicauth.users=admin:$apr1$hash',
  );

  await input(tool['label-proxied-service-name']).fill('');
  await expect(page.getByTestId('area-content')).toHaveCount(0);
});

test('docker-image-downloader: downloads a real archive for every platform and option and reports service errors', async ({
  page,
}) => {
  const tool = texts('docker-image-downloader');
  const requests: Array<{ pathname: string; params: Record<string, string>; authorization: string }> = [];
  const archiveText = 'REAL DOCKER IMAGE ARCHIVE PAYLOAD';
  let fail = false;
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
  };
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors);
      res.end();
      return;
    }
    requests.push({
      pathname: url.pathname,
      params: Object.fromEntries(url.searchParams.entries()),
      authorization: String(req.headers.authorization ?? ''),
    });
    if (url.pathname !== '/download') {
      res.writeHead(404, cors);
      res.end('not found');
      return;
    }
    if (fail) {
      res.writeHead(500, { ...cors, 'Content-Type': 'text/plain' });
      res.end('registry mirror failed');
      return;
    }
    res.writeHead(200, {
      ...cors,
      'Content-Type': 'application/x-tar',
      'Content-Disposition': 'attachment; filename="nginx_latest.tar"',
      'Access-Control-Expose-Headers': 'Content-Disposition',
    });
    res.end(archiveText);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('The test server did not bind to a TCP port');
  }
  const serverUrl = `http://127.0.0.1:${address.port}`;

  try {
    await page.route('**/tools-filter.json', (route) => route.fulfill({ json: {} }));
    await page.goto('/docker-image-downloader');
    const button = page.getByRole('button', { name: tool['tag-download-image'], exact: true });
    const errorAlert = page.locator('.n-alert').filter({ hasText: tool['title-error'] });
    const field = (label: string) => formItem(page, label).locator('input');

    await button.click();
    await expect(errorAlert).toContainText(tool['message-image-name-required']);

    await page.locator('details summary').click();
    await field(tool['label-docker-image-download-service-url']).fill(serverUrl);
    await field(tool['label-docker-image']).fill('nginx:latest');

    await field(tool['label-docker-image-download-service-url']).fill('localhost:3000');
    await button.click();
    await expect(errorAlert).toContainText(tool['message-invalid-server-url']);
    await field(tool['label-docker-image-download-service-url']).fill(serverUrl);

    const platformSelect = formItem(page, tool['label-platform']).locator('.n-select');
    const platforms = [
      [tool['label-linux-amd64'], 'linux/amd64'],
      [tool['label-linux-arm64'], 'linux/arm64'],
      [tool['label-linux-arm-v7'], 'linux/arm/v7'],
      [tool['label-linux-arm-v6'], 'linux/arm/v6'],
      [tool['label-linux-ppc64le'], 'linux/ppc64le'],
      [tool['label-linux-s390x'], 'linux/s390x'],
      [tool['label-windows-amd64'], 'windows/amd64'],
    ] as const;

    for (const [label, value] of platforms) {
      await chooseNSelect(platformSelect, label);
      const download = await downloadText(button);
      expect(download.filename).toBe('nginx_latest.tar');
      expect(download.content).toBe(archiveText);
      const request = requests[requests.length - 1]!;
      expect(request.pathname).toBe('/download');
      expect(request.params.image).toBe('nginx:latest');
      expect(request.params.platform).toBe(value);
    }

    await field(tool['label-registry-url']).fill('registry.example.com');
    await field(tool['label-username']).fill('alice');
    await field(tool['label-password']).fill('s3cret');
    await field(tool['label-basic-authentication']).fill('admin:pass');
    const authenticatedDownload = await downloadText(button);
    expect(authenticatedDownload.filename).toBe('nginx_latest.tar');
    expect(authenticatedDownload.content).toBe(archiveText);
    const authenticatedRequest = requests[requests.length - 1]!;
    expect(authenticatedRequest.params).toEqual({
      image: 'nginx:latest',
      platform: 'windows/amd64',
      registry: 'registry.example.com',
      username: 'alice',
      password: 's3cret',
    });
    expect(authenticatedRequest.authorization).toBe(`Basic ${Buffer.from('admin:pass').toString('base64')}`);

    fail = true;
    await button.click();
    await expect(errorAlert).toContainText('registry mirror failed');

    await field(tool['label-docker-image-download-service-url']).fill('http://127.0.0.1:1');
    await button.click();
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert).not.toContainText('registry mirror failed');
    await expect(errorAlert).not.toContainText(tool['message-image-name-required']);
    await expect(errorAlert).not.toContainText(tool['message-invalid-server-url']);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});