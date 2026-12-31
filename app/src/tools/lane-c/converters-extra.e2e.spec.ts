import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

// Converters covered outside converters.e2e.spec.ts: login-gated ebook, unicode entities,
// environment variable formats, many units and geographic coordinates.
const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const field = (page: Page, label: string) => page.getByLabel(label.trim(), { exact: true });

async function chooseSelect(page: Page, select: Locator, option: string) {
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
  await expect(select).toHaveText(option);
}

test.describe('Converters - ebook-converter', () => {
  const tool = texts('ebook-converter');
  const auth = en.virkiAuth;

  test('shows the exact coming-soon message to a signed-in visitor', async ({ page }) => {
    await page.route('**/auth/session', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ signedIn: true }) }),
    );
    await page.goto('/ebook-converter');
    await expect(page.locator('[data-test="coming-soon"]')).toHaveText(tool['coming-soon']);
    await expect(page.locator('[data-test="lock"]')).toHaveCount(0);
  });

  test('locks the tool and offers the Virki sign-in form to an anonymous visitor', async ({ page }) => {
    await page.route('**/auth/session', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ signedIn: false }) }),
    );
    await page.goto('/ebook-converter');
    const lock = page.locator('[data-test="lock"]');
    await expect(lock).toBeVisible();
    await expect(lock.locator('h2')).toHaveText(auth.lockedTitle);
    await expect(lock.getByText(auth.lockedBody, { exact: true })).toBeVisible();
    await expect(page.locator('[data-test="coming-soon"]')).toHaveCount(0);
    const form = page.locator('[data-test="login-form"]');
    await expect(form).toHaveAttribute('method', 'post');
    await expect(form).toHaveAttribute('action', '/auth/login');
    await expect(form.locator('input[name="return_to"]')).toHaveValue('/ebook-converter');
    await expect(page.locator('[data-test="sign-in"]')).toHaveText(auth.signIn);
  });
});

test.describe('Converters - unicode-to-java-entities', () => {
  const tool = texts('unicode-characters-to-java-entities-converter');

  test('converts both directions with padded uppercase hex and copies the exact text', async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/unicode-to-java-entities');
    const unicodeInput = page.getByTestId('unicode-to-entities-input');
    const entitiesOutput = page.getByTestId('unicode-to-entities-output');
    const entitiesInput = page.getByTestId('entities-to-unicode-input');
    const unicodeOutput = page.getByTestId('entities-to-unicode-output');
    const copyEntities = page.getByRole('button', { name: tool['tag-copy-java-entities-to-clipboard'], exact: true });
    const copyUnicode = page.getByRole('button', { name: tool['tag-copy-unicode-to-clipboard'], exact: true });

    await expect(copyEntities).toHaveClass(/disabled/);
    await expect(copyUnicode).toHaveClass(/disabled/);

    for (const [input, expected] of [
      ['là', 'l\\u00E0'],
      ['sơn tùng MTP', 's\\u01A1n t\\u00F9ng MTP'],
      ['\u0080\u01A1', '\\u0080\\u01A1'],
      ['Hello Avengers', 'Hello Avengers'],
    ]) {
      await unicodeInput.fill(input);
      await expect(entitiesOutput).toHaveValue(expected);
      await expect(copyEntities).not.toHaveClass(/disabled/);
    }

    await unicodeInput.fill('là');
    await expect(entitiesOutput).toHaveValue('l\\u00E0');
    await copyEntities.click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('l\\u00E0');

    for (const [input, expected] of [
      ['l\\u00E0', 'là'],
      ['l\\u00e0', 'là'],
      ['s\\u01A1n t\\u00F9ng MTP', 'sơn tùng MTP'],
      ['path\\to l\\u00E0', 'path\\to là'],
    ]) {
      await entitiesInput.fill(input);
      await expect(unicodeOutput).toHaveValue(expected);
      await expect(copyUnicode).not.toHaveClass(/disabled/);
    }

    await entitiesInput.fill('l\\u00E0');
    await expect(unicodeOutput).toHaveValue('là');
    await copyUnicode.click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('là');
  });

  test('clears whitespace-only input and disables both copy buttons', async ({ page }) => {
    await page.goto('/unicode-to-java-entities');
    const unicodeInput = page.getByTestId('unicode-to-entities-input');
    const entitiesOutput = page.getByTestId('unicode-to-entities-output');
    const entitiesInput = page.getByTestId('entities-to-unicode-input');
    const unicodeOutput = page.getByTestId('entities-to-unicode-output');
    const copyEntities = page.getByRole('button', { name: tool['tag-copy-java-entities-to-clipboard'], exact: true });
    const copyUnicode = page.getByRole('button', { name: tool['tag-copy-unicode-to-clipboard'], exact: true });

    await unicodeInput.fill(' \n\t ');
    await expect(entitiesOutput).toHaveValue('');
    await expect(copyEntities).toHaveClass(/disabled/);

    await entitiesInput.fill(' \n\t ');
    await expect(unicodeOutput).toHaveValue('');
    await expect(copyUnicode).toHaveClass(/disabled/);

    await unicodeInput.fill('à');
    await expect(entitiesOutput).toHaveValue('\\u00E0');
    await expect(copyEntities).not.toHaveClass(/disabled/);
    await entitiesInput.fill('\\u00E0');
    await expect(unicodeOutput).toHaveValue('à');
    await expect(copyUnicode).not.toHaveClass(/disabled/);
  });
});

