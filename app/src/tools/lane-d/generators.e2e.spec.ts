import { type Page, expect, test } from '@playwright/test';

const output = (page: Page) => page.getByTestId('area-content');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });

async function setNumber(page: Page, index: number, value: string) {
  const input = page.locator('.n-input-number input').nth(index);
  await input.fill(value);
  await input.press('Tab');
}

test.describe('Tool - UUID generator outputs', () => {
  const uuids = (page: Page) => page.locator('.uuid-display textarea');
  const shape = (version: number) =>
    new RegExp(`^[0-9a-f]{8}-[0-9a-f]{4}-${version}[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`);

  for (const version of [1, 4, 6, 7]) {
    test(`generates distinct v${version} UUIDs in the asked quantity`, async ({ page }) => {
      await page.goto('/uuid-generator');
      await button(page, `v${version}`).click();
      await setNumber(page, 0, '3');
      await expect.poll(async () => (await uuids(page).inputValue()).split('\n').length).toBe(3);
      const list = (await uuids(page).inputValue()).split('\n');
      expect(new Set(list).size).toBe(3);
      for (const uuid of list) {
        expect(uuid).toMatch(shape(version));
      }

      await button(page, 'Refresh').click();
      await expect(uuids(page)).not.toHaveValue(list.join('\n'));
    });
  }

  test('shows the NIL UUID, without hyphens when asked', async ({ page }) => {
    await page.goto('/uuid-generator');
    await button(page, 'NIL').click();
    await expect(uuids(page)).toHaveValue('00000000-0000-0000-0000-000000000000');
    await page.getByRole('checkbox', { name: 'No hyphen' }).click();
    await expect(uuids(page)).toHaveValue('00000000000000000000000000000000');
  });

  test('derives the known v3 and v5 values of python.org for every namespace, in upper case too', async ({ page }) => {
    await page.goto('/uuid-generator');
    await button(page, 'v3').click();
    await button(page, 'DNS').click();
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('python.org');
    const namespaces = {
      DNS: {
        v3: '6fa459ea-ee8a-3ca4-894e-db77e160355e',
        v5: '886313e1-3b8a-5372-9b90-0c9aee199e5d',
      },
      URL: {
        v3: '22fe6191-c161-3d86-a432-a81f343eda08',
        v5: '7af94e2b-4dd9-50f0-9c9a-8a48519bdef0',
      },
      OID: {
        v3: 'edc9f521-7078-3737-aeed-76056ffc7959',
        v5: 'cd5d0bff-2444-5d26-ab53-4f7db1cb733d',
      },
      X500: {
        v3: '94c1b751-792a-3c8b-8eb7-95ea2c6645bb',
        v5: 'e9246a06-296f-5b50-be57-0519806c97e8',
      },
    } as const;
    await expect(uuids(page)).toHaveValue(namespaces.DNS.v3);
    await button(page, 'v5').click();
    await expect(uuids(page)).toHaveValue(namespaces.DNS.v5);
    await page.getByRole('checkbox', { name: 'Uppercase' }).click();
    await expect(uuids(page)).toHaveValue(namespaces.DNS.v5.toUpperCase());

    for (const [namespace, expected] of Object.entries(namespaces)) {
      await button(page, namespace).click();
      await expect(uuids(page)).toHaveValue(expected.v5.toUpperCase());
    }

    await page.getByRole('checkbox', { name: 'Uppercase' }).click();
    await button(page, 'v3').click();
    for (const [namespace, expected] of Object.entries(namespaces)) {
      await button(page, namespace).click();
      await expect(uuids(page)).toHaveValue(expected.v3);
    }
  });

  test('shows a clear error for an invalid namespace', async ({ page }) => {
    await page.goto('/uuid-generator');
    await button(page, 'v5').click();
    await page.getByPlaceholder('Namespace', { exact: true }).fill('nope');
    await expect(page.getByText('Invalid UUID', { exact: true })).toBeVisible();
    await expect(uuids(page)).toHaveValue('');
  });
});

