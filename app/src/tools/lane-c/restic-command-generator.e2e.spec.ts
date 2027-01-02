import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['restic-command-generator'].texts;

function exact(text: string) {
  return new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`);
}

const labelFor = (page: Page, label: string) => page.locator('label:visible').filter({ hasText: exact(label) }).first();
const field = (page: Page, label: string) => labelFor(page, label).locator('xpath=..').locator('input').first();
const customSelect = (page: Page, label: string) =>
  labelFor(page, label).locator('xpath=..').locator('.c-select-input').first();
const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title').getByText(title, { exact: true }) });

const script = (page: Page) => page.getByTestId('area-content').first();

async function shows(page: Page, expected: string) {
  await expect
    .poll(async () => (await script(page).innerText()).replace(/\r/g, '').trim(), { timeout: 15000 })
    .toBe(expected);
}

async function pick(page: Page, trigger: ReturnType<typeof customSelect>, option: string) {
  await trigger.click();
  const entry = page.locator('.c-select-dropdown-option:visible').filter({ hasText: exact(option) }).first();
  await expect(entry).toBeVisible();
  await entry.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
}

async function pickLabeled(page: Page, label: string, option: string) {
  await pick(page, customSelect(page, label), option);
}

async function pickOperation(page: Page, option: string) {
  await pick(page, card(page, tool['title-operation']).locator('.c-select-input'), option);
}

const checkbox = (page: Page, label: string) =>
  page.locator('.n-checkbox:visible').filter({ hasText: exact(label) }).first();

async function setCheckbox(page: Page, label: string, checked: boolean) {
  const control = checkbox(page, label);
  const isChecked = ((await control.getAttribute('class')) ?? '').includes('n-checkbox--checked');
  if (isChecked !== checked) {
    await control.click();
  }
  if (checked) {
    await expect(control).toHaveClass(/n-checkbox--checked/);
  } else {
    await expect(control).not.toHaveClass(/n-checkbox--checked/);
  }
}

async function addDynamic(page: Page, label: string, placeholder: string, value: string) {
  const list = labelFor(page, label).locator('xpath=..').locator('.n-dynamic-input').first();
  await list.getByRole('button').last().click();
  await list.getByPlaceholder(placeholder, { exact: true }).last().fill(value);
}

async function reset(page: Page) {
  await card(page, tool['title-output'])
    .getByRole('button', { name: tool['button-reset'], exact: true })
    .click();
}

const DEFAULT_REPO = 's3:s3.us-west-004.backblazeb2.com/my-backup-bucket/backrest';
const DEFAULT_ENV = [
  "read -rsp 'RESTIC_PASSWORD: ' RESTIC_PASSWORD && echo && export RESTIC_PASSWORD",
  "export AWS_ACCESS_KEY_ID='<key ID>'",
  "read -rsp 'AWS_SECRET_ACCESS_KEY: ' AWS_SECRET_ACCESS_KEY && echo && export AWS_SECRET_ACCESS_KEY",
].join('\n');

const defaultScript = `${DEFAULT_ENV}\n\nrestic \\\n  -r ${DEFAULT_REPO} \\\n  restore \\\n  --target /mnt/restore \\\n  latest`;

test.describe('Network - restic-command-generator', () => {
  test('builds the default script, output formats, warnings and every repository and password mode', async ({
    page,
  }) => {
    await page.goto('/restic-command-generator');
    await shows(page, defaultScript);
    await expect(checkbox(page, tool['label-include-environment'])).toHaveClass(/n-checkbox--checked/);
    await expect(checkbox(page, tool['label-multiline'])).toHaveClass(/n-checkbox--checked/);
    await expect(
      card(page, tool['title-output']).locator('.c-alert').getByText(tool['warning-target'], { exact: true }),
    ).toBeVisible();

    await setCheckbox(page, tool['label-include-environment'], false);
    await setCheckbox(page, tool['label-multiline'], false);
    await shows(page, `restic -r ${DEFAULT_REPO} restore --target /mnt/restore latest`);
    await setCheckbox(page, tool['label-include-environment'], true);
    await setCheckbox(page, tool['label-multiline'], true);
    await shows(page, defaultScript);

    // Repository mode environment variable.
    await pickLabeled(page, tool['label-repository-mode'], tool['repository-env']);
    await setCheckbox(page, tool['label-multiline'], false);
    await shows(
      page,
      [
        `export RESTIC_REPOSITORY=${DEFAULT_REPO}`,
        "read -rsp 'RESTIC_PASSWORD: ' RESTIC_PASSWORD && echo && export RESTIC_PASSWORD",
        "export AWS_ACCESS_KEY_ID='<key ID>'",
        "read -rsp 'AWS_SECRET_ACCESS_KEY: ' AWS_SECRET_ACCESS_KEY && echo && export AWS_SECRET_ACCESS_KEY",
        '',
        'restic restore --target /mnt/restore latest',
      ].join('\n'),
    );
    await pickLabeled(page, tool['label-repository-mode'], tool['repository-flag']);
    await setCheckbox(page, tool['label-multiline'], true);

    // Every backend URI, including edited fields and shell quoting.
    await pickLabeled(page, tool['label-backend'], tool['backend-local']);
    await expect(field(page, tool['label-repository-uri'])).toHaveValue('/mnt/backups/restic-repo');
    await field(page, tool['label-local-path']).fill("/data/my backups/o'brien");
    await expect(field(page, tool['label-repository-uri'])).toHaveValue("/data/my backups/o'brien");
    await shows(
      page,
      [
        "read -rsp 'RESTIC_PASSWORD: ' RESTIC_PASSWORD && echo && export RESTIC_PASSWORD",
        '',
        "restic \\\n  -r '/data/my backups/o'\\''brien' \\\n  restore \\\n  --target /mnt/restore \\\n  latest",
      ].join('\n'),
    );

    await pickLabeled(page, tool['label-backend'], tool['backend-s3']);
    await field(page, tool['label-endpoint']).fill('https://s3.eu-central-003.backblazeb2.com/');
    await field(page, tool['label-bucket']).fill('/bucket/');
    await field(page, tool['label-prefix']).fill('/nested/path/');
    await expect(field(page, tool['label-repository-uri'])).toHaveValue(
      's3:s3.eu-central-003.backblazeb2.com/bucket/nested/path',
    );

    await pickLabeled(page, tool['label-backend'], tool['backend-b2']);
    await expect(field(page, tool['label-repository-uri'])).toHaveValue('b2:my-backup-bucket:backrest');

    await pickLabeled(page, tool['label-backend'], tool['backend-sftp']);
    await expect(field(page, tool['label-repository-uri'])).toHaveValue('sftp:backup@nas.lan:/srv/restic-repo');
    await field(page, tool['label-port']).fill('2222');
    await expect(field(page, tool['label-repository-uri'])).toHaveValue('sftp://backup@nas.lan:2222//srv/restic-repo');
    await field(page, tool['label-port']).fill('');

    await pickLabeled(page, tool['label-backend'], tool['backend-rest']);
    await expect(field(page, tool['label-repository-uri'])).toHaveValue('rest:https://restic.lan:8000/');

    await pickLabeled(page, tool['label-backend'], tool['backend-rclone']);
    await expect(field(page, tool['label-repository-uri'])).toHaveValue('rclone:b2-remote:my-backup-bucket/backrest');

    await pickLabeled(page, tool['label-backend'], tool['backend-azure']);
    await expect(field(page, tool['label-repository-uri'])).toHaveValue('azure:my-container:/backrest');

    await pickLabeled(page, tool['label-backend'], tool['backend-gs']);
    await expect(field(page, tool['label-repository-uri'])).toHaveValue('gs:my-backup-bucket:/backrest');

    await pickLabeled(page, tool['label-backend'], tool['backend-raw']);
    await field(page, tool['label-raw-repository']).fill('swift:container:/repo');
    await expect(field(page, tool['label-repository-uri'])).toHaveValue('swift:container:/repo');

    // B2 environment mode with placeholders, account id, repository env and warnings.
    await pickLabeled(page, tool['label-backend'], tool['backend-b2']);
    await pickLabeled(page, tool['label-repository-mode'], tool['repository-env']);
    await pickLabeled(page, tool['label-password'], tool['password-placeholder']);
    await pickLabeled(page, tool['label-credentials'], tool['credentials-placeholder']);
    await field(page, tool['label-account-id']).fill('0026b1c');
    await setCheckbox(page, tool['label-multiline'], false);
    await shows(
      page,
      [
        'export RESTIC_REPOSITORY=b2:my-backup-bucket:backrest',
        "export RESTIC_PASSWORD='<repository password>'",
        'export B2_ACCOUNT_ID=0026b1c',
        "export B2_ACCOUNT_KEY='<application key>'",
        '',
        'restic restore --target /mnt/restore latest',
      ].join('\n'),
    );
    await expect(
      card(page, tool['title-output']).locator('.c-alert').getByText(tool['warning-history'], { exact: true }),
    ).toBeVisible();

    // Password flags, credentials none, and warnings for restore options.
    await pickLabeled(page, tool['label-repository-mode'], tool['repository-flag']);
    await pickLabeled(page, tool['label-password'], tool['password-file']);
    await field(page, tool['label-password-file']).fill('/etc/restic.pass');
    await pickLabeled(page, tool['label-credentials'], tool['credentials-none']);
    await shows(page, 'restic -r b2:my-backup-bucket:backrest --password-file /etc/restic.pass restore --target /mnt/restore latest');

    await pickLabeled(page, tool['label-password'], tool['password-command']);
    await field(page, tool['label-password-command']).fill('pass show restic/repo');
    await shows(
      page,
      "restic -r b2:my-backup-bucket:backrest --password-command 'pass show restic/repo' restore --target /mnt/restore latest",
    );

    await pickLabeled(page, tool['label-password'], tool['password-none']);
    await shows(page, 'restic -r b2:my-backup-bucket:backrest restore --target /mnt/restore latest');

    await setCheckbox(page, tool['label-delete'], true);
    await setCheckbox(page, tool['label-dry-run'], true);
    const warnings = card(page, tool['title-output']).locator('.c-alert');
    await expect(warnings).toContainText([
      tool['warning-target'],
      tool['warning-delete'],
      tool['warning-restic-version'],
    ]);

    await reset(page);
    await expect(field(page, tool['label-repository-uri'])).toHaveValue(DEFAULT_REPO);
    await setCheckbox(page, tool['label-multiline'], true);
    await shows(page, defaultScript);
    await expect(card(page, tool['title-output']).locator('.c-alert')).toHaveCount(1);
  });

  test('covers every operation, option and filter', async ({ page }) => {
    await page.goto('/restic-command-generator');
    await setCheckbox(page, tool['label-include-environment'], false);
    await setCheckbox(page, tool['label-multiline'], false);

    // Restore with every option.
    await field(page, tool['label-target']).fill('/srv/restore');
    await field(page, tool['label-snapshot-id']).fill('4bba301e');
    await field(page, tool['label-subfolder']).fill('/var/lib/postgresql');
    await addDynamic(page, tool['label-include'], tool['placeholder-include'], '/home/me/documents/**/*.pdf');
    await addDynamic(page, tool['label-exclude'], tool['placeholder-exclude'], '/home/me/documents/tmp');
    await pickLabeled(page, tool['label-overwrite'], tool['overwrite-if-newer']);
    await setCheckbox(page, tool['label-delete'], true);
    await setCheckbox(page, tool['label-sparse'], true);
    await setCheckbox(page, tool['label-verify'], true);
    await setCheckbox(page, tool['label-dry-run'], true);
    await field(page, tool['label-plan']).fill('daily-docs');
    await field(page, tool['label-instance']).fill('homelab');
    await field(page, tool['label-filter-host']).fill('homelab');
    await addDynamic(page, tool['label-tags'], tool['placeholder-tag'], 'manual');
    await addDynamic(page, tool['label-filter-paths'], tool['placeholder-path'], '/home/me/documents');
    await shows(
      page,
      `restic -r ${DEFAULT_REPO} restore --target /srv/restore --include '/home/me/documents/**/*.pdf' --exclude /home/me/documents/tmp ` +
        '--overwrite if-newer --delete --sparse --verify --dry-run --host homelab ' +
        '--tag plan:daily-docs,created-by:homelab --tag manual --path /home/me/documents 4bba301e:/var/lib/postgresql',
    );
    await setCheckbox(page, tool['label-case-insensitive'], true);
    await shows(
      page,
      `restic -r ${DEFAULT_REPO} restore --target /srv/restore --iinclude '/home/me/documents/**/*.pdf' --iexclude /home/me/documents/tmp ` +
        '--overwrite if-newer --delete --sparse --verify --dry-run --host homelab ' +
        '--tag plan:daily-docs,created-by:homelab --tag manual --path /home/me/documents 4bba301e:/var/lib/postgresql',
    );
    const restoreWarnings = card(page, tool['title-output']).locator('.c-alert');
    await expect(restoreWarnings).toContainText([tool['warning-target'], tool['warning-delete'], tool['warning-restic-version']]);

    // Dump.
    await reset(page);
    await pickOperation(page, tool['operation-dump']);
    await shows(page, `restic -r ${DEFAULT_REPO} dump latest /etc/hosts`);
    await field(page, tool['label-dump-path']).fill('/etc/nginx/nginx.conf');
    await field(page, tool['label-output-file']).fill('./nginx.conf');
    await shows(page, `restic -r ${DEFAULT_REPO} dump latest /etc/nginx/nginx.conf > ./nginx.conf`);
    await field(page, tool['label-output-file']).fill('');
    for (const [key, archive] of [
      ['archive-tar', 'tar'],
      ['archive-zip', 'zip'],
      ['archive-none', 'none'],
    ] as const) {
      await pickLabeled(page, tool['label-archive'], tool[key]);
      await shows(
        page,
        archive === 'none'
          ? `restic -r ${DEFAULT_REPO} dump latest /etc/nginx/nginx.conf`
          : `restic -r ${DEFAULT_REPO} dump --archive ${archive} latest /etc/nginx/nginx.conf`,
      );
    }

    // Mount.
    await reset(page);
    await pickOperation(page, tool['operation-mount']);
    await shows(page, `restic -r ${DEFAULT_REPO} mount /mnt/restic`);
    await setCheckbox(page, tool['label-allow-other'], true);
    await field(page, tool['label-mount-point']).fill('/media/backup');
    await shows(page, `restic -r ${DEFAULT_REPO} mount --allow-other /media/backup`);
    await expect(card(page, tool['title-output']).locator('.c-alert').getByText(tool['warning-mount'], { exact: true })).toBeVisible();

    // Snapshots with every filter.
    await reset(page);
    await pickOperation(page, tool['operation-snapshots']);
    await shows(page, `restic -r ${DEFAULT_REPO} snapshots`);
    await setCheckbox(page, tool['label-compact'], true);
    await field(page, tool['label-plan']).fill('daily-docs');
    await field(page, tool['label-instance']).fill('homelab');
    await field(page, tool['label-filter-host']).fill('homelab');
    await addDynamic(page, tool['label-tags'], tool['placeholder-tag'], 'manual');
    await addDynamic(page, tool['label-filter-paths'], tool['placeholder-path'], '/home/me');
    await shows(
      page,
      `restic -r ${DEFAULT_REPO} snapshots --compact --host homelab --tag plan:daily-docs,created-by:homelab --tag manual --path /home/me`,
    );

    // Ls.
    await reset(page);
    await pickOperation(page, tool['operation-ls']);
    await shows(page, `restic -r ${DEFAULT_REPO} ls --long latest`);
    await setCheckbox(page, tool['label-long'], false);
    await setCheckbox(page, tool['label-recursive'], true);
    await field(page, tool['label-ls-directory']).fill('/home/me/documents');
    await field(page, tool['label-snapshot-id']).fill('4bba301e');
    await field(page, tool['label-subfolder']).fill('/etc');
    await shows(page, `restic -r ${DEFAULT_REPO} ls --recursive 4bba301e:/etc /home/me/documents`);

    // Find.
    await reset(page);
    await pickOperation(page, tool['operation-find']);
    await shows(page, `restic -r ${DEFAULT_REPO} find '*.conf'`);
    await setCheckbox(page, tool['label-long'], true);
    await setCheckbox(page, tool['label-case-insensitive'], true);
    await setCheckbox(page, tool['label-restrict-snapshot'], true);
    await field(page, tool['label-snapshot-id']).fill('4bba301e');
    await shows(page, `restic -r ${DEFAULT_REPO} find --long --ignore-case --snapshot 4bba301e '*.conf'`);
    await field(page, tool['label-find-pattern']).fill('notes.txt');
    await shows(page, `restic -r ${DEFAULT_REPO} find --long --ignore-case --snapshot 4bba301e notes.txt`);

    // Diff.
    await reset(page);
    await pickOperation(page, tool['operation-diff']);
    await shows(page, `restic -r ${DEFAULT_REPO} diff latest latest`);
    await field(page, tool['label-snapshot-id']).fill('4bba301e');
    await setCheckbox(page, tool['label-metadata'], true);
    await shows(page, `restic -r ${DEFAULT_REPO} diff --metadata 4bba301e latest`);

    // Check.
    await reset(page);
    await pickOperation(page, tool['operation-check']);
    await shows(page, `restic -r ${DEFAULT_REPO} check`);
    await field(page, tool['label-read-data-subset']).fill('5%');
    await expect(checkbox(page, tool['label-read-data'])).toHaveClass(/n-checkbox--disabled/);
    await shows(page, `restic -r ${DEFAULT_REPO} check --read-data-subset=5%`);
    await field(page, tool['label-read-data-subset']).fill('');
    await setCheckbox(page, tool['label-read-data'], true);
    await setCheckbox(page, tool['label-check-unused'], true);
    await setCheckbox(page, tool['label-with-cache'], true);
    await shows(page, `restic -r ${DEFAULT_REPO} check --read-data --check-unused --with-cache`);

    // Stats with every counting mode.
    await reset(page);
    await pickOperation(page, tool['operation-stats']);
    await shows(page, `restic -r ${DEFAULT_REPO} stats --mode restore-size latest`);
    await setCheckbox(page, tool['label-stats-all'], true);
    for (const [key, mode] of [
      ['stats-restore-size', 'restore-size'],
      ['stats-files-by-contents', 'files-by-contents'],
      ['stats-raw-data', 'raw-data'],
      ['stats-blobs-per-file', 'blobs-per-file'],
    ] as const) {
      await pickLabeled(page, tool['label-stats-mode'], tool[key]);
      await shows(page, `restic -r ${DEFAULT_REPO} stats --mode ${mode}`);
    }

    // Unlock.
    await reset(page);
    await pickOperation(page, tool['operation-unlock']);
    await shows(page, `restic -r ${DEFAULT_REPO} unlock`);
    await setCheckbox(page, tool['label-remove-all'], true);
    await shows(page, `restic -r ${DEFAULT_REPO} unlock --remove-all`);
  });

  test('covers global options, extra arguments, the walkthrough and environment variants', async ({ page }) => {
    await page.goto('/restic-command-generator');
    await setCheckbox(page, tool['label-include-environment'], false);
    await setCheckbox(page, tool['label-multiline'], false);

    await field(page, tool['label-cache-dir']).fill('/var/cache/restic');
    await field(page, tool['label-limit-download']).fill('2048');
    await field(page, tool['label-retry-lock']).fill('5m');
    await addDynamic(page, tool['label-extra-options'], tool['placeholder-extra-option'], 's3.connections=4');
    await addDynamic(page, tool['label-extra-options'], tool['placeholder-extra-option'], 'connections=5');
    await field(page, tool['label-extra-arguments']).fill('--group-by host,tags');
    await setCheckbox(page, tool['label-no-cache'], true);
    await setCheckbox(page, tool['label-insecure-tls'], true);
    await setCheckbox(page, tool['label-json'], true);
    await setCheckbox(page, tool['label-quiet'], true);
    await setCheckbox(page, tool['label-verbose'], true);

    await pickOperation(page, tool['operation-snapshots']);
    await setCheckbox(page, tool['label-no-lock'], true);
    await field(page, tool['label-filter-host']).fill('homelab');
    await shows(
      page,
      `restic -r ${DEFAULT_REPO} --cache-dir /var/cache/restic --no-cache --no-lock --limit-download 2048 --retry-lock 5m ` +
        '--insecure-tls -o s3.connections=4 -o connections=5 --json --quiet --verbose snapshots --host homelab --group-by host,tags',
    );

    await pickOperation(page, tool['operation-check']);
    await shows(
      page,
      `restic -r ${DEFAULT_REPO} --cache-dir /var/cache/restic --no-cache --limit-download 2048 --retry-lock 5m ` +
        '--insecure-tls -o s3.connections=4 -o connections=5 --json --quiet --verbose check --group-by host,tags',
    );

    // Walkthrough always shows the five recovery steps.
    await reset(page);
    const walkthrough = page.getByTestId('area-content');
    await expect(walkthrough).toHaveCount(6);
    const expectedWalkthrough = [
      `restic -r ${DEFAULT_REPO} snapshots --compact`,
      `restic -r ${DEFAULT_REPO} find '*.conf'`,
      `restic -r ${DEFAULT_REPO} ls --long --recursive latest`,
      `restic -r ${DEFAULT_REPO} restore --target /mnt/restore --include /path/to/the/file latest`,
      `restic -r ${DEFAULT_REPO} mount /mnt/restic`,
    ];
    for (const [index, expected] of expectedWalkthrough.entries()) {
      await expect
        .poll(async () => (await walkthrough.nth(index + 1).innerText()).replace(/\r/g, '').trim(), { timeout: 15000 })
        .toBe(expected);
    }

    // S3 placeholders with account id, region, password placeholder and warnings.
    await setCheckbox(page, tool['label-include-environment'], true);
    await setCheckbox(page, tool['label-multiline'], true);
    await pickLabeled(page, tool['label-password'], tool['password-placeholder']);
    await pickLabeled(page, tool['label-credentials'], tool['credentials-placeholder']);
    await field(page, tool['label-account-id']).fill('AKIA123');
    await field(page, tool['label-region']).fill('us-west-004');
    await shows(
      page,
      [
        "export RESTIC_PASSWORD='<repository password>'",
        'export AWS_ACCESS_KEY_ID=AKIA123',
        "export AWS_SECRET_ACCESS_KEY='<application key>'",
        'export AWS_DEFAULT_REGION=us-west-004',
        '',
        'restic \\\n  -r s3:s3.us-west-004.backblazeb2.com/my-backup-bucket/backrest \\\n  restore \\\n  --target /mnt/restore \\\n  latest',
      ].join('\n'),
    );
    await expect(
      card(page, tool['title-output']).locator('.c-alert').getByText(tool['warning-history'], { exact: true }),
    ).toBeVisible();

    // Prompt credentials for S3 includes the region line too.
    await pickLabeled(page, tool['label-credentials'], tool['credentials-prompt']);
    await setCheckbox(page, tool['label-multiline'], false);
    await shows(
      page,
      [
        "export RESTIC_PASSWORD='<repository password>'",
        'export AWS_ACCESS_KEY_ID=AKIA123',
        "read -rsp 'AWS_SECRET_ACCESS_KEY: ' AWS_SECRET_ACCESS_KEY && echo && export AWS_SECRET_ACCESS_KEY",
        'export AWS_DEFAULT_REGION=us-west-004',
        '',
        `restic -r ${DEFAULT_REPO} restore --target /mnt/restore latest`,
      ].join('\n'),
    );

    await reset(page);
    await setCheckbox(page, tool['label-multiline'], true);
    await shows(page, defaultScript);
  });
});