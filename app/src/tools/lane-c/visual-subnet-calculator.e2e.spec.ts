import { type FrameLocator, type Page, expect, test } from '@playwright/test';

async function openCalculator(page: Page) {
  await page.goto('/visual-subnet-calculator');
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('#calcbody tr')).toHaveCount(1);
  await expect(frame.locator('#calcbody tr .row_address')).toHaveText('10.0.0.0/16');
  await page.locator('iframe').scrollIntoViewIfNeeded();
  return frame;
}

async function setNetwork(frame: FrameLocator, network: string, netsize: string) {
  await frame.locator('#network').fill(network);
  await frame.locator('#netsize').fill(netsize);
  await frame.locator('#btn_go').click();
}

async function closeWarning(frame: FrameLocator) {
  const modal = frame.locator('#notifyModal');
  await expect(modal).toBeVisible();
  await modal.locator('.modal-header .btn-close').click();
  await expect(modal).toBeHidden();
}

async function openTool(frame: FrameLocator, itemId: string) {
  const menu = frame.locator('#input_form .dropdown-menu');
  if (!(await menu.isVisible())) {
    await frame.locator('#input_form .dropdown-toggle').click();
  }
  await expect(menu).toBeVisible();
  await frame.locator(itemId).click();
}

async function importJson(frame: FrameLocator, value: string) {
  await openTool(frame, '#btn_import_export');
  const modal = frame.locator('#importExportModal');
  await expect(modal).toBeVisible();
  await frame.locator('#importExportArea').fill(value);
  await frame.locator('#importBtn').click();
}

