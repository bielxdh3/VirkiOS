import { type Locator, type Page, expect, test } from '@playwright/test';

const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: title }) }).first();
const output = (page: Page) => card(page, 'Generated command').getByTestId('area-content');
const repositoryUriField = (page: Page) =>
  card(page, 'Repository').getByLabel('Repository URI', { exact: true }).last();
const field = (page: Page, cardTitle: string, label: string) =>
  card(page, cardTitle).getByLabel(label, { exact: true });
const checkbox = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true });
const operationTrigger = (page: Page) =>
  card(page, 'What do you want to do?').locator('.c-select-input');

async function expectCommand(page: Page, expected: string) {
  await expect.poll(async () => (await output(page).innerText()).trim()).toBe(expected);
}

async function expectCommandContains(page: Page, fragment: string) {
  await expect.poll(async () => (await output(page).innerText()).trim()).toContain(fragment);
}

async function expectCommandNotContains(page: Page, fragment: string) {
  await expect
    .poll(async () => (await output(page).innerText()).trim().includes(fragment))
    .toBe(false);
}

async function chooseIn(page: Page, trigger: Locator, option: string) {
  await trigger.click();
  const entry = page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toBeVisible();
  await entry.click();
  await expect(trigger).toContainText(option);
}

async function chooseLabeled(page: Page, label: string, option: string) {
  const trigger = page.getByText(label, { exact: true }).locator('..').locator('.c-select-input');
  await chooseIn(page, trigger, option);
}

async function chooseOperation(page: Page, option: string) {
  await chooseIn(page, operationTrigger(page), option);
}

async function setCheckbox(page: Page, name: string, checked: boolean) {
  const box = checkbox(page, name);
  if ((await box.isChecked()) !== checked) {
    await box.click();
  }
  if (checked) {
    await expect(box).toBeChecked();
  } else {
    await expect(box).not.toBeChecked();
  }
}

function dynamicList(page: Page, cardTitle: string, label: string) {
  return card(page, cardTitle).getByText(label, { exact: true }).locator('..').locator('.n-dynamic-input');
}

async function fillDynamic(
  page: Page,
  cardTitle: string,
  label: string,
  placeholder: string,
  values: string[],
) {
  const list = dynamicList(page, cardTitle, label);
  const rows = list.locator('.n-dynamic-input-item');
  for (let index = 0; index < values.length; index++) {
    if (index === 0) {
      if ((await rows.count()) === 0) {
        const create = list.getByRole('button');
        await expect(create).toHaveCount(1);
        await create.click();
      }
    } else {
      await rows.nth(0).locator('.n-dynamic-input-item__action button').nth(1).click();
    }
    await expect(rows).toHaveCount(index + 1);
    const input = rows.nth(index).getByPlaceholder(placeholder, { exact: true });
    await input.fill(values[index]);
    await input.blur();
  }
}

async function useLocalRepositoryWithoutEnvironment(page: Page) {
  await chooseLabeled(page, 'Backend', 'Local path or mounted disk');
  await field(page, 'Repository', 'Repository path').fill('/srv/backup/repo');
  await chooseLabeled(page, 'Repository password', 'Already set in my environment');
  await setCheckbox(page, 'One argument per line', false);
}

const defaultEnvironment = [
  "read -rsp 'RESTIC_PASSWORD: ' RESTIC_PASSWORD && echo && export RESTIC_PASSWORD",
  "export AWS_ACCESS_KEY_ID='<key ID>'",
  "read -rsp 'AWS_SECRET_ACCESS_KEY: ' AWS_SECRET_ACCESS_KEY && echo && export AWS_SECRET_ACCESS_KEY",
].join('\n');
const defaultRepository = 's3:s3.us-west-004.backblazeb2.com/my-backup-bucket/backrest';