test.describe('Tool - ULID generator outputs', () => {
  const ulids = (page: Page) => page.getByTestId('ulids').locator('pre');
  // 2030-01-01T00:00:00Z in Crockford base32.
  const pattern = /^01Q3DCBD00[0-9A-HJKMNP-TV-Z]{16}$/;

  test('generates raw and JSON lists stamped with the current time', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2030-01-01T00:00:00Z'));
    await page.goto('/ulid-generator');
    await setNumber(page, 0, '3');
    await expect.poll(async () => (await ulids(page).innerText()).split('\n').length).toBe(3);
    const raw = (await ulids(page).innerText()).split('\n');
    expect(new Set(raw).size).toBe(3);
    for (const id of raw) {
      expect(id).toMatch(pattern);
    }

    await button(page, 'JSON').click();
    await expect(ulids(page)).toContainText('[');
    const json: string[] = JSON.parse(await ulids(page).innerText());
    expect(json).toHaveLength(3);
    for (const id of json) {
      expect(id).toMatch(pattern);
    }
  });
});

test.describe('Tool - SI prefixes converter', () => {
  const result = (page: Page) => formItem(page, 'To:').locator('.c-input-text input');

  async function choose(page: Page, label: string, search: string, option: string) {
    await formItem(page, label).locator('.n-base-selection').click();
    if (search) {
      await page.keyboard.type(search);
    }
    await page.locator('.n-base-select-option').filter({ hasText: option }).click();
  }

  test('converts between prefixes in every format', async ({ page }) => {
    await page.goto('/si-prefixes-converter');
    await expect(result(page)).toHaveValue('1.000000e-60');
    await choose(page, 'Convert:', 'kilo', 'kilo (k)');
    await expect(result(page)).toHaveValue('1.000000e-27');
    // The "to" list has no search box, so pick the unit through its query parameter.
    await page.goto('/si-prefixes-converter?from=k&to=0');
    await setNumber(page, 0, '1.5');
    await expect(result(page)).toHaveValue('1 500.000000');

    await choose(page, 'Mode:', '', 'Fixed');
    await setNumber(page, 1, '2');
    await expect(result(page)).toHaveValue('1 500.00');
    await formItem(page, 'Thousand separators:').getByRole('switch').click();
    await expect(result(page)).toHaveValue('1500.00');
    await choose(page, 'Mode:', '', 'Exponential');
    await expect(result(page)).toHaveValue('1.50e+3');
  });

  test('accepts no text as a number', async ({ page }) => {
    await page.goto('/si-prefixes-converter?from=k&to=0');
    await setNumber(page, 0, 'abc');
    await expect(page.locator('.n-input-number input').first()).toHaveValue('1');
    await expect(result(page)).toHaveValue('1 000.000000');
  });

  // Symbol, conversion to the unit, and conversion from the unit for one whole prefix.
  const prefixes = [
    ['Q', '1.000000e+30', '1.000000e-30'],
    ['R', '1.000000e+27', '1.000000e-27'],
    ['Y', '1.000000e+24', '1.000000e-24'],
    ['Z', '1.000000e+21', '1.000000e-21'],
    ['E', '1.000000e+18', '1.000000e-18'],
    ['P', '1.000000e+15', '1.000000e-15'],
    ['T', '1.000000e+12', '1.000000e-12'],
    ['G', '1.000000e+9', '1.000000e-9'],
    ['M', '1.000000e+6', '1.000000e-6'],
    ['k', '1 000.000000', '0.001000'],
    ['h', '100.000000', '0.010000'],
    ['da', '10.000000', '0.100000'],
    ['0', '1.000000', '1.000000'],
    ['d', '0.100000', '10.000000'],
    ['c', '0.010000', '100.000000'],
    ['m', '0.001000', '1 000.000000'],
    ['µ', '1.000000e-6', '1.000000e+6'],
    ['n', '1.000000e-9', '1.000000e+9'],
    ['p', '1.000000e-12', '1.000000e+12'],
    ['f', '1.000000e-15', '1.000000e+15'],
    ['a', '1.000000e-18', '1.000000e+18'],
    ['z', '1.000000e-21', '1.000000e+21'],
    ['y', '1.000000e-24', '1.000000e+24'],
    ['r', '1.000000e-27', '1.000000e+27'],
    ['q', '1.000000e-30', '1.000000e+30'],
  ] as const;

  test('converts every prefix to the unit with exact auto formatting', async ({ page }) => {
    for (const [symbol, fromUnit] of prefixes) {
      await page.goto(`/si-prefixes-converter?from=${encodeURIComponent(symbol)}&to=0`);
      await expect(result(page)).toHaveValue(fromUnit);
    }
  });

  test('converts from the unit to every prefix with exact auto formatting', async ({ page }) => {
    for (const [symbol, , toPrefix] of prefixes) {
      await page.goto(`/si-prefixes-converter?from=0&to=${encodeURIComponent(symbol)}`);
      await expect(result(page)).toHaveValue(toPrefix);
    }
  });
});