test.describe('Network - visual-subnet-calculator', () => {
  test('renders default subnet, additional columns, split/join notes and colors and theme switches', async ({
    page,
  }) => {
    const frame = await openCalculator(page);
    const rows = frame.locator('#calcbody tr');

    await expect(rows.first().locator('.row_range')).toHaveText('10.0.0.0 - 10.0.255.255');
    await expect(rows.first().locator('.row_usable')).toHaveText('10.0.0.1 - 10.0.255.254');
    await expect(rows.first().locator('.row_hosts')).toHaveText('65534');
    await expect(rows.first().locator('.note input')).toHaveValue('');
    await expect(frame.locator('body')).toHaveAttribute('data-print-title', '10.0.0.0/16');
    await expect(frame.locator('body')).toHaveAttribute('data-print-url', /visual-subnet-calculator\?c=1/);
    await expect(frame.locator('.print-footer')).toHaveText(
      /^URL: .*\/visual-subnet-calculator\?c=1/,
    );

    const ipCell = rows.first().locator('.row_ip');
    await expect(ipCell).toBeHidden();
    await frame.locator('#toggleColumns').click();
    await expect(frame.locator('#toggleColumns')).toContainText('Hide Additional Columns');
    await expect(rows.first().locator('.row_ip')).toBeVisible();
    await expect(rows.first().locator('.row_ip')).toHaveText('10.0.0.0');
    await expect(rows.first().locator('.row_cidr')).toHaveText('/16');
    await expect(rows.first().locator('.row_mask')).toHaveText('255.255.0.0');
    await expect(rows.first().locator('.row_type')).toHaveText('RFC1918');
    await frame.locator('#toggleColumns').click();
    await expect(frame.locator('#toggleColumns')).toContainText('Show Additional Columns');
    await expect(rows.first().locator('.row_ip')).toBeHidden();

    await frame.locator('#toggleSplitJoin').click();
    await expect(frame.locator('#toggleSplitJoin')).toContainText('Show Split/Join');
    await expect(rows.first().locator('td.split')).toBeHidden();
    await frame.locator('#toggleSplitJoin').click();
    await expect(frame.locator('#toggleSplitJoin')).toContainText('Hide Split/Join');
    await expect(rows.first().locator('td.split')).toBeVisible();

    await frame.locator('#theme_light').click();
    await expect(frame.locator('html')).toHaveAttribute('data-bs-theme', 'light');
    await expect(frame.locator('#theme_light')).toHaveClass(/btn-secondary/);
    await expect(frame.locator('#theme_dark')).toHaveClass(/btn-outline-secondary/);
    await frame.locator('#theme_dark').click();
    await expect(frame.locator('html')).toHaveAttribute('data-bs-theme', 'dark');
    await expect(frame.locator('#theme_dark')).toHaveClass(/btn-secondary/);
    await expect(frame.locator('#theme_light')).toHaveClass(/btn-outline-secondary/);
    await frame.locator('#theme_light').click();
    await expect(frame.locator('html')).toHaveAttribute('data-bs-theme', 'light');

    await frame.locator('#colors_word_open').click();
    await expect(frame.locator('#color_palette')).toBeVisible();
    await frame.locator('#palette_picker_1').click();
    await rows.first().locator('.row_hosts').click();
    await expect(rows.first()).toHaveCSS('background-color', 'rgb(255, 173, 173)');
    await frame.locator('#colors_word_close').click();
    await expect(frame.locator('#color_palette')).toBeHidden();

    const note = rows.first().locator('.note input');
    await note.fill('Office');
    await note.blur();
    await rows.first().locator('td.split').click();
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('.row_address')).toHaveText('10.0.0.0/17');
    await expect(rows.nth(0).locator('.row_range')).toHaveText('10.0.0.0 - 10.0.127.255');
    await expect(rows.nth(0).locator('.row_usable')).toHaveText('10.0.0.1 - 10.0.127.254');
    await expect(rows.nth(0).locator('.row_hosts')).toHaveText('32766');
    await expect(rows.nth(1).locator('.row_address')).toHaveText('10.0.128.0/17');
    await expect(rows.nth(1).locator('.row_hosts')).toHaveText('32766');
    await expect(rows.nth(0).locator('.note input')).toHaveValue('Office');
    await expect(rows.nth(1).locator('.note input')).toHaveValue('Office');
    await expect(rows.nth(0)).toHaveCSS('background-color', 'rgb(255, 173, 173)');
    await expect(rows.nth(1)).toHaveCSS('background-color', 'rgb(255, 173, 173)');

    await rows.nth(0).locator('.note input').fill('A');
    await rows.nth(0).locator('.note input').blur();
    await expect(rows.nth(1).locator('.note input')).toHaveValue('Office');
    await rows.nth(0).locator('td.join').click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator('.row_address')).toHaveText('10.0.0.0/16');
    await expect(rows.first().locator('.note input')).toHaveValue('');
    await expect(rows.first()).toHaveCSS('background-color', 'rgb(255, 173, 173)');

    await frame.locator('#colors_word_open').click();
    await expect(frame.locator('#color_palette')).toBeVisible();
    await frame.locator('#reset_colors').click();
    await expect.poll(() => rows.first().evaluate((element) => element.getAttribute('style'))).toBeNull();
    await frame.locator('#colors_word_close').click();
    await expect(frame.locator('#color_palette')).toBeHidden();

    await rows.first().locator('td.split').click();
    await expect(rows).toHaveCount(2);
    await rows.nth(0).locator('.note input').fill('Shared');
    await rows.nth(0).locator('.note input').blur();
    await rows.nth(1).locator('.note input').fill('Shared');
    await rows.nth(1).locator('.note input').blur();
    await rows.nth(0).locator('td.join').click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator('.note input')).toHaveValue('Shared');
  });

  test('switches every cloud mode with its reservations, validates input and enforces minimum subnet sizes', async ({
    page,
  }) => {
    const frame = await openCalculator(page);
    const rows = frame.locator('#calcbody tr');

    await setNetwork(frame, '192.168.1.0', '24');
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator('.row_address')).toHaveText('192.168.1.0/24');
    await expect(rows.first().locator('.row_range')).toHaveText('192.168.1.0 - 192.168.1.255');
    await expect(rows.first().locator('.row_usable')).toHaveText('192.168.1.1 - 192.168.1.254');
    await expect(rows.first().locator('.row_hosts')).toHaveText('254');
    await expect(frame.locator('#useableHeader')).toHaveText('Usable IPs');

    await openTool(frame, '#dropdown_aws');
    await expect(frame.locator('#useableHeader')).toHaveText('Usable IPs (AWS)');
    await expect(rows.first().locator('.row_usable')).toHaveText('192.168.1.4 - 192.168.1.254');
    await expect(rows.first().locator('.row_hosts')).toHaveText('251');
    await expect(frame.locator('#dropdown_aws')).toHaveClass(/active/);
    await expect(frame.locator('#dropdown_standard')).not.toHaveClass(/active/);

    await frame.locator('#netsize').fill('30');
    await frame.locator('#btn_go').click();
    await expect(frame.locator('#notifyModal')).toBeVisible();
    await expect(frame.locator('#notifyModal .modal-body')).toContainText(
      'Please correct the errors in the form!',
    );
    await expect(frame.locator('#netsize')).toHaveClass(/error/);
    await expect(
      frame.locator('.tooltip-inner').filter({ hasText: 'AWS Mode - Network size must be between /0 and /28' }).first(),
    ).toBeVisible();
    await closeWarning(frame);
    await frame.locator('#netsize').fill('24');

    await openTool(frame, '#dropdown_azure');
    await expect(frame.locator('#useableHeader')).toHaveText('Usable IPs (Azure)');
    await expect(rows.first().locator('.row_usable')).toHaveText('192.168.1.4 - 192.168.1.254');
    await expect(rows.first().locator('.row_hosts')).toHaveText('251');

    await openTool(frame, '#dropdown_gcp');
    await expect(frame.locator('#useableHeader')).toHaveText('Usable IPs (GCP)');
    await expect(rows.first().locator('.row_usable')).toHaveText('192.168.1.2 - 192.168.1.253');
    await expect(rows.first().locator('.row_hosts')).toHaveText('252');

    await openTool(frame, '#dropdown_oci');
    await expect(frame.locator('#useableHeader')).toHaveText('Usable IPs (OCI)');
    await expect(rows.first().locator('.row_usable')).toHaveText('192.168.1.2 - 192.168.1.254');
    await expect(rows.first().locator('.row_hosts')).toHaveText('253');

    await openTool(frame, '#dropdown_standard');
    await expect(frame.locator('#useableHeader')).toHaveText('Usable IPs');
    await expect(rows.first().locator('.row_usable')).toHaveText('192.168.1.1 - 192.168.1.254');
    await expect(rows.first().locator('.row_hosts')).toHaveText('254');

    for (const [modeId, label, min] of [
      ['#dropdown_aws', 'AWS', '28'],
      ['#dropdown_azure', 'Azure', '29'],
      ['#dropdown_gcp', 'GCP', '29'],
      ['#dropdown_oci', 'OCI', '30'],
    ] as const) {
      await openTool(frame, '#dropdown_standard');
      await setNetwork(frame, '10.0.0.0', min);
      await openTool(frame, modeId);
      await expect(frame.locator('#useableHeader')).toHaveText(`Usable IPs (${label})`);
      await rows.first().locator('td.split').click();
      await expect(frame.locator('#notifyModal')).toBeVisible();
      await expect(frame.locator('#notifyModal .modal-body')).toContainText(
        `The minimum IPv4 subnet size for ${label} is /${min}.`,
      );
      await closeWarning(frame);
      await expect(rows.first().locator('.row_address')).toHaveText(`10.0.0.0/${min}`);
    }
    await openTool(frame, '#dropdown_standard');

    await frame.locator('#network').fill('999.1.1.1');
    await frame.locator('#netsize').fill('33');
    await frame.locator('#btn_go').click();
    await expect(frame.locator('#notifyModal')).toBeVisible();
    await expect(frame.locator('#notifyModal .modal-body')).toContainText(
      'Please correct the errors in the form!',
    );
    await expect(frame.locator('#network')).toHaveClass(/error/);
    await expect(frame.locator('#netsize')).toHaveClass(/error/);
    await expect(
      frame.locator('.tooltip-inner').filter({ hasText: 'Must be a valid IPv4 Address' }).first(),
    ).toBeVisible();
    await expect(
      frame.locator('.tooltip-inner').filter({ hasText: 'Network size must be between /0 and /32' }).first(),
    ).toBeVisible();
    await closeWarning(frame);
    await expect(rows.first().locator('.row_address')).toHaveText('10.0.0.0/30');

    await setNetwork(frame, '10.0.0.5', '24');
    await expect(frame.locator('#notifyModal')).toBeVisible();
    await expect(frame.locator('#notifyModal .modal-body')).toContainText(
      'Your network input is not on a network boundary for this network size. It has been automatically changed:',
    );
    await expect(frame.locator('#notifyModal .modal-body')).toContainText('10.0.0.5 -> 10.0.0.0');
    await closeWarning(frame);
    await expect(frame.locator('#network')).toHaveValue('10.0.0.0');
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator('.row_address')).toHaveText('10.0.0.0/24');

    await setNetwork(frame, '192.168.1.0', '30');
    await expect(rows.first().locator('.row_address')).toHaveText('192.168.1.0/30');
    await expect(rows.first().locator('.row_range')).toHaveText('192.168.1.0 - 192.168.1.3');
    await expect(rows.first().locator('.row_usable')).toHaveText('192.168.1.1 - 192.168.1.2');
    await expect(rows.first().locator('.row_hosts')).toHaveText('2');
    await rows.first().locator('td.split').click();
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('.row_address')).toHaveText('192.168.1.0/31');
    await expect(rows.nth(0).locator('.row_range')).toHaveText('192.168.1.0 - 192.168.1.1');
    await expect(rows.nth(0).locator('.row_usable')).toHaveText('192.168.1.0 - 192.168.1.1');
    await expect(rows.nth(0).locator('.row_hosts')).toHaveText('2');
    await expect(rows.nth(1).locator('.row_address')).toHaveText('192.168.1.2/31');
    await rows.nth(0).locator('td.split').click();
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('.row_address')).toHaveText('192.168.1.0/32');
    await expect(rows.nth(0).locator('.row_range')).toHaveText('192.168.1.0');
    await expect(rows.nth(0).locator('.row_usable')).toHaveText('192.168.1.0');
    await expect(rows.nth(0).locator('.row_hosts')).toHaveText('1');
    await expect(rows.nth(1).locator('.row_address')).toHaveText('192.168.1.1/32');
    await expect(rows.nth(1).locator('.row_hosts')).toHaveText('1');
    await rows.nth(0).locator('td.split').click();
    await expect(frame.locator('#notifyModal .modal-body')).toContainText(
      'The minimum size for an IPv4 subnet is /32.',
    );
    await closeWarning(frame);
    await expect(rows).toHaveCount(3);

    await openTool(frame, '#dropdown_aws');
    await expect(frame.locator('#notifyModal .modal-body')).toContainText(
      'One or more subnets are smaller than the minimum allowed for AWS.',
    );
    await closeWarning(frame);
    await expect(frame.locator('#useableHeader')).toHaveText('Usable IPs');
    await expect(frame.locator('#dropdown_standard')).toHaveClass(/active/);
  });

  test('exports and imports v1/v2 configs, copies table text and HTML, and reopens the share URL', async ({
    page,
  }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const frame = await openCalculator(page);
    const rows = frame.locator('#calcbody tr');

    await setNetwork(frame, '10.0.0.0', '24');
    await rows.first().locator('td.split').click();
    await expect(rows).toHaveCount(2);
    await rows.nth(0).locator('.note input').fill('A');
    await rows.nth(0).locator('.note input').blur();
    await rows.nth(1).locator('.note input').fill('B');
    await rows.nth(1).locator('.note input').blur();

    await openTool(frame, '#btn_import_export');
    const modal = frame.locator('#importExportModal');
    await expect(modal).toBeVisible();
    const exported = JSON.parse(await frame.locator('#importExportArea').inputValue());
    expect(exported).toEqual({
      config_version: '2',
      base_network: '10.0.0.0/24',
      subnets: {
        '10.0.0.0/24': {
          '10.0.0.0/25': { _note: 'A' },
          '10.0.0.128/25': { _note: 'B' },
        },
      },
    });

    await frame.locator('#importExportArea').fill(
      JSON.stringify({
        config_version: '2',
        operating_mode: 'AWS',
        base_network: '172.16.0.0/24',
        subnets: {
          '172.16.0.0/24': {
            '172.16.0.0/25': { _note: 'Web' },
            '172.16.0.128/25': { _note: 'DB' },
          },
        },
      }),
    );
    await frame.locator('#importBtn').click();
    await expect(modal).toBeHidden();
    await expect(frame.locator('#network')).toHaveValue('172.16.0.0');
    await expect(frame.locator('#netsize')).toHaveValue('24');
    await expect(frame.locator('#useableHeader')).toHaveText('Usable IPs (AWS)');
    await expect(frame.locator('#dropdown_aws')).toHaveClass(/active/);
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('.row_address')).toHaveText('172.16.0.0/25');
    await expect(rows.nth(0).locator('.row_usable')).toHaveText('172.16.0.4 - 172.16.0.126');
    await expect(rows.nth(0).locator('.row_hosts')).toHaveText('123');
    await expect(rows.nth(0).locator('.note input')).toHaveValue('Web');
    await expect(rows.nth(1).locator('.row_address')).toHaveText('172.16.0.128/25');
    await expect(rows.nth(1).locator('.row_usable')).toHaveText('172.16.0.132 - 172.16.0.254');
    await expect(rows.nth(1).locator('.row_hosts')).toHaveText('123');
    await expect(rows.nth(1).locator('.note input')).toHaveValue('DB');
    await expect(frame.locator('body')).toHaveAttribute('data-print-title', '172.16.0.0/24');

    await openTool(frame, '#btn_import_export');
    await expect(modal).toBeVisible();
    await frame.locator('#importExportArea').fill('not json');
    await frame.locator('#importBtn').click();
    await expect(modal).toBeVisible();
    await expect(frame.locator('#importError')).toBeVisible();
    await expect(frame.locator('#importError')).toContainText('Invalid configuration:');
    await frame.locator('#importExportArea').fill(
      JSON.stringify({
        config_version: '1',
        subnets: {
          '10.20.0.0/24': {
            '10.20.0.0/25': { _n: 'Legacy' },
            '10.20.0.128/25': { _c: '#ffadadff' },
          },
        },
      }),
    );
    await frame.locator('#importBtn').click();
    await expect(modal).toBeHidden();
    await expect(frame.locator('#network')).toHaveValue('10.20.0.0');
    await expect(frame.locator('#useableHeader')).toHaveText('Usable IPs');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('.row_address')).toHaveText('10.20.0.0/25');
    await expect(rows.nth(0).locator('.note input')).toHaveValue('Legacy');
    await expect(rows.nth(1).locator('.row_address')).toHaveText('10.20.0.128/25');
    await expect(rows.nth(1)).toHaveCSS('background-color', 'rgb(255, 173, 173)');

    const expectedText = [
      'Network Address\tIP\tCIDR\tMask\tType\tRange of Addresses\tUsable IPs\tHosts\tNote',
      '10.20.0.0/24\t10.20.0.0\t/24\t255.255.255.0\tRFC1918\t10.20.0.0 - 10.20.0.255\t10.20.0.1 - 10.20.0.254\t254\tParent Network',
      '10.20.0.0/25\t10.20.0.0\t/25\t255.255.255.128\tRFC1918\t10.20.0.0 - 10.20.0.127\t10.20.0.1 - 10.20.0.126\t126\tLegacy',
      '10.20.0.128/25\t10.20.0.128\t/25\t255.255.255.128\tRFC1918\t10.20.0.128 - 10.20.0.255\t10.20.0.129 - 10.20.0.254\t126\t',
    ].join('\n');
    const expectedHtml =
      '<table><thead><tr><th>Network Address</th><th>IP</th><th>CIDR</th><th>Mask</th><th>Type</th><th>Range of Addresses</th><th>Usable IPs</th><th>Hosts</th><th>Note</th></tr></thead><tbody>' +
      '<tr><td>10.20.0.0/24</td><td>10.20.0.0</td><td>/24</td><td>255.255.255.0</td><td>RFC1918</td><td>10.20.0.0 - 10.20.0.255</td><td>10.20.0.1 - 10.20.0.254</td><td>254</td><td>Parent Network</td></tr>' +
      '<tr><td>10.20.0.0/25</td><td>10.20.0.0</td><td>/25</td><td>255.255.255.128</td><td>RFC1918</td><td>10.20.0.0 - 10.20.0.127</td><td>10.20.0.1 - 10.20.0.126</td><td>126</td><td>Legacy</td></tr>' +
      '<tr><td>10.20.0.128/25</td><td>10.20.0.128</td><td>/25</td><td>255.255.255.128</td><td>RFC1918</td><td>10.20.0.128 - 10.20.0.255</td><td>10.20.0.129 - 10.20.0.254</td><td>126</td><td></td></tr>' +
      '</tbody></table>';
    await frame.locator('#copyTable').click();
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe(expectedText);
    const clipboardHtml = await page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        if (item.types.includes('text/html')) {
          const html = await (await item.getType('text/html')).text();
          return new DOMParser().parseFromString(html, 'text/html').body.firstElementChild?.outerHTML ?? html;
        }
      }
      return '';
    });
    expect(clipboardHtml).toBe(expectedHtml);

    await frame.locator('#copy_url').click();
    await expect(frame.locator('#copy_url span')).toHaveText('Copied!');
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toMatch(/\/visual-subnet-calculator\?c=1/);
    const shareUrl = await page.evaluate(() => navigator.clipboard.readText());
    expect(shareUrl).toMatch(/\/visual-subnet-calculator\?c=1[A-Za-z0-9%+$-]+$/);
    expect(shareUrl.startsWith(`${new URL(page.url()).origin}/visual-subnet-calculator?c=1`)).toBe(
      true,
    );
    await expect(frame.locator('.print-footer')).toHaveText(`URL: ${shareUrl}`);

    const shared = await page.context().newPage();
    await shared.goto(shareUrl);
    const sharedFrame = shared.frameLocator('iframe');
    const sharedRows = sharedFrame.locator('#calcbody tr');
    await expect(sharedRows).toHaveCount(2);
    await expect(sharedRows.nth(0).locator('.row_address')).toHaveText('10.20.0.0/25');
    await expect(sharedRows.nth(0).locator('.note input')).toHaveValue('Legacy');
    await expect(sharedRows.nth(1).locator('.row_address')).toHaveText('10.20.0.128/25');
    await expect(sharedRows.nth(1)).toHaveCSS('background-color', 'rgb(255, 173, 173)');
    await shared.close();
  });

  test('analyses aligned networks with gaps and overlaps', async ({ page }) => {
    const frame = await openCalculator(page);
    const rows = frame.locator('#calcbody tr');
    await frame.locator('[data-bs-target="#autoAllocationBody"]').click();
    await expect(frame.locator('#subnetRequests')).toBeVisible();

    await importJson(
      frame,
      JSON.stringify({
        config_version: '2',
        base_network: '10.30.0.0/24',
        subnets: {
          '10.30.0.0/24': {
            '10.30.0.0/26': {},
            '10.30.0.128/26': {},
          },
        },
      }),
    );
    await expect(frame.locator('#importExportModal')).toBeHidden();
    await expect(rows).toHaveCount(2);
    await frame.locator('#btn_validate_alignment').click();
    const results = frame.locator('#allocation_results');
    await expect(results.locator('.alert-info')).toContainText('Total Subnets: 2');
    await expect(results.locator('.alert-info')).toContainText('Total Allocated: 128 addresses (50.0%)');
    await expect(results.locator('.alert-info')).toContainText('Total Available: 128 addresses');
    await expect(results.locator('.alert-warning')).toContainText(
      'Gap of 64 addresses between 10.30.0.0/26 and 10.30.0.128/26 (10.30.0.64 - 10.30.0.127)',
    );

    await importJson(
      frame,
      JSON.stringify({
        config_version: '2',
        base_network: '10.50.0.0/24',
        subnets: {
          '10.50.0.0/24': {
            '10.50.0.0/25': {},
            '10.50.0.128/25': {},
          },
        },
      }),
    );
    await expect(frame.locator('#importExportModal')).toBeHidden();
    await frame.locator('#btn_validate_alignment').click();
    await expect(results.locator('.alert-info')).toContainText('Total Subnets: 2');
    await expect(results.locator('.alert-info')).toContainText('Total Allocated: 256 addresses (100.0%)');
    await expect(results.locator('.alert-info')).toContainText('Total Available: 0 addresses');
    await expect(results.locator('.alert-success')).toHaveText(
      'All subnets are properly aligned with no gaps!',
    );

    await importJson(
      frame,
      JSON.stringify({
        config_version: '2',
        base_network: '10.40.0.0/24',
        subnets: {
          '10.40.0.0/24': {
            '10.40.0.0/25': {},
            '10.40.0.0/26': {},
          },
        },
      }),
    );
    await expect(frame.locator('#importExportModal')).toBeHidden();
    await frame.locator('#btn_validate_alignment').click();
    await expect(results.locator('.alert-danger')).toContainText(
      'Overlap detected: 10.40.0.0/25 overlaps with 10.40.0.0/26',
    );
  });

  test('auto-allocates subnets with validation errors, reordering, sorting, padding, alignment and full-space errors', async ({
    page,
  }) => {
    const frame = await openCalculator(page);
    const rows = frame.locator('#calcbody tr');
    const results = frame.locator('#allocation_results');
    await frame.locator('[data-bs-target="#autoAllocationBody"]').click();
    await expect(frame.locator('#subnetRequests')).toBeVisible();

    await frame.locator('#btn_auto_allocate').click();
    await expect(results.locator('.alert-warning')).toHaveText('Please enter subnet requirements');

    await frame.locator('#subnetRequests').fill('web /24');
    await frame.locator('#reserveSpace').fill('/35');
    await frame.locator('#btn_auto_allocate').click();
    await expect(results.locator('.alert-danger')).toHaveText(
      'Invalid padding size. Use empty, 0, /0, or /9 through /32',
    );

    await frame.locator('#reserveSpace').fill('');
    await frame.locator('#futureSubnetSize').fill('abc');
    await frame.locator('#btn_auto_allocate').click();
    await expect(results.locator('.alert-danger')).toHaveText(
      'Invalid alignment size. Use empty, 0, /0, or /9 through /32',
    );

    await frame.locator('#futureSubnetSize').fill('');
    await frame.locator('#subnetRequests').fill('web servers');
    await frame.locator('#btn_auto_allocate').click();
    await expect(results.locator('.alert-danger')).toContainText('Subnet Requirements Errors:');
    await expect(results.locator('.alert-danger')).toContainText(
      'Line 1: Invalid format "web servers" (use "name /size" or "name size")',
    );

    await frame.locator('#subnetRequests').fill('web /8');
    await frame.locator('#btn_auto_allocate').click();
    await expect(results.locator('.alert-danger')).toContainText(
      'web: Invalid subnet size /8 (must be /9 to /32)',
    );

    await frame.locator('#subnetRequests').fill('a /28\nb /28');
    await frame.locator('#subnetRequests').evaluate((element) => {
      const textarea = element as HTMLTextAreaElement;
      textarea.focus();
      textarea.setSelectionRange(0, 0);
    });
    await frame.locator('#moveLineDown').click();
    await expect(frame.locator('#subnetRequests')).toHaveValue('b /28\na /28');
    await frame.locator('#moveLineUp').click();
    await expect(frame.locator('#subnetRequests')).toHaveValue('a /28\nb /28');

    await setNetwork(frame, '10.0.0.0', '24');
    await frame.locator('#subnetRequests').fill('a /28\nb /28');
    await frame.locator('#reserveSpace').fill('/28');
    await frame.locator('#btn_auto_allocate').click();
    const successItems = results.locator('.alert-success li');
    await expect(results.locator('.alert-success')).toContainText('Allocated Subnets:');
    await expect(successItems).toHaveText([
      'a: 10.0.0.0/28',
      '(spare): 10.0.0.16/28',
      'b: 10.0.0.32/28',
    ]);
    await expect(rows).toHaveCount(6);
    await expect(rows.nth(0).locator('.row_address')).toHaveText('10.0.0.0/28');
    await expect(rows.nth(1).locator('.row_address')).toHaveText('10.0.0.16/28');
    await expect(rows.nth(2).locator('.row_address')).toHaveText('10.0.0.32/28');
    await expect(rows.nth(3).locator('.row_address')).toHaveText('10.0.0.48/28');
    await expect(rows.nth(4).locator('.row_address')).toHaveText('10.0.0.64/26');
    await expect(rows.nth(5).locator('.row_address')).toHaveText('10.0.0.128/25');
    await expect
      .poll(() =>
        frame
          .locator('#calcbody .note input')
          .evaluateAll((elements) => elements.map((element) => (element as HTMLInputElement).value)),
      )
      .toEqual(['a', '(spare)', 'b', '', '', '']);

    await frame.locator('#reserveSpace').fill('');
    await frame.locator('#futureSubnetSize').fill('/26');
    await expect(frame.locator('#alignLargeOnly')).not.toBeChecked();
    await frame.locator('#btn_auto_allocate').click();
    await expect(successItems).toHaveText([
      'a: 10.0.0.0/28',
      '(spare): 10.0.0.16/28',
      '(spare): 10.0.0.32/27',
      'b: 10.0.0.64/28',
    ]);

    await frame.locator('#alignLargeOnly').check();
    await frame.locator('#btn_auto_allocate').click();
    await expect(successItems).toHaveText(['a: 10.0.0.0/28', 'b: 10.0.0.16/28']);

    await frame.locator('#alignLargeOnly').uncheck();
    await frame.locator('#futureSubnetSize').fill('');
    await frame.locator('#subnetRequests').fill('z /28\na /28');
    await frame.locator('#sortOrder').selectOption('alphabetical');
    await frame.locator('#btn_auto_allocate').click();
    await expect(successItems).toHaveText(['a: 10.0.0.0/28', 'z: 10.0.0.16/28']);

    await frame.locator('#sortOrder').selectOption('optimal');
    await frame.locator('#subnetRequests').fill('small /28\nbig /25');
    await frame.locator('#btn_auto_allocate').click();
    await expect(successItems).toHaveText([
      'big: 10.0.0.0/25',
      'small: 10.0.0.128/28',
    ]);

    await frame.locator('#sortOrder').selectOption('preserve');
    await frame.locator('#subnetRequests').fill('a /24\nb /24');
    await frame.locator('#btn_auto_allocate').click();
    await expect(results.locator('.alert-danger')).toContainText('Errors:');
    await expect(results.locator('.alert-danger')).toContainText('Not enough space for b /24');
    await expect(results.locator('.alert-success li')).toHaveText(['a: 10.0.0.0/24']);
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator('.row_address')).toHaveText('10.0.0.0/24');
    await expect(rows.first().locator('.note input')).toHaveValue('a');
  });

  test('validates and copies mirrored networks and replaces the source layout with the mirror regression', async ({
    page,
  }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const frame = await openCalculator(page);
    const rows = frame.locator('#calcbody tr');

    await setNetwork(frame, '10.0.0.0', '24');
    await rows.first().locator('td.split').click();
    await expect(rows).toHaveCount(2);
    await rows.nth(0).locator('.note input').fill('A');
    await rows.nth(0).locator('.note input').blur();
    await rows.nth(1).locator('.note input').fill('B');
    await rows.nth(1).locator('.note input').blur();

    await frame.locator('#generateMirror').click();
    const modal = frame.locator('#mirrorModal');
    await expect(modal).toBeVisible();
    await expect(frame.locator('#sourceNetworkDisplay')).toHaveText('10.0.0.0/24');
    await expect(frame.locator('#sourceLabel')).toHaveValue('Blue');
    await expect(frame.locator('#mirrorLabel')).toHaveValue('Green');
    await expect(frame.locator('#mirrorNetwork')).toHaveValue('10.100.0.0');
    await expect(frame.locator('#mirrorNetwork')).toHaveClass(/is-valid/);
    await expect(frame.locator('#copySourceAndMirror')).toBeEnabled();
    await expect(frame.locator('#confirmMirror')).toBeEnabled();

    await frame.locator('#mirrorNetwork').fill('10.100.0.1');
    await expect(frame.locator('#mirrorNetwork')).toHaveClass(/is-invalid/);
    await expect(frame.locator('#mirrorSizeHint')).toHaveText('Network must be aligned to /24 boundary');
    await expect(frame.locator('#copySourceAndMirror')).toBeDisabled();
    await expect(frame.locator('#confirmMirror')).toBeDisabled();

    await frame.locator('#mirrorNetwork').fill('abc');
    await expect(frame.locator('#mirrorSizeHint')).toHaveText('Invalid IP address format');
    await expect(frame.locator('#confirmMirror')).toBeDisabled();

    await frame.locator('#mirrorNetwork').fill('10.100.0.0');
    await expect(frame.locator('#mirrorNetwork')).toHaveClass(/is-valid/);
    await expect(frame.locator('#mirrorSizeHint')).toHaveText(
      'Enter the base network for the mirror (must use same CIDR size as original - /24)',
    );
    await expect(frame.locator('#confirmMirror')).toBeEnabled();

    await frame.locator('#sourceLabel').fill('Primary');
    await frame.locator('#mirrorLabel').fill('DR');
    const expectedCopy = [
      'Source/Mirror\tNetwork Address\tIP\tCIDR\tMask\tType\tRange of Addresses\tUsable IPs\tHosts\tNote',
      'Primary\t10.0.0.0/24\t10.0.0.0\t/24\t255.255.255.0\tRFC1918\t10.0.0.0 - 10.0.0.255\t10.0.0.1 - 10.0.0.254\t254\tParent Network',
      'Primary\t10.0.0.0/25\t10.0.0.0\t/25\t255.255.255.128\tRFC1918\t10.0.0.0 - 10.0.0.127\t10.0.0.1 - 10.0.0.126\t126\tA',
      'Primary\t10.0.0.128/25\t10.0.0.128\t/25\t255.255.255.128\tRFC1918\t10.0.0.128 - 10.0.0.255\t10.0.0.129 - 10.0.0.254\t126\tB',
      'DR\t10.100.0.0/24\t10.100.0.0\t/24\t255.255.255.0\tRFC1918\t10.100.0.0 - 10.100.0.255\t10.100.0.1 - 10.100.0.254\t254\tParent Network',
      'DR\t10.100.0.0/25\t10.100.0.0\t/25\t255.255.255.128\tRFC1918\t10.100.0.0 - 10.100.0.127\t10.100.0.1 - 10.100.0.126\t126\tA',
      'DR\t10.100.0.128/25\t10.100.0.128\t/25\t255.255.255.128\tRFC1918\t10.100.0.128 - 10.100.0.255\t10.100.0.129 - 10.100.0.254\t126\tB',
    ].join('\n');
    await frame.locator('#copySourceAndMirror').click();
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe(expectedCopy);

    await frame.locator('#confirmMirror').click();
    await expect(modal).toBeHidden();
    await expect(frame.locator('#network')).toHaveValue('10.100.0.0');
    await expect(frame.locator('#netsize')).toHaveValue('24');
    await expect(frame.locator('body')).toHaveAttribute('data-print-title', '10.100.0.0/24');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('.row_address')).toHaveText('10.100.0.0/25');
    await expect(rows.nth(0).locator('.row_range')).toHaveText('10.100.0.0 - 10.100.0.127');
    await expect(rows.nth(0).locator('.row_usable')).toHaveText('10.100.0.1 - 10.100.0.126');
    await expect(rows.nth(0).locator('.row_hosts')).toHaveText('126');
    await expect(rows.nth(0).locator('.note input')).toHaveValue('A (DR)');
    await expect(rows.nth(1).locator('.row_address')).toHaveText('10.100.0.128/25');
    await expect(rows.nth(1).locator('.row_range')).toHaveText('10.100.0.128 - 10.100.0.255');
    await expect(rows.nth(1).locator('.row_hosts')).toHaveText('126');
    await expect(rows.nth(1).locator('.note input')).toHaveValue('B (DR)');
    await expect(frame.locator('.print-footer')).toHaveText(/^URL: .*\/visual-subnet-calculator\?c=1/);
  });
});