test.describe('Converters - env-variables-converter', () => {
  const tool = texts('env-variables-converter');
  const YAML = 'Spring Boot YAML';
  const PROPERTIES = 'Spring Boot Properties';
  const SIMPLE = 'Simple Environment Variables';
  const TERMINAL = 'Terminal Environment Variables';
  const KUBERNETES = 'Kubernetes Environment Variables';

  const YAML_INPUT = 'foo-bar:\n  baz:\n    - value1\n    - value2\n  enabled: true\nabcDef: value3';
  const PROPERTIES_INPUT = 'foo-bar.baz[0]=value1\nfoo-bar.baz[1]=value2\nfoo-bar.enabled=true\nabcDef=value3';
  const SIMPLE_INPUT = 'FOOBAR_BAZ_0_=value1\nFOOBAR_BAZ_1_=value2\nFOOBAR_ENABLED=true\nABCDEF=value3';
  const TERMINAL_INPUT = 'FOOBAR_BAZ_0_=value1 FOOBAR_BAZ_1_=value2 FOOBAR_ENABLED=true ABCDEF=value3';
  const KUBERNETES_INPUT =
    '- name: FOOBAR_BAZ_0_\n  value: value1\n- name: FOOBAR_BAZ_1_\n  value: value2\n- name: FOOBAR_ENABLED\n  value: true\n- name: ABCDEF\n  value: value3';

  const SIMPLE_OUTPUT = 'FOOBAR_BAZ_0_=value1\nFOOBAR_BAZ_1_=value2\nFOOBAR_ENABLED=true\nABCDEF=value3\n';
  const TERMINAL_OUTPUT = 'FOOBAR_BAZ_0_=value1 FOOBAR_BAZ_1_=value2 FOOBAR_ENABLED=true ABCDEF=value3 ';
  const KUBERNETES_OUTPUT =
    "- name: FOOBAR_BAZ_0_\n  value: 'value1'\n- name: FOOBAR_BAZ_1_\n  value: 'value2'\n- name: FOOBAR_ENABLED\n  value: 'true'\n- name: ABCDEF\n  value: 'value3'\n";
  const PROPERTIES_OUTPUT = 'foo-bar.baz[0]=value1\nfoo-bar.baz[1]=value2\nfoo-bar.enabled=true\nabcDef=value3\n';
  const YAML_OUTPUT = 'foo-bar:\n  baz:\n    - value1\n    - value2\n  enabled: true\nabcDef: value3\n';

  const inputCases = [
    {
      input: YAML,
      text: YAML_INPUT,
      defaultOutput: SIMPLE,
      outputs: [
        [SIMPLE, SIMPLE_OUTPUT],
        [TERMINAL, TERMINAL_OUTPUT],
        [KUBERNETES, KUBERNETES_OUTPUT],
        [PROPERTIES, PROPERTIES_OUTPUT],
      ],
    },
    {
      input: PROPERTIES,
      text: PROPERTIES_INPUT,
      defaultOutput: SIMPLE,
      outputs: [
        [SIMPLE, SIMPLE_OUTPUT],
        [TERMINAL, TERMINAL_OUTPUT],
        [KUBERNETES, KUBERNETES_OUTPUT],
        [YAML, YAML_OUTPUT],
      ],
    },
    {
      input: SIMPLE,
      text: SIMPLE_INPUT,
      defaultOutput: KUBERNETES,
      outputs: [
        [TERMINAL, TERMINAL_OUTPUT],
        [KUBERNETES, KUBERNETES_OUTPUT],
      ],
    },
    {
      input: TERMINAL,
      text: TERMINAL_INPUT,
      defaultOutput: SIMPLE,
      outputs: [
        [SIMPLE, SIMPLE_OUTPUT],
        [KUBERNETES, KUBERNETES_OUTPUT],
      ],
    },
    {
      input: KUBERNETES,
      text: KUBERNETES_INPUT,
      defaultOutput: SIMPLE,
      outputs: [
        [SIMPLE, SIMPLE_OUTPUT],
        [TERMINAL, TERMINAL_OUTPUT],
      ],
    },
  ] as const;

  test('converts every reachable input and output format and offers only those outputs', async ({ page }) => {
    await page.goto('/env-variables-converter');
    const selects = page.locator('.n-base-selection');
    await expect(selects).toHaveCount(2);
    const inputArea = page.locator('.c-input-text textarea');
    const output = page.getByTestId('area-content');
    const expectedOutput = async (expected: string) => {
      await expect.poll(() => output.textContent()).toBe(expected);
    };

    for (const inputCase of inputCases) {
      await chooseSelect(page, selects.nth(0), inputCase.input);
      await expect(selects.nth(1)).toHaveText(inputCase.defaultOutput);
      await inputArea.fill(inputCase.text);
      const defaultExpected = inputCase.outputs.find(([name]) => name === inputCase.defaultOutput)?.[1] ?? '';
      await expectedOutput(defaultExpected);

      await selects.nth(1).click();
      const menu = page.locator('.n-base-select-menu:visible');
      await expect(menu).toHaveCount(1);
      const optionLocator = menu.locator('.n-base-select-option:visible');
      await expect(optionLocator.first()).toBeVisible();
      const offered = (await optionLocator.allTextContents()).map((label) => label.trim()).sort();
      expect(offered).toEqual(inputCase.outputs.map(([name]) => name).sort());
      await optionLocator.getByText(inputCase.defaultOutput, { exact: true }).click();
      await expect(menu).toBeHidden();

      for (const [outputName, expected] of inputCase.outputs) {
        await chooseSelect(page, selects.nth(1), outputName);
        await expectedOutput(expected);
        await expect(page.locator('.c-alert')).toHaveCount(0);
      }
    }
  });

  test('shows clear errors for malformed YAML and properties and clears the output', async ({ page }) => {
    await page.goto('/env-variables-converter');
    const selects = page.locator('.n-base-selection');
    const inputArea = page.locator('.c-input-text textarea');
    const output = page.getByTestId('area-content');
    const alert = page.locator('.c-alert--content');
    const expectedAlert = async (message: string) => {
      await expect.poll(async () => (await alert.innerText()).trim()).toBe(message);
      await expect.poll(() => output.textContent()).toBe('');
    };

    await chooseSelect(page, selects.nth(0), YAML);
    await inputArea.fill('just a string');
    await expectedAlert("TypeError: I could be wrong, but YAML doesn't seem valid.");

    await chooseSelect(page, selects.nth(0), PROPERTIES);
    await inputArea.fill('hello');
    await expectedAlert("Error: Doesn't look like a valid .properties file");
    await expect(page.getByText(tool['title-output'], { exact: true })).toBeVisible();

    await inputArea.fill(PROPERTIES_INPUT);
    await expect(page.locator('.c-alert')).toHaveCount(0);
    await expect.poll(() => output.textContent()).toBe(SIMPLE_OUTPUT);
  });
});

