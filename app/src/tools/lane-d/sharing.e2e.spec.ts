import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });

async function chooseCSelect(page: Page, label: string, option: string) {
  const trigger = page.getByText(label, { exact: true }).locator('..').locator('.c-select-input');
  await trigger.click();
  await page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true }).click();
  await expect(trigger).toContainText(option);
}

test.describe('Tool - Shamirs secret sharing', () => {
  const card = (page: Page, title: string) => page.getByText(title, { exact: true }).locator('..');
  const secretInput = (page: Page) => page.getByPlaceholder('Enter secret text', { exact: true });
  const sharesInput = (page: Page) => page.getByRole('textbox', { name: 'Your shares:', exact: true });
  const splitButton = (page: Page) => page.getByRole('button', { name: 'Split Secret', exact: true });
  const recombineButton = (page: Page) => page.getByRole('button', { name: 'Recombine', exact: true });

  async function setNumber(page: Page, label: string, value: string) {
    const input = formItem(page, label).locator('.n-input-number input');
    await input.fill(value);
    await input.press('Tab');
    await expect(input).toHaveValue(value);
  }

  async function readShares(page: Page) {
    const inputs = card(page, 'Generated Shares').locator('input');
    await expect(inputs.first()).toBeVisible();
    return inputs.evaluateAll(elements => elements.map(element => (element as HTMLInputElement).value));
  }

  function expectHexShares(shares: string[]) {
    expect(shares.length).toBeGreaterThan(0);
    for (const share of shares) {
      expect(share).toMatch(/^[0-9a-f]+$/);
      expect(share.length % 2).toBe(0);
      expect(share.length).toBeGreaterThan(0);
    }
    expect(new Set(shares).size).toBe(shares.length);
  }

  test('splits and recombines a text secret with a threshold subset, then hexadecimal and base64 secrets', async ({
    page,
  }) => {
    await page.goto('/shamirs-secret-sharing');
    await expect(card(page, 'Recombined secret').locator('input')).toHaveValue('');

    await secretInput(page).fill('super-secret');
    await splitButton(page).click();
    const textShares = await readShares(page);
    expect(textShares).toHaveLength(3);
    expectHexShares(textShares);

    await sharesInput(page).fill([textShares[0], textShares[2]].join('\n'));
    await recombineButton(page).click();
    await expect.poll(async () => card(page, 'Recombined secret').locator('input').inputValue()).toBe('super-secret');

    await chooseCSelect(page, 'Secret Mode:', 'Hexadecimal');
    await setNumber(page, 'Threshold (minimum shares to recover):', '3');
    await setNumber(page, 'Number of shares:', '5');
    await secretInput(page).fill('deadbeef');
    await splitButton(page).click();
    await expect(card(page, 'Generated Shares').locator('input')).toHaveCount(5);
    const hexShares = await readShares(page);
    expect(hexShares).toHaveLength(5);
    expectHexShares(hexShares);

    await sharesInput(page).fill([hexShares[0], hexShares[2], hexShares[4]].join('\n'));
    await recombineButton(page).click();
    await expect.poll(async () => card(page, 'Recombined secret').locator('input').inputValue()).toBe('deadbeef');

    await chooseCSelect(page, 'Secret Mode:', 'Base64');
    await setNumber(page, 'Threshold (minimum shares to recover):', '2');
    await setNumber(page, 'Number of shares:', '3');
    await secretInput(page).fill('aGVsbG8=');
    await splitButton(page).click();
    await expect(card(page, 'Generated Shares').locator('input')).toHaveCount(3);
    const base64Shares = await readShares(page);
    expectHexShares(base64Shares);

    await sharesInput(page).fill([base64Shares[0], base64Shares[1]].join('\n'));
    await recombineButton(page).click();
    await expect.poll(async () => card(page, 'Recombined secret').locator('input').inputValue()).toBe('aGVsbG8=');
  });

  test('shows clear errors for invalid secrets and shares and recovers on valid input', async ({ page }) => {
    await page.goto('/shamirs-secret-sharing');
    await chooseCSelect(page, 'Secret Mode:', 'Hexadecimal');
    await secretInput(page).fill('zz');
    await splitButton(page).click();
    await expect(page.locator('.c-alert')).toContainText('Cannot convert "zz" to hex');
    await expect(card(page, 'Generated Shares')).toHaveCount(0);

    await secretInput(page).fill('');
    await splitButton(page).click();
    await expect(page.locator('.c-alert')).toHaveCount(0);
    await expect(card(page, 'Generated Shares')).toHaveCount(0);

    await secretInput(page).fill('c0ffee');
    await splitButton(page).click();
    const shares = await readShares(page);
    expect(shares).toHaveLength(3);
    expectHexShares(shares);

    await sharesInput(page).fill('zz');
    await recombineButton(page).click();
    await expect(page.locator('.c-alert')).toContainText('Cannot convert "zz" to hexadecimal');
    await expect(card(page, 'Recombined secret')).toHaveCount(0);

    await sharesInput(page).fill(shares.slice(0, 2).join('\n'));
    await recombineButton(page).click();
    await expect(page.locator('.c-alert')).toHaveCount(0);
    await expect.poll(async () => card(page, 'Recombined secret').locator('input').inputValue()).toBe('c0ffee');
  });
});