test.describe('Tool - shutdown command generator', () => {
  const box = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true });

  async function platform(page: Page, name: string) {
    await page.locator('.c-select-input').click();
    await page.locator('.c-select-dropdown-option').filter({ hasText: name }).click();
  }

  test('builds Windows commands for every option', async ({ page }) => {
    await page.goto('/shutdown-command-generator');
    await expect(output(page)).toHaveText('shutdown /s /t 300');
    await setNumber(page, 0, '1');
    await setNumber(page, 1, '2');
    await setNumber(page, 2, '3');
    await expect(output(page)).toHaveText('shutdown /s /t 3723');
    await box(page, 'Force').click();
    await box(page, 'Reboot').click();
    await expect(output(page)).toHaveText('shutdown /r /f /t 3723');
    await box(page, 'Reboot').click();
    await box(page, 'Logoff').click();
    await expect(output(page)).toHaveText('shutdown /l /f');
    await box(page, 'Hibernate').click();
    await expect(output(page)).toHaveText('shutdown /h');
    await box(page, 'Cancel').click();
    await expect(output(page)).toHaveText('shutdown /a');
  });

  test('builds Linux commands for every option', async ({ page }) => {
    await page.goto('/shutdown-command-generator');
    await platform(page, 'Linux');
    await expect(output(page)).toHaveText('shutdown -h +5');
    await box(page, 'Reboot').click();
    await expect(output(page)).toHaveText('shutdown -r +5');
    await box(page, 'Force').click();
    await expect(output(page)).toHaveText('sleep 300 && systemctl reboot --force');
    await box(page, 'Reboot').click();
    await expect(output(page)).toHaveText('sleep 300 && systemctl poweroff --force');
    await box(page, 'Logoff').click();
    await expect(output(page)).toHaveText('logout');
    await box(page, 'Hibernate').click();
    await expect(output(page)).toHaveText('sleep 300 && systemctl hibernate');
    await box(page, 'Cancel').click();
    await expect(output(page)).toHaveText('shutdown -c');
  });

  test('builds macOS commands for every option', async ({ page }) => {
    await page.goto('/shutdown-command-generator');
    await platform(page, 'macOS');
    await expect(output(page)).toHaveText('sudo shutdown -h +5');
    // macOS shutdown already closes running programs, so force adds nothing.
    await box(page, 'Force').click();
    await expect(output(page)).toHaveText('sudo shutdown -h +5');
    await box(page, 'Logoff').click();
    await expect(output(page)).toHaveText('osascript -e \'tell application "System Events" to log out\'');
    await box(page, 'Reboot').click();
    await expect(output(page)).toHaveText('sudo shutdown -r +5');
    await box(page, 'Hibernate').click();
    await expect(output(page)).toHaveText('sleep 300 && sudo pmset hibernatemode 25 && sudo pmset sleepnow');
    await box(page, 'Cancel').click();
    await expect(output(page)).toHaveText('sudo killall shutdown');
  });

  test('counts down to a specific time', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2030-01-01T10:00:00+01:00'));
    await page.goto('/shutdown-command-generator');
    await page.getByText('Specific Time', { exact: true }).click();
    const picker = formItem(page, 'Shutdown time:').locator('input');
    await picker.fill('2030-01-01 11:00:00');
    await picker.press('Enter');
    await expect(output(page)).toHaveText('shutdown /s /t 3600');
    await platform(page, 'Linux');
    await expect(output(page)).toHaveText('shutdown -h 11:00');
    await platform(page, 'macOS');
    await expect(output(page)).toHaveText('sudo shutdown -h 11:00');
  });
});