test.describe('Converters - many-units-converter', () => {
  const tool = texts('many-units-converter');

  async function chooseUnit(page: Page, unit: string) {
    const select = page.locator('.c-select');
    await select.locator('.c-select-input').click();
    await select.locator('input.search-input').fill(unit);
    const option = select.locator('.c-select-dropdown-option:visible').getByText(unit, { exact: true });
    await expect(option).toHaveCount(1);
    await option.click();
    await expect(select.locator('.c-select-input')).toHaveText(unit);
  }

  const resultField = (page: Page, label: string) => field(page, label);

  test('shows the best unit and converts to each selected target unit', async ({ page }) => {
    await page.goto('/many-units-converter');
    const expression = resultField(page, tool['label-units-expression']);

    await expression.fill('1 km');
    await expect(resultField(page, tool['label-best-target-unit'])).toHaveValue('1 km');
    await expect(page.getByLabel(/^Selected Target Unit/)).toHaveCount(0);

    for (const [value, target, best, selected] of [
      ['1 km', 'm', '1 km', '1000'],
      ['1500 m', 'm', '1.5 km', '1500'],
      ['2 h', 'min', '2 h', '120'],
      ['1.5 kg', 'g', '1.5 kg', '1500'],
    ] as const) {
      await expression.fill(value);
      await chooseUnit(page, target);
      await expect(resultField(page, tool['label-best-target-unit'])).toHaveValue(best);
      await expect(resultField(page, `Selected Target Unit (${target})`)).toHaveValue(selected);
      await expect(page.locator('.c-alert')).toHaveCount(0);
    }
  });

  test('reports malformed expressions, unknown units and mismatched measures', async ({ page }) => {
    await page.goto('/many-units-converter');
    const expression = resultField(page, tool['label-units-expression']);
    const alert = page.locator('.c-alert--content');
    const expectAlert = async (message: string) => {
      await expect.poll(async () => (await alert.innerText()).trim()).toBe(message);
    };

    await expression.fill('hello');
    await expectAlert('RangeError: value did not match expression (-?(?:\\d+)?\\.?\\d+)\\s?(\\S+)');
    await expect(resultField(page, tool['label-best-target-unit'])).toHaveCount(0);

    await expression.fill('1 xyz');
    await expectAlert('RangeError: xyz is not a valid unit');

    await expression.fill('1 km');
    await chooseUnit(page, 's');
    await expectAlert('RangeError: Cannot convert between different measures: km and s');
    await expect(resultField(page, tool['label-best-target-unit'])).toHaveValue('1 km');
    await expect(page.getByLabel(/^Selected Target Unit/)).toHaveCount(0);

    await chooseUnit(page, 'm');
    await expect(page.locator('.c-alert')).toHaveCount(0);
    await expect(resultField(page, tool['label-best-target-unit'])).toHaveValue('1 km');
    await expect(resultField(page, 'Selected Target Unit (m)')).toHaveValue('1000');

    await expression.fill('');
    await expect(page.locator('.c-alert')).toHaveCount(0);
    await expect(resultField(page, tool['label-best-target-unit'])).toHaveCount(0);
    await expect(page.getByLabel(/^Selected Target Unit/)).toHaveCount(0);
  });
});