test.describe('Tool - Rsync generator', () => {
  const output = (page: Page) => page.getByTestId('area-content');
  const expectCommand = async (page: Page, expected: string) => {
    await expect.poll(async () => (await output(page).textContent()) ?? '').toBe(expected);
  };
  const checkbox = (page: Page, label: string) =>
    page.getByRole('checkbox', { name: new RegExp(`^${label} \\(`) });
  const field = (page: Page, label: string) => formItem(page, label).locator('input');
  const chooseType = async (page: Page, label: string, option: string) => {
    await formItem(page, label).locator('.n-radio').filter({ hasText: option }).click();
  };

  test('generates a local command with every option toggled on and back off, and hides it when a path is missing', async ({
    page,
  }) => {
    await page.goto('/rsync-generator');
    const source = page.getByPlaceholder('Enter source directory', { exact: true });
    const destination = page.getByPlaceholder('Enter destination directory', { exact: true });

    await expectCommand(page, '');
    await source.fill('/data/photos');
    await expectCommand(page, '');
    await destination.fill('/backup/photos');
    await expectCommand(page, 'rsync /data/photos /backup/photos');

    const labels = [
      'Dry Run',
      'Archive mode',
      'Compress',
      'Show Progress',
      'Partial',
      'Verbose',
      'Human Readable',
      'Recursive',
      'Copy Symlinks',
      'Remove Source',
      'Delete',
      'Update',
    ];
    for (const label of labels) {
      const option = checkbox(page, label);
      await option.click();
      await expect(option).toBeChecked();
    }
    await expectCommand(
      page,
      'rsync --dry-run -a -z --progress --partial -v -h -r -L --remove-source-files --delete -u /data/photos /backup/photos',
    );

    for (const label of labels) {
      const option = checkbox(page, label);
      await option.click();
      await expect(option).not.toBeChecked();
    }
    await expectCommand(page, 'rsync /data/photos /backup/photos');

    await destination.fill('');
    await expectCommand(page, '');
    await destination.fill('/backup/photos');
    await expectCommand(page, 'rsync /data/photos /backup/photos');
    await source.fill('');
    await expectCommand(page, '');
  });

  test('uses remote source and destination hosts with optional usernames and ignores hidden remote values for local paths', async ({
    page,
  }) => {
    await page.goto('/rsync-generator');
    const source = page.getByPlaceholder('Enter source directory', { exact: true });
    const destination = page.getByPlaceholder('Enter destination directory', { exact: true });

    await source.fill('/srv/archive');
    await destination.fill('/var/backups');
    await expect(field(page, 'Source SSH Host:')).toHaveCount(0);
    await expect(field(page, 'Destination SSH Host:')).toHaveCount(0);

    await chooseType(page, 'Source Type:', 'Remote');
    await expect(field(page, 'Source SSH Host:')).toBeVisible();
    await expect(field(page, 'Source SSH Username:')).toBeVisible();
    await field(page, 'Source SSH Host:').fill('storage.example.test');
    await field(page, 'Source SSH Username:').fill('backup');
    await expectCommand(page, 'rsync backup@storage.example.test:/srv/archive /var/backups');

    await field(page, 'Source SSH Username:').fill('');
    await expectCommand(page, 'rsync storage.example.test:/srv/archive /var/backups');

    await chooseType(page, 'Destination Type:', 'Remote');
    await field(page, 'Destination SSH Host:').fill('offsite.example.test');
    await field(page, 'Destination SSH Username:').fill('mirror');
    await expectCommand(page, 'rsync storage.example.test:/srv/archive mirror@offsite.example.test:/var/backups');

    await field(page, 'Source SSH Username:').fill('backup');
    await checkbox(page, 'Archive mode').click();
    await expectCommand(page, 'rsync -a backup@storage.example.test:/srv/archive mirror@offsite.example.test:/var/backups');

    await chooseType(page, 'Source Type:', 'Local');
    await expect(field(page, 'Source SSH Host:')).toHaveCount(0);
    await expectCommand(page, 'rsync -a /srv/archive mirror@offsite.example.test:/var/backups');

    await field(page, 'Destination SSH Username:').fill('');
    await expectCommand(page, 'rsync -a /srv/archive offsite.example.test:/var/backups');

    await chooseType(page, 'Destination Type:', 'Local');
    await expect(field(page, 'Destination SSH Host:')).toHaveCount(0);
    await expectCommand(page, 'rsync -a /srv/archive /var/backups');

    await source.fill('');
    await expectCommand(page, '');
    await chooseType(page, 'Source Type:', 'Remote');
    await expect(field(page, 'Source SSH Host:')).toHaveValue('storage.example.test');
    await expectCommand(page, '');
  });
});