test.describe('Tool - Restic Command Generator', () => {
  test('renders the default script, both output formats, warnings and the recovery walkthrough', async ({ page }) => {
    await page.goto('/restic-command-generator');

    const defaultCommand = [
      'restic \\',
      `  -r ${defaultRepository} \\`,
      '  restore \\',
      '  --target /mnt/restore \\',
      '  latest',
    ].join('\n');
    await expectCommand(page, `${defaultEnvironment}\n\n${defaultCommand}`);
    await expect(repositoryUriField(page)).toHaveValue(defaultRepository);
    await expect(page.getByText(/restore recreates the full path of every file under the target directory/))
      .toBeVisible();
    await expect(page.getByText(/Placeholder exports stay in your shell history/)).toHaveCount(0);
    await expect(page.getByText(/mount needs FUSE, exposes the snapshots read-only/)).toHaveCount(0);

    await setCheckbox(page, 'One argument per line', false);
    const singleLine = `restic -r ${defaultRepository} restore --target /mnt/restore latest`;
    await expectCommand(page, `${defaultEnvironment}\n\n${singleLine}`);

    await setCheckbox(page, 'Include the environment setup', false);
    await expectCommand(page, singleLine);

    await setCheckbox(page, 'Include the environment setup', true);
    await chooseLabeled(page, 'Repository password', 'RESTIC_PASSWORD export with a placeholder');
    const placeholderEnvironment = [
      "export RESTIC_PASSWORD='<repository password>'",
      "export AWS_ACCESS_KEY_ID='<key ID>'",
      "read -rsp 'AWS_SECRET_ACCESS_KEY: ' AWS_SECRET_ACCESS_KEY && echo && export AWS_SECRET_ACCESS_KEY",
    ].join('\n');
    await expectCommand(page, `${placeholderEnvironment}\n\n${singleLine}`);
    await expect(page.getByText(/Placeholder exports stay in your shell history/)).toBeVisible();

    const walkthrough = card(page, 'Recovery walkthrough').getByTestId('area-content');
    await expect(walkthrough).toHaveCount(5);
    const expectedWalkthrough = [
      `restic -r ${defaultRepository} snapshots --compact`,
      `restic -r ${defaultRepository} find '*.conf'`,
      `restic -r ${defaultRepository} ls --long --recursive latest`,
      `restic -r ${defaultRepository} restore --target /mnt/restore --include /path/to/the/file latest`,
      `restic -r ${defaultRepository} mount /mnt/restic`,
    ];
    for (const [index, expected] of expectedWalkthrough.entries()) {
      await expect.poll(async () => (await walkthrough.nth(index).innerText()).trim()).toBe(expected);
    }
    await expect(page.getByText(/The usual sequence when the repository is all that is left/)).toBeVisible();
  });

  test('supports every storage backend, repository mode, secret mode and environment output', async ({ page }) => {
    await page.goto('/restic-command-generator');

    const repository = card(page, 'Repository');
    await field(page, 'Repository', 'Endpoint').fill('https://s3.eu-central-003.backblazeb2.com/');
    await field(page, 'Repository', 'Bucket').fill('/bucket/');
    await field(page, 'Repository', 'Path in the bucket').fill('/nested/path/');
    await field(page, 'Repository', 'Region (optional)').fill('eu-central-003');
    const customS3 = 's3:s3.eu-central-003.backblazeb2.com/bucket/nested/path';
    await expect(repositoryUriField(page)).toHaveValue(customS3);
    await expectCommandContains(page, 'export AWS_DEFAULT_REGION=eu-central-003');

    await chooseLabeled(page, 'Repository passed as', 'RESTIC_REPOSITORY environment variable');
    const envModeScript = [
      `export RESTIC_REPOSITORY=${customS3}`,
      "read -rsp 'RESTIC_PASSWORD: ' RESTIC_PASSWORD && echo && export RESTIC_PASSWORD",
      "export AWS_ACCESS_KEY_ID='<key ID>'",
      "read -rsp 'AWS_SECRET_ACCESS_KEY: ' AWS_SECRET_ACCESS_KEY && echo && export AWS_SECRET_ACCESS_KEY",
      'export AWS_DEFAULT_REGION=eu-central-003',
      '',
      'restic \\',
      '  restore \\',
      '  --target /mnt/restore \\',
      '  latest',
    ].join('\n');
    await expectCommand(page, envModeScript);
    await chooseLabeled(page, 'Repository passed as', '-r flag on every command');

    await chooseLabeled(page, 'Backend credentials', 'Export them with placeholders');
    await card(page, 'Repository').getByLabel('Key ID / account name', { exact: true }).fill('AKIA123');
    const placeholderScript = [
      "read -rsp 'RESTIC_PASSWORD: ' RESTIC_PASSWORD && echo && export RESTIC_PASSWORD",
      'export AWS_ACCESS_KEY_ID=AKIA123',
      "export AWS_SECRET_ACCESS_KEY='<application key>'",
      'export AWS_DEFAULT_REGION=eu-central-003',
      '',
      'restic \\',
      `  -r ${customS3} \\`,
      '  restore \\',
      '  --target /mnt/restore \\',
      '  latest',
    ].join('\n');
    await expectCommand(page, placeholderScript);
    await expect(page.getByText(/Placeholder exports stay in your shell history/)).toBeVisible();

    await chooseLabeled(page, 'Repository password', 'Already set in my environment');
    await chooseLabeled(page, 'Backend', 'Local path or mounted disk');
    await expect(page.getByText(/Placeholder exports stay in your shell history/)).toHaveCount(0);
    await chooseLabeled(page, 'Backend', 'S3 compatible (Backblaze B2, MinIO, Wasabi, AWS…)');
    await expect(page.getByText(/Placeholder exports stay in your shell history/)).toBeVisible();
    await chooseLabeled(page, 'Backend credentials', 'Already set in my environment');
    await expect(page.getByText(/Placeholder exports stay in your shell history/)).toHaveCount(0);
    await expect(card(page, 'Repository').getByLabel('Key ID / account name', { exact: true })).toHaveCount(0);
    await expectCommandNotContains(page, 'AWS_');
    await expect(repository).toBeVisible();

    await chooseLabeled(page, 'Repository password', '--password-file');
    await field(page, 'Repository', 'Password file').fill('/run/secrets/restic-pass');
    await expectCommandContains(page, '--password-file /run/secrets/restic-pass');
    await expectCommandNotContains(page, 'RESTIC_PASSWORD');

    await chooseLabeled(page, 'Repository password', '--password-command');
    await expect(field(page, 'Repository', 'Password command')).toHaveValue('pass show restic/repo');
    await expectCommandContains(page, "--password-command 'pass show restic/repo'");
    await field(page, 'Repository', 'Password command').fill('cat /run/secrets/restic-pass');
    await expectCommandContains(page, "--password-command 'cat /run/secrets/restic-pass'");

    await chooseLabeled(page, 'Repository password', 'RESTIC_PASSWORD export with a placeholder');
    await expectCommandContains(page, "export RESTIC_PASSWORD='<repository password>'");
    await expect(page.getByText(/Placeholder exports stay in your shell history/)).toBeVisible();
    await chooseLabeled(page, 'Repository password', 'Already set in my environment');
    await expectCommandNotContains(page, 'RESTIC_PASSWORD');
    await expect(page.getByText(/Placeholder exports stay in your shell history/)).toHaveCount(0);
    await chooseLabeled(page, 'Repository password', 'Prompt for it in the shell (read -rs, stays out of the history)');
    await expectCommandContains(page, "read -rsp 'RESTIC_PASSWORD: ' RESTIC_PASSWORD");
    await chooseLabeled(page, 'Repository password', 'Already set in my environment');
    await chooseLabeled(page, 'Backend credentials', 'Prompt for the secret in the shell');

    await chooseLabeled(page, 'Backend', 'Backblaze B2 (native)');
    await field(page, 'Repository', 'Bucket').fill('b2-bucket');
    await field(page, 'Repository', 'Path in the bucket').fill('/nested/');
    await expect(repositoryUriField(page)).toHaveValue('b2:b2-bucket:nested');
    await expectCommandContains(page, '-r b2:b2-bucket:nested');

    await chooseLabeled(page, 'Backend', 'Local path or mounted disk');
    await field(page, 'Repository', 'Repository path').fill('/srv/restic-repo');
    await expect(repositoryUriField(page)).toHaveValue('/srv/restic-repo');
    await expectCommandContains(page, '-r /srv/restic-repo');

    await chooseLabeled(page, 'Backend', 'SFTP');
    await field(page, 'Repository', 'User').fill('backup');
    await field(page, 'Repository', 'Host').fill('nas.example');
    await field(page, 'Repository', 'Port (optional)').fill('2222');
    await field(page, 'Repository', 'Repository path').fill('/srv/repo');
    await expect(repositoryUriField(page)).toHaveValue('sftp://backup@nas.example:2222//srv/repo');
    await expectCommandContains(page, '-r sftp://backup@nas.example:2222//srv/repo');
    await field(page, 'Repository', 'Port (optional)').fill('');
    await expect(repositoryUriField(page)).toHaveValue('sftp:backup@nas.example:/srv/repo');
    await expectCommandContains(page, '-r sftp:backup@nas.example:/srv/repo');

    await chooseLabeled(page, 'Backend', 'restic REST server');
    await field(page, 'Repository', 'Server URL').fill('https://restic.example:8000');
    await expect(repositoryUriField(page)).toHaveValue('rest:https://restic.example:8000');
    await expectCommandContains(page, '-r rest:https://restic.example:8000');

    await chooseLabeled(page, 'Backend', 'Rclone');
    await field(page, 'Repository', 'Rclone remote and path').fill('remote:repo');
    await expect(repositoryUriField(page)).toHaveValue('rclone:remote:repo');
    await expectCommandContains(page, '-r rclone:remote:repo');

    await chooseLabeled(page, 'Backend', 'Azure Blob Storage');
    await field(page, 'Repository', 'Container').fill('azure-container');
    await field(page, 'Repository', 'Path in the bucket').fill('nested');
    await expect(repositoryUriField(page)).toHaveValue('azure:azure-container:/nested');
    await expectCommandContains(page, '-r azure:azure-container:/nested');

    await chooseLabeled(page, 'Backend', 'Google Cloud Storage');
    await field(page, 'Repository', 'Bucket').fill('gs-bucket');
    await field(page, 'Repository', 'Path in the bucket').fill('nested');
    await expect(repositoryUriField(page)).toHaveValue('gs:gs-bucket:/nested');
    await expectCommandContains(page, '-r gs:gs-bucket:/nested');

    await chooseLabeled(page, 'Backend', 'Other (raw repository URI)');
    await repository.getByLabel('Repository URI', { exact: true }).first().fill('swift:container:/repo');
    await expect(repositoryUriField(page)).toHaveValue('swift:container:/repo');
    await expectCommandContains(page, '-r swift:container:/repo');
  });

  test('covers every operation, option, dynamic list, global flag and reset', async ({ page }) => {
    await page.goto('/restic-command-generator');
    await useLocalRepositoryWithoutEnvironment(page);
    await expectCommand(page, 'restic -r /srv/backup/repo restore --target /mnt/restore latest');

    await field(page, 'Snapshot selection', 'Snapshot ID').fill('4bba301e');
    await field(page, 'Snapshot selection', 'Only this subfolder of the snapshot').fill('/var/lib/postgresql');
    await field(page, 'Snapshot selection', 'Backrest plan ID').fill('daily-docs');
    await field(page, 'Snapshot selection', 'Backrest instance ID').fill('homelab');
    await field(page, 'Snapshot selection', 'Host').fill('homelab');
    await fillDynamic(page, 'Snapshot selection', 'Extra tags', 'manual', ['manual', 'pre-upgrade']);
    await fillDynamic(page, 'Snapshot selection', 'Paths', '/home/me/documents', ['/home/me/documents']);
    await field(page, 'Restore options', 'Target directory').fill('/srv/restore');
    await fillDynamic(
      page,
      'Restore options',
      'Restore only these paths or patterns',
      '/home/me/documents/**/*.pdf',
      ['/home/me/documents/**/*.pdf'],
    );
    await fillDynamic(
      page,
      'Restore options',
      'Exclude these paths or patterns',
      '**/node_modules',
      ['**/node_modules'],
    );
    await chooseLabeled(page, 'Overwrite existing files', 'if-newer');
    await setCheckbox(page, 'Case insensitive patterns', true);
    await setCheckbox(page, 'Dry run', true);
    await setCheckbox(page, 'Verify restored files', true);
    await setCheckbox(page, 'Write sparse files', true);
    await setCheckbox(page, 'Delete files missing from the snapshot', true);
    await expectCommand(
      page,
      "restic -r /srv/backup/repo restore --target /srv/restore --iinclude '/home/me/documents/**/*.pdf' "
        + "--iexclude '**/node_modules' --overwrite if-newer --delete --sparse --verify --dry-run "
        + '--host homelab --tag plan:daily-docs,created-by:homelab --tag manual --tag pre-upgrade '
        + '--path /home/me/documents 4bba301e:/var/lib/postgresql',
    );
    await expect(page.getByText(/restore recreates the full path of every file under the target directory/))
      .toBeVisible();
    await expect(page.getByText(/--delete removes the files of the target directory that are not in the snapshot/))
      .toBeVisible();
    await expect(page.getByText(/--dry-run, --delete and --overwrite require restic 0.17 or newer/))
      .toBeVisible();
    await expect(page.getByText(/Placeholder exports stay in your shell history/)).toHaveCount(0);

    await card(page, 'Generated command').getByRole('button', { name: 'Reset to defaults', exact: true }).click();
    await expectCommand(page, `${defaultEnvironment}\n\nrestic -r ${defaultRepository} restore --target /mnt/restore latest`);
    await expect(field(page, 'Snapshot selection', 'Snapshot ID')).toHaveValue('latest');
    await expect(dynamicList(page, 'Snapshot selection', 'Extra tags').locator('.n-dynamic-input-item'))
      .toHaveCount(0);
    await expect(dynamicList(page, 'Snapshot selection', 'Paths').locator('.n-dynamic-input-item'))
      .toHaveCount(0);

    await useLocalRepositoryWithoutEnvironment(page);
    await chooseOperation(page, 'dump — stream one file or folder out of a snapshot');
    await field(page, 'Snapshot selection', 'Snapshot ID').fill('4bba301e');
    await field(page, 'Snapshot selection', 'Only this subfolder of the snapshot').fill('/etc');
    await field(page, 'Dump options', 'File or folder inside the snapshot').fill('/etc/nginx/nginx.conf');
    await field(page, 'Dump options', 'Redirect to a local file (optional)').fill('./nginx.conf');
    await expectCommand(page, 'restic -r /srv/backup/repo dump 4bba301e:/etc /etc/nginx/nginx.conf > ./nginx.conf');
    await chooseLabeled(page, 'Archive format', 'tar');
    await expectCommand(
      page,
      'restic -r /srv/backup/repo dump --archive tar 4bba301e:/etc /etc/nginx/nginx.conf > ./nginx.conf',
    );
    await chooseLabeled(page, 'Archive format', 'zip');
    await expectCommand(
      page,
      'restic -r /srv/backup/repo dump --archive zip 4bba301e:/etc /etc/nginx/nginx.conf > ./nginx.conf',
    );
    await field(page, 'Dump options', 'Redirect to a local file (optional)').fill('');
    await field(page, 'Dump options', 'File or folder inside the snapshot').fill('/home/me/documents');
    await expectCommand(page, 'restic -r /srv/backup/repo dump --archive zip 4bba301e:/etc /home/me/documents');

    await chooseOperation(page, 'mount — browse the repository as a filesystem');
    await expect(card(page, 'Snapshot selection').getByLabel('Snapshot ID', { exact: true })).toHaveCount(0);
    await expect(field(page, 'Snapshot selection', 'Backrest plan ID')).toBeVisible();
    await field(page, 'Mount options', 'Mount point').fill('/mnt/backup-mount');
    await setCheckbox(page, 'Allow other users to access the mount', true);
    await expectCommand(page, 'restic -r /srv/backup/repo mount --allow-other /mnt/backup-mount');
    await expect(page.getByText(/mount needs FUSE, exposes the snapshots read-only/)).toBeVisible();
    await setCheckbox(page, 'Allow other users to access the mount', false);
    await expectCommand(page, 'restic -r /srv/backup/repo mount /mnt/backup-mount');

    await chooseOperation(page, 'snapshots — list the snapshots of the repository');
    await expect(card(page, 'Snapshot selection').getByLabel('Snapshot ID', { exact: true })).toHaveCount(0);
    await setCheckbox(page, 'Compact output', true);
    await expectCommand(page, 'restic -r /srv/backup/repo snapshots --compact');
    await setCheckbox(page, 'Compact output', false);
    await expectCommand(page, 'restic -r /srv/backup/repo snapshots');

    await chooseOperation(page, 'ls — list the files inside a snapshot');
    await field(page, 'Snapshot selection', 'Snapshot ID').fill('latest');
    await field(page, 'Snapshot selection', 'Only this subfolder of the snapshot').fill('');
    await field(page, 'List options', 'Directory to list (optional)').fill('/home/me/documents');
    await expectCommand(page, 'restic -r /srv/backup/repo ls --long latest /home/me/documents');
    await setCheckbox(page, 'Long listing', false);
    await setCheckbox(page, 'Recursive', true);
    await expectCommand(page, 'restic -r /srv/backup/repo ls --recursive latest /home/me/documents');

    await chooseOperation(page, 'find — locate a file across snapshots');
    await expect(field(page, 'Snapshot selection', 'Only this subfolder of the snapshot')).toHaveCount(0);
    await field(page, 'Snapshot selection', 'Snapshot ID').fill('4bba301e');
    await field(page, 'Find options', 'Pattern').fill('*.kdbx');
    await setCheckbox(page, 'Long listing', true);
    await setCheckbox(page, 'Case insensitive patterns', true);
    await setCheckbox(page, 'Search only the selected snapshot', true);
    await expectCommand(
      page,
      "restic -r /srv/backup/repo find --long --ignore-case --snapshot 4bba301e '*.kdbx'",
    );

    await chooseOperation(page, 'diff — compare two snapshots');
    await field(page, 'Snapshot selection', 'Snapshot ID').fill('4bba301e');
    await field(page, 'Snapshot selection', 'Only this subfolder of the snapshot').fill('/etc');
    await field(page, 'Diff options', 'Compare with snapshot').fill('abc123');
    await setCheckbox(page, 'Report metadata changes too', true);
    await expectCommand(page, 'restic -r /srv/backup/repo diff --metadata 4bba301e:/etc abc123');
    await setCheckbox(page, 'Report metadata changes too', false);
    await expectCommand(page, 'restic -r /srv/backup/repo diff 4bba301e:/etc abc123');

    await chooseOperation(page, 'check — verify the integrity of the repository');
    await expect(card(page, 'Snapshot selection')).toHaveCount(0);
    await setCheckbox(page, 'Read and verify every pack file', true);
    await setCheckbox(page, 'Report unused blobs', true);
    await setCheckbox(page, 'Use the existing cache', true);
    await expectCommand(page, 'restic -r /srv/backup/repo check --read-data --check-unused --with-cache');
    await field(page, 'Check options', 'Read data subset').fill('5%');
    await expectCommand(
      page,
      'restic -r /srv/backup/repo check --read-data-subset=5% --check-unused --with-cache',
    );
    const readData = card(page, 'Check options').locator('.n-checkbox').filter({
      hasText: 'Read and verify every pack file',
    });
    await expect(readData).toHaveClass(/n-checkbox--disabled/);
    await field(page, 'Check options', 'Read data subset').fill('');
    await expectCommand(page, 'restic -r /srv/backup/repo check --read-data --check-unused --with-cache');
    await expect(readData).not.toHaveClass(/n-checkbox--disabled/);

    await chooseOperation(page, 'stats — size of a snapshot or of the repository');
    await field(page, 'Snapshot selection', 'Snapshot ID').fill('latest');
    await field(page, 'Snapshot selection', 'Only this subfolder of the snapshot').fill('');
    const statsModes = [
      ['restore-size — size of a restore', 'restore-size'],
      ['files-by-contents — unique files', 'files-by-contents'],
      ['raw-data — size before deduplication', 'raw-data'],
      ['blobs-per-file', 'blobs-per-file'],
    ];
    for (const [label, value] of statsModes) {
      if (label !== 'restore-size — size of a restore') {
        await chooseLabeled(page, 'Counting mode', label);
      }
      await expectCommand(page, `restic -r /srv/backup/repo stats --mode ${value} latest`);
    }
    await setCheckbox(page, 'All snapshots', true);
    await expectCommand(page, 'restic -r /srv/backup/repo stats --mode blobs-per-file');
    await expect(card(page, 'Snapshot selection').getByLabel('Snapshot ID', { exact: true })).toHaveCount(0);
    await expect(field(page, 'Snapshot selection', 'Backrest plan ID')).toBeVisible();
    await setCheckbox(page, 'All snapshots', false);
    await expect(field(page, 'Snapshot selection', 'Snapshot ID')).toHaveValue('latest');
    await expectCommand(page, 'restic -r /srv/backup/repo stats --mode blobs-per-file latest');

    await chooseOperation(page, 'unlock — remove stale locks');
    await expect(card(page, 'Snapshot selection')).toHaveCount(0);
    await expect(checkbox(page, '--no-lock')).toHaveCount(0);
    await setCheckbox(page, 'Remove every lock, including the ones in use', true);
    await expectCommand(page, 'restic -r /srv/backup/repo unlock --remove-all');
    await setCheckbox(page, 'Remove every lock, including the ones in use', false);
    await expectCommand(page, 'restic -r /srv/backup/repo unlock');

    await chooseOperation(page, 'snapshots — list the snapshots of the repository');
    await field(page, 'Global options', 'Cache directory').fill('/var/cache/restic');
    await field(page, 'Global options', 'Download limit (KiB/s)').fill('2048');
    await field(page, 'Global options', 'Retry a locked repository for').fill('5m');
    await fillDynamic(
      page,
      'Global options',
      'Backend options (-o)',
      's3.connections=4',
      ['s3.connections=4', 's3.region=eu-central-003'],
    );
    await expectCommandContains(page, '-o s3.connections=4 -o s3.region=eu-central-003');
    const extraOptions = dynamicList(page, 'Global options', 'Backend options (-o)');
    await extraOptions.locator('.n-dynamic-input-item').nth(1)
      .locator('.n-dynamic-input-item__action button').nth(0).click();
    await expect(extraOptions.locator('.n-dynamic-input-item')).toHaveCount(1);
    await field(page, 'Global options', 'Extra arguments (appended as-is)').fill('--group-by host,tags');
    await setCheckbox(page, '--no-lock', true);
    await setCheckbox(page, '--no-cache', true);
    await setCheckbox(page, '--insecure-tls', true);
    await setCheckbox(page, '--json', true);
    await setCheckbox(page, '--quiet', true);
    await setCheckbox(page, '--verbose', true);
    await expectCommand(
      page,
      'restic -r /srv/backup/repo --cache-dir /var/cache/restic --no-cache --no-lock '
        + '--limit-download 2048 --retry-lock 5m --insecure-tls -o s3.connections=4 --json --quiet --verbose '
        + 'snapshots --group-by host,tags',
    );
    await chooseOperation(page, 'check — verify the integrity of the repository');
    await expect(checkbox(page, '--no-lock')).toHaveCount(0);
    await expectCommandNotContains(page, '--no-lock');
    await chooseOperation(page, 'snapshots — list the snapshots of the repository');
    await expect(checkbox(page, '--no-lock')).toBeVisible();
    await expectCommandContains(page, '--no-lock');
  });

  test('quotes shell metacharacters and single quotes in generated arguments', async ({ page }) => {
    await page.goto('/restic-command-generator');
    await useLocalRepositoryWithoutEnvironment(page);

    await field(page, 'Snapshot selection', 'Snapshot ID').fill('latest; touch /tmp/pwned');
    await field(page, 'Restore options', 'Target directory').fill("/mnt/restore's $(echo hi)");
    await expectCommand(
      page,
      "restic -r /srv/backup/repo restore --target '/mnt/restore'\\''s $(echo hi)' 'latest; touch /tmp/pwned'",
    );

    await chooseLabeled(page, 'Backend', 'Other (raw repository URI)');
    const repository = card(page, 'Repository');
    await repository.getByLabel('Repository URI', { exact: true }).first()
      .fill('swift:container:/repo && echo pwned');
    await expectCommand(
      page,
      "restic -r 'swift:container:/repo && echo pwned' restore --target '/mnt/restore'\\''s $(echo hi)' "
        + "'latest; touch /tmp/pwned'",
    );
  });
});