test.describe('Converters - geo-coordinates-converter', () => {
  const tool = texts('geo-coordinates-converter');
  const toolText = en.tools['geo-coordinates-converter'].text;
  const DEGREE = 1e-6;
  const METER = 1e-3;
  const CSV_HEADER =
    '"WGS84.lat","WGS84.lng","GCJ02.lat","GCJ02.lng","BD09.lat","BD09.lng","BD09MC.lat","BD09MC.lng","WebMerkator.lat","WebMerkator.lng","CGCS2000.lat","CGCS2000.lng"';

  const visibleItem = (page: Page, label: string) => page.locator('.n-form-item:visible').filter({ hasText: label });
  const visibleTab = (page: Page, label: string) => page.locator('.tool-content .n-tabs-tab:visible').getByText(label, { exact: true });
  const rows = (page: Page) => page.locator('.tool-content .n-data-table-tbody tr');

  async function openTab(page: Page, label: string) {
    const tab = visibleTab(page, label);
    await expect(tab).toHaveCount(1);
    await tab.click();
    await expect(page.locator('.tool-content .n-tabs-tab--active').getByText(label, { exact: true })).toBeVisible();
  }

  async function setNumber(item: Locator, nth: number, value: string) {
    const input = item.locator('.n-input-number input').nth(nth);
    await input.fill(value);
    await input.press('Enter');
  }

  async function expectValues(locator: Locator, values: readonly string[]) {
    await expect(locator).toHaveCount(values.length);
    for (const [index, value] of values.entries()) {
      await expect(locator.nth(index)).toHaveValue(value);
    }
  }

  async function chooseIn(page: Page, item: Locator, option: string) {
    const select = item.locator('.n-base-selection');
    await select.click();
    const menu = page.locator('.n-base-select-menu:visible');
    await expect(menu).toHaveCount(1);
    await menu.locator('.n-base-select-option:visible').getByText(option, { exact: true }).click();
    await expect(menu).toBeHidden();
    await expect(select).toHaveText(option);
  }

  async function selectSource(page: Page, label: string) {
    const radio = page.locator('.n-radio').filter({ hasText: label });
    await expect(radio).toHaveCount(1);
    await radio.click();
  }

  async function fillSingle(page: Page, label: 'Latitude:' | 'Longitude:', param: 'lat' | 'lng', value: string) {
    const item = visibleItem(page, label);
    const input = item.locator('.n-input-number input');
    await expect(input).toHaveCount(1);
    await input.fill(value);
    await input.press('Enter');
    await expect.poll(() => new URL(page.url()).searchParams.get(param)).toBe(value);
  }

  async function downloadCsv(page: Page) {
    const button = page.getByRole('button', { name: toolText['download-results-csv'], exact: true });
    await expect(button).toBeEnabled();
    const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
    expect(download.suggestedFilename()).toBe('converted_coordinates.csv');
    const path = await download.path();
    if (!path) {
      throw new Error('Downloaded CSV has no path');
    }
    return readFileSync(path, 'utf8');
  }

  function expectCsvPairs(line: string, expected: ReadonlyArray<readonly [number, number, number]>) {
    const values = line.split(',').map((cell) => Number(cell.replace(/^"|"$/g, '')));
    expect(values).toHaveLength(expected.length * 2);
    for (const [index, [lat, lng, tolerance]] of expected.entries()) {
      const actualLat = Number(values[index * 2]);
      const actualLng = Number(values[index * 2 + 1]);
      expect(Number.isFinite(actualLat)).toBe(true);
      expect(Number.isFinite(actualLng)).toBe(true);
      expect(Math.abs(actualLat - lat)).toBeLessThan(tolerance);
      expect(Math.abs(actualLng - lng)).toBeLessThan(tolerance);
    }
  }

  const WGS84_107_38_ROWS = [
    ['WGS84', '107.000000, 38.000000', '107°0′0.00″, 38°0′0.00″'],
    ['GCJ02', '107.004825, 38.000514', '107°0′17.37″, 38°0′1.85″'],
    ['BD09', '107.011339, 38.006422', '107°0′40.82″, 38°0′23.12″'],
    ['BD09MC', '11912577.401659, 4553777.046869', '11912577°24′5.97″, 4553777°2′48.73″'],
    ['WebMerkator', '11911185.514880, 4579425.812870', '11911185°30′53.57″, 4579425°48′46.33″'],
    ['CGCS2000', '107.000000, 38.000000', '107°0′0.00″, 38°0′0.00″'],
  ];

  const WGS84_107_38_PAIRS = [
    [38, 107, DEGREE],
    [38.000514, 107.004825, DEGREE],
    [38.006422, 107.011339, DEGREE],
    [4553777.046869, 11912577.401659, METER],
    [4579425.81287, 11911185.51488, METER],
    [38, 107, DEGREE],
  ] as const;

  test('syncs decimal and DMS notations with S/W and hemisphere directions', async ({ page }) => {
    await page.goto('/geo-coordinates-converter');
    const decimalLat = visibleItem(page, tool['latitude-decimal']);
    const decimalLng = visibleItem(page, tool['longitude-decimal']);
    const dmsLat = visibleItem(page, tool['latitude-dms']);
    const dmsLng = visibleItem(page, tool['longitude-dms']);
    const zone = visibleItem(page, tool['utm-zone']);
    const hemisphere = visibleItem(page, tool['hemisphere']);
    const easting = visibleItem(page, tool['easting']);
    const northing = visibleItem(page, tool['northing']);

    await expect(decimalLat.locator('.n-input-number input')).toHaveValue('48.856600');
    await expect(decimalLng.locator('.n-input-number input')).toHaveValue('2.352200');
    await expectValues(dmsLat.locator('.n-input-number input'), ['48', '51', '23.76']);
    await expectValues(dmsLng.locator('.n-input-number input'), ['2', '21', '7.92']);
    await expect(zone.locator('.n-input-number input')).toHaveValue('31');
    await expect(hemisphere.locator('.n-base-selection')).toHaveText(tool['north']);
    await expect(easting.locator('.n-input-number input')).toHaveValue('448251');
    await expect(northing.locator('.n-input-number input')).toHaveValue('5411932');

    await setNumber(decimalLat, 0, '45');
    await setNumber(decimalLng, 0, '10');
    await chooseIn(page, decimalLat, 'S');
    await chooseIn(page, decimalLng, 'W');

    await expect(decimalLat.locator('.n-input-number input')).toHaveValue('-45.000000');
    await expect(decimalLng.locator('.n-input-number input')).toHaveValue('-10.000000');
    await expectValues(dmsLat.locator('.n-input-number input'), ['45', '0', '0']);
    await expect(dmsLat.locator('.n-base-selection')).toHaveText('S');
    await expectValues(dmsLng.locator('.n-input-number input'), ['10', '0', '0']);
    await expect(dmsLng.locator('.n-base-selection')).toHaveText('W');
    await expect(zone.locator('.n-input-number input')).toHaveValue('29');
    await expect(hemisphere.locator('.n-base-selection')).toHaveText(tool['south']);
    await expect(easting.locator('.n-input-number input')).toHaveValue('421185');
    await expect(northing.locator('.n-input-number input')).toHaveValue('5016563');

    await setNumber(dmsLat, 0, '12');
    await setNumber(dmsLat, 1, '30');
    await setNumber(dmsLat, 2, '0');
    await setNumber(dmsLng, 0, '45');
    await setNumber(dmsLng, 1, '15');
    await setNumber(dmsLng, 2, '0');

    await expect(decimalLat.locator('.n-input-number input')).toHaveValue('-12.500000');
    await expect(decimalLng.locator('.n-input-number input')).toHaveValue('-45.250000');
    await expect(decimalLat.locator('.n-base-selection')).toHaveText('S');
    await expect(decimalLng.locator('.n-base-selection')).toHaveText('W');
    await expectValues(dmsLat.locator('.n-input-number input'), ['12', '30', '0']);
    await expectValues(dmsLng.locator('.n-input-number input'), ['45', '15', '0']);
    await expect(zone.locator('.n-input-number input')).toHaveValue('23');
    await expect(hemisphere.locator('.n-base-selection')).toHaveText(tool['south']);
    await expect(easting.locator('.n-input-number input')).toHaveValue('472836');
    await expect(northing.locator('.n-input-number input')).toHaveValue('8618144');

    await chooseIn(page, dmsLat, 'N');
    await expect(decimalLat.locator('.n-input-number input')).toHaveValue('12.500000');
    await expect(decimalLat.locator('.n-base-selection')).toHaveText('N');
    await expect(hemisphere.locator('.n-base-selection')).toHaveText(tool['north']);

    await chooseIn(page, dmsLat, 'S');
    await expect(decimalLat.locator('.n-input-number input')).toHaveValue('-12.500000');
    await expect(decimalLat.locator('.n-base-selection')).toHaveText('S');
    await expect(hemisphere.locator('.n-base-selection')).toHaveText(tool['south']);
  });

  test('converts UTM notation edits to decimal and DMS', async ({ page }) => {
    await page.goto('/geo-coordinates-converter');
    const decimalLat = visibleItem(page, tool['latitude-decimal']);
    const decimalLng = visibleItem(page, tool['longitude-decimal']);
    const dmsLat = visibleItem(page, tool['latitude-dms']);
    const dmsLng = visibleItem(page, tool['longitude-dms']);
    const zone = visibleItem(page, tool['utm-zone']);
    const hemisphere = visibleItem(page, tool['hemisphere']);
    const easting = visibleItem(page, tool['easting']);
    const northing = visibleItem(page, tool['northing']);

    await setNumber(zone, 0, '56');
    await chooseIn(page, hemisphere, tool['south']);
    await setNumber(easting, 0, '417483');
    await setNumber(northing, 0, '6226798');

    await expect(decimalLat.locator('.n-input-number input')).toHaveValue('-34.096365');
    await expect(decimalLng.locator('.n-input-number input')).toHaveValue('152.105457');
    await expect(decimalLat.locator('.n-base-selection')).toHaveText('S');
    await expect(decimalLng.locator('.n-base-selection')).toHaveText('E');
    await expect(dmsLat.locator('.n-input-number input').nth(0)).toHaveValue('34');
    await expect(dmsLat.locator('.n-input-number input').nth(1)).toHaveValue('5');
    await expect.poll(async () => Number(await dmsLat.locator('.n-input-number input').nth(2).inputValue())).toBeCloseTo(46.914, 3);
    await expect(dmsLat.locator('.n-base-selection')).toHaveText('S');
    await expect(dmsLng.locator('.n-input-number input').nth(0)).toHaveValue('152');
    await expect(dmsLng.locator('.n-input-number input').nth(1)).toHaveValue('6');
    await expect.poll(async () => Number(await dmsLng.locator('.n-input-number input').nth(2).inputValue())).toBeCloseTo(19.645, 2);
    await expect(dmsLng.locator('.n-base-selection')).toHaveText('E');
    await expect(zone.locator('.n-input-number input')).toHaveValue('56');
    await expect(hemisphere.locator('.n-base-selection')).toHaveText(tool['south']);
    await expect(easting.locator('.n-input-number input')).toHaveValue('417483');
    await expect(northing.locator('.n-input-number input')).toHaveValue('6226798');
  });

  const projectionCases = [
    {
      source: 'tag-wgs84-wsg1984-epsg4326-global-standard',
      lat: '38',
      lng: '107',
      rows: WGS84_107_38_ROWS,
    },
    {
      source: 'tag-gcj02-amap-gaode-qq-maps',
      lat: '31.5',
      lng: '98.5',
      rows: [
        ['WGS84', '98.499561, 31.502277', '98°29′58.42″, 31°30′8.20″'],
        ['GCJ02', '98.500000, 31.500000', '98°30′0.00″, 31°30′0.00″'],
        ['BD09', '98.506453, 31.506148', '98°30′23.23″, 31°30′22.13″'],
        ['BD09MC', '10965807.476405, 3676123.113086', '10965807°28′35.06″, 3676123°6′47.11″'],
        ['WebMerkator', '10964920.964689, 3698152.641475', '10964920°57′52.88″, 3698152°38′29.31″'],
        ['CGCS2000', '98.499561, 31.502277', '98°29′58.42″, 31°30′8.20″'],
      ],
    },
    {
      source: 'tag-bd09-bd09ll-bmap-baidu-maps',
      lat: '42',
      lng: '103.5',
      rows: [
        ['WGS84', '103.490592, 41.992503', '103°29′26.13″, 41°59′33.01″'],
        ['GCJ02', '103.493387, 41.994295', '103°29′36.19″, 41°59′39.46″'],
        ['BD09', '103.500000, 42.000001', '103°30′0.00″, 42°0′0.00″'],
        ['BD09MC', '11521692.667373, 5132118.825627', '11521692°40′2.54″, 5132118°49′32.26″'],
        ['WebMerkator', '11520520.008208, 5159856.454645', '11520520°0′29.55″, 5159856°27′16.72″'],
        ['CGCS2000', '103.490592, 41.992503', '103°29′26.13″, 41°59′33.01″'],
      ],
    },
    {
      source: 'tag-bd09mc-bd09meter-baidu-meter',
      lat: '3445309',
      lng: '11434532',
      rows: [
        ['WGS84', '102.709034, 29.709247', '102°42′32.52″, 29°42′33.29″'],
        ['GCJ02', '102.710616, 29.706494', '102°42′38.22″, 29°42′23.38″'],
        ['BD09', '102.717031, 29.712764', '102°43′1.31″, 29°42′45.95″'],
        ['BD09MC', '11434532.008142, 3445309.092209', '11434532°0′29.31″, 3445309°5′31.95″'],
        ['WebMerkator', '11433517.335300, 3466230.742111', '11433517°20′7.08″, 3466230°44′31.60″'],
        ['CGCS2000', '102.709034, 29.709247', '102°42′32.52″, 29°42′33.29″'],
      ],
    },
    {
      source: 'tag-webmercator-epsg3857-epsg900913',
      lat: '4830000',
      lng: '13000000',
      rows: [
        ['WGS84', '116.780987, 39.752216', '116°46′51.55″, 39°45′7.98″'],
        ['GCJ02', '116.787044, 39.753415', '116°47′13.36″, 39°45′12.29″'],
        ['BD09', '116.793544, 39.759475', '116°47′36.76″, 39°45′34.11″'],
        ['BD09MC', '13001539.317383, 4803466.952773', '13001539°19′2.58″, 4803466°57′9.98″'],
        ['WebMerkator', '13000000.000000, 4830000.000000', '13000000°0′0.00″, 4830000°0′0.00″'],
        ['CGCS2000', '116.780987, 39.752216', '116°46′51.55″, 39°45′7.98″'],
      ],
    },
    {
      source: 'tag-cgcs2000-china-geodetic-system-2000',
      lat: '38',
      lng: '107',
      rows: WGS84_107_38_ROWS,
    },
  ];

  test('converts a single coordinate from all six projection sources', async ({ page }) => {
    await page.goto('/geo-coordinates-converter');
    await openTab(page, tool['decimal-projections']);
    await openTab(page, toolText['single-lat-lng-converter']);

    for (const projection of projectionCases) {
      await selectSource(page, tool[projection.source]);
      await fillSingle(page, tool['label-latitude'], 'lat', projection.lat);
      await fillSingle(page, tool['label-longitude'], 'lng', projection.lng);
      await page.getByRole('button', { name: tool['tag-convert-single'], exact: true }).click();
      await expect(rows(page)).toHaveCount(6);
      for (const [index, row] of projection.rows.entries()) {
        await expect(rows(page).nth(index).locator('td')).toHaveText(row);
      }
    }
  });

  test('renders correct negative DMS and labels the single CSV download columns', async ({ page }) => {
    await page.goto('/geo-coordinates-converter');
    await openTab(page, tool['decimal-projections']);
    await openTab(page, toolText['single-lat-lng-converter']);
    await selectSource(page, tool['tag-wgs84-wsg1984-epsg4326-global-standard']);
    await fillSingle(page, tool['label-latitude'], 'lat', '-34.096365');
    await fillSingle(page, tool['label-longitude'], 'lng', '152.105457');
    await page.getByRole('button', { name: tool['tag-convert-single'], exact: true }).click();
    await expect(rows(page)).toHaveCount(6);
    await expect(rows(page).nth(0).locator('td')).toHaveText([
      'WGS84',
      '152.105457, -34.096365',
      '152°6′19.65″, -34°5′46.91″',
    ]);

    const csv = await downloadCsv(page);
    const lines = csv.split('\n');
    expect(lines[0]).toBe(CSV_HEADER);
    expect(lines).toHaveLength(2);
    expectCsvPairs(lines[1] ?? '', [
      [-34.096365, 152.105457, DEGREE],
      [-34.096365, 152.105457, DEGREE],
      [-34.0908, 152.111844, DEGREE],
      [-4016829.399676, 16933197.273952, METER],
      [-4041748.842459, 16932302.020118, METER],
      [-34.096365, 152.105457, DEGREE],
    ]);
  });

  test('converts batch rows, skips unreadable rows and downloads every valid row', async ({ page }) => {
    await page.goto('/geo-coordinates-converter');
    await openTab(page, tool['decimal-projections']);
    await selectSource(page, tool['tag-wgs84-wsg1984-epsg4326-global-standard']);
    await openTab(page, toolText['batch-lat-lng-converter']);
    const csvInput = field(page, tool['label-csv-content-lng-lat']);
    const convertBatch = page.getByRole('button', { name: tool['tag-convert-batch'], exact: true });

    await csvInput.fill('107,38\nnot-a-number,row');
    await convertBatch.click();
    await expect(page.getByText(tool['title-conversion-results'], { exact: true })).toBeVisible();
    await expect(rows(page)).toHaveCount(6);
    for (const [index, row] of WGS84_107_38_ROWS.entries()) {
      await expect(rows(page).nth(index).locator('td')).toHaveText(row);
    }

    await csvInput.fill('107,38\n98.5,31.5\nnope,5');
    await convertBatch.click();
    await expect(page.getByText(tool['title-conversion-results'], { exact: true })).toBeVisible();
    await expect(page.locator('.tool-content .n-data-table')).toHaveCount(0);

    const csv = await downloadCsv(page);
    const lines = csv.split('\n');
    expect(lines[0]).toBe(CSV_HEADER);
    expect(lines).toHaveLength(3);
    expectCsvPairs(lines[1] ?? '', WGS84_107_38_PAIRS);
    expectCsvPairs(lines[2] ?? '', [
      [31.5, 98.5, DEGREE],
      [31.497721, 98.500438, DEGREE],
      [31.503875, 98.506891, DEGREE],
      [3675827.892815, 10965856.242339, METER],
      [3697855.330338, 10964969.843137, METER],
      [31.5, 98.5, DEGREE],
    ]);
  });
});