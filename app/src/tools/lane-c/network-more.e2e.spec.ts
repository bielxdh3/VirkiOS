import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const area = (page: Page, nth = 0) => page.getByTestId('area-content').nth(nth);
const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

async function shows(target: Locator, expected: string) {
  await expect
    .poll(async () => (await target.innerText()).replace(/\r/g, '').trim())
    .toBe(expected);
}

async function visibleText(target: Locator) {
  return (await target.innerText()).replace(/\s+/g, ' ').trim();
}

async function chooseRadio(scope: Locator | Page, label: string) {
  const radio = scope.locator('.n-radio, .n-radio-button').filter({ hasText: label });
  await expect(radio).toHaveCount(1);
  await radio.click();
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

async function scrollNativeOptionIntoView(page: Page, menu: Locator, option: string) {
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

async function chooseNativeSelect(page: Page, select: Locator, option: string) {
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = await scrollNativeOptionIntoView(page, menu, option);
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
  await expect(select.locator('.n-base-selection')).toContainText(option);
}

async function addNativeOption(page: Page, select: Locator, option: string) {
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.locator('.n-base-suffix').click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = await scrollNativeOptionIntoView(page, menu, option);
  await expect(entry).toHaveCount(1);
  await entry.click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
}

async function setCheckbox(checkbox: Locator, checked: boolean) {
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

test('firewalld-generator: builds add and remove commands for every zone, rule type and permanent setting', async ({
  page,
}) => {
  const tool = texts('firewalld-generator');
  await page.goto('/firewalld-generator');

  const zone = formItem(page, tool['label-zone']).locator('.n-select');
  const action = formItem(page, tool['label-action']).locator('.n-select');
  const ruleType = formItem(page, tool['label-rule-type']).locator('.n-select');
  const permanent = formItem(page, tool['label-permanent']).locator('.n-select');
  const value = page.getByPlaceholder(tool['placeholder-enter-the-service-port-protocol']);
  const suffix = ' --permanent && firewall-cmd --reload';

  await expect(area(page)).toHaveText('firewall-cmd --zone=public --add-service=http --permanent && firewall-cmd --reload');

  for (const [label, expectedZone] of [
    [tool['label-home'], 'home'],
    [tool['label-work'], 'work'],
    [tool['label-public'], 'public'],
  ] as const) {
    await chooseNativeSelect(page, zone, label);
    await expect(area(page)).toHaveText(`firewall-cmd --zone=${expectedZone} --add-service=http${suffix}`);
  }

  for (const [label, expectedAction] of [
    [tool['label-remove'], 'remove'],
    [tool['label-add'], 'add'],
  ] as const) {
    await chooseNativeSelect(page, action, label);
    await expect(area(page)).toHaveText(`firewall-cmd --zone=public --${expectedAction}-service=http${suffix}`);
  }

  await value.fill('8080/tcp');
  for (const [label, expectedType] of [
    [tool['label-port'], 'port'],
    [tool['label-protocol'], 'protocol'],
    [tool['label-rich-rule'], 'rich-rule'],
    [tool['label-service'], 'service'],
  ] as const) {
    await chooseNativeSelect(page, ruleType, label);
    await expect(area(page)).toHaveText(
      `firewall-cmd --zone=public --add-${expectedType}=8080/tcp${suffix}`,
    );
  }

  await chooseNativeSelect(page, permanent, tool['label-no']);
  await expect(area(page)).toHaveText(
    'firewall-cmd --zone=public --add-service=8080/tcp && firewall-cmd --reload',
  );
});

const fstabOptions = [
  ['Standard mount options (rw, suid, dev, exec, auto, nouser, async).', 'defaults'],
  ['Prevents access time updates for better performance.', 'noatime'],
  ['Prevents directory access time updates.', 'nodiratime'],
  ['Updates access time only when modified or accessed after reboot.', 'relatime'],
  ['Mount filesystem as read-only.', 'ro'],
  ['Mount filesystem as read/write.', 'rw'],
  ['Writes synchronously for better integrity.', 'sync'],
  ['Writes asynchronously for better performance.', 'async'],
  ['Allow normal users to mount the filesystem.', 'user'],
  ['Only root can mount.', 'nouser'],
  ['Allows execution of binaries.', 'exec'],
  ['Disables execution of binaries (security measure).', 'noexec'],
  ['Remount as read-only upon errors.', 'errors=remount-ro'],
  ['Mount automatically at boot.', 'auto'],
  ['Requires manual mount.', 'noauto'],
  ['Interpret character or block special devices on the file system.', 'dev'],
  ['Do not interpret character or block special devices on the file system.', 'nodev'],
  ['Permit the operation of suid, and sgid bits.', 'suid'],
  ['Block the operation of suid, and sgid bits.', 'nosuid'],
] as const;
const fstabOptionLabel = ([description, value]: readonly [string, string]) => `${description} (${value})`;

async function openFstab(page: Page) {
  const tool = texts('fstab-generator');
  await page.goto('/fstab-generator');
  const device = page.getByPlaceholder(tool['placeholder-dev-sda1-or-uuid-or-server-path']);
  const mountPoint = page.getByPlaceholder(tool['placeholder-mnt-data-or-home']);
  await device.fill('/dev/sda1');
  await mountPoint.fill('/mnt/data');
  return {
    tool,
    device,
    mountPoint,
    fsType: formItem(page, tool['label-filesystem-type']).locator('.n-select'),
    fsOptions: formItem(page, tool['label-filesystem-options']).locator('.n-select'),
    dump: formItem(page, tool['label-dump-determines-whether-the-dump-utility-should-back-up-this-filesystem']).locator('.n-select'),
    pass: formItem(page, tool['label-pass-controls-the-order-for-filesystem-checks-at-boot']).locator('.n-select'),
  };
}

test('fstab-generator: builds a line for every filesystem type and clears output without device', async ({
  page,
}) => {
  const { device, fsType } = await openFstab(page);
  await shows(area(page), '/dev/sda1 /mnt/data auto defaults 0 0');

  for (const fileSystem of [
    'auto', 'ext2', 'ext3', 'ext4', 'xfs', 'btrfs', 'jfs', 'reiserfs', 'nfs', 'cifs', 'smbfs', 'tmpfs',
    'devtmpfs', 'overlay', 'aufs', 'iso9660', 'udf', 'vfat', 'ntfs', 'swap',
  ]) {
    await chooseNativeSelect(page, fsType, fileSystem);
    await shows(area(page), `/dev/sda1 /mnt/data ${fileSystem} defaults 0 0`);
  }

  await device.fill('');
  await shows(area(page), '');
});

test('fstab-generator: offers every standard mount option', async ({ page }) => {
  const { fsOptions } = await openFstab(page);
  for (const option of fstabOptions) {
    await addNativeOption(page, fsOptions, fstabOptionLabel(option));
  }
  await shows(area(page), `/dev/sda1 /mnt/data auto ${fstabOptions.map((option) => option[1]).join(',')} 0 0`);
});

test('fstab-generator: offers the reserved NFS, CIFS and tmpfs options', async ({ page }) => {
  let { fsType, fsOptions } = await openFstab(page);
  await chooseNativeSelect(page, fsType, 'nfs');
  const nfsOptions: string[] = [];
  for (const [label, value] of [
    ['Use NFS protocol version 3. (vers=3)', 'vers=3'],
    ['Fail after timeout if server is unreachable. (soft)', 'soft'],
    ['Retry indefinitely if server is unreachable. (hard)', 'hard'],
    ['Tunable read/write buffer sizes. (rsize=8192,wsize=8192)', 'rsize=8192,wsize=8192'],
  ] as const) {
    await addNativeOption(page, fsOptions, label);
    nfsOptions.push(value);
    await shows(area(page), `/dev/sda1 /mnt/data nfs ${nfsOptions.join(',')} 0 0`);
  }

  ({ fsType, fsOptions } = await openFstab(page));
  await chooseNativeSelect(page, fsType, 'cifs');
  await addNativeOption(page, fsOptions, 'Use NTLM security protocol. (sec=ntlm)');
  await shows(area(page), '/dev/sda1 /mnt/data cifs sec=ntlm 0 0');

  ({ fsType, fsOptions } = await openFstab(page));
  await chooseNativeSelect(page, fsType, 'tmpfs');
  await addNativeOption(page, fsOptions, 'Define tmpfs size limit. (size=512M)');
  await addNativeOption(page, fsOptions, 'Set permissions on tmpfs mount. (mode=1777)');
  await shows(area(page), '/dev/sda1 /mnt/data tmpfs size=512M,mode=1777 0 0');
});

test('fstab-generator: covers dump and pass levels, credentials and reloading', async ({ page }) => {
  const { tool, dump, pass } = await openFstab(page);
  for (const [label, value] of [
    [tool['label-include-in-backups'], '1'],
    [tool['label-do-not-include-in-backups'], '0'],
  ] as const) {
    await chooseNativeSelect(page, dump, label);
    await shows(area(page), `/dev/sda1 /mnt/data auto defaults ${value} 0`);
  }
  for (const [label, value] of [
    [tool['label-root-filesystem-first'], '1'],
    [tool['label-other-filesystems-after-root'], '2'],
    [tool['label-no-check'], '0'],
  ] as const) {
    await chooseNativeSelect(page, pass, label);
    await shows(area(page), `/dev/sda1 /mnt/data auto defaults 0 ${value}`);
  }

  await page.getByPlaceholder(tool['placeholder-username']).fill('alice');
  await page.getByPlaceholder(tool['placeholder-password']).fill('s3cret');
  await shows(area(page), '/dev/sda1 /mnt/data auto user=alice,pass=s3cret 0 0');
});

test('rsync-generator: covers local and remote paths and every option in order', async ({ page }) => {
  const tool = texts('rsync-generator');
  await page.goto('/rsync-generator');
  const output = page.getByTestId('area-content').first();
  await expect(output).toHaveText('');
  await expect(page.locator('.n-checkbox')).toHaveCount(12);

  const source = formItem(page, tool['label-source']).locator('input');
  const destination = formItem(page, tool['label-destination']).locator('input');
  const sourceType = formItem(page, tool['label-source-type']);
  const destinationType = formItem(page, tool['label-destination-type']);

  await source.fill('/src');
  await expect(output).toHaveText('');
  await destination.fill('/dest');
  await expect(output).toHaveText('rsync /src /dest');

  const optionValues = [
    '--dry-run', '-a', '-z', '--progress', '--partial', '-v', '-h', '-r', '-L', '--remove-source-files',
    '--delete', '-u',
  ];
  const checkboxes = page.locator('.n-checkbox');
  for (let index = 0; index < optionValues.length; index++) {
    await setCheckbox(checkboxes.nth(index), true);
    await expect(output).toHaveText(
      `rsync ${optionValues.slice(0, index + 1).join(' ')} /src /dest`,
    );
  }

  await chooseRadio(sourceType, tool['tag-remote']);
  await formItem(page, tool['label-source-ssh-username']).locator('input').fill('alice');
  await formItem(page, tool['label-source-ssh-host']).locator('input').fill('source.example.com');
  await chooseRadio(destinationType, tool['tag-remote']);
  await formItem(page, tool['label-destination-ssh-username']).locator('input').fill('bob');
  await formItem(page, tool['label-destination-ssh-host']).locator('input').fill('dest.example.com');
  await expect(output).toHaveText(
    `rsync ${optionValues.join(' ')} alice@source.example.com:/src bob@dest.example.com:/dest`,
  );

  await chooseRadio(destinationType, tool['tag-local']);
  await chooseRadio(sourceType, tool['tag-local']);
  await expect(output).toHaveText(`rsync ${optionValues.join(' ')} /src /dest`);
});

test.describe('shutdown-command-generator', () => {
  test.use({ timezoneId: 'UTC', locale: 'en-US' });
  const tool = texts('shutdown-command-generator');

  test('windows, linux and macOS commands for delay, time, and every option', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-01-01T12:00:00Z'));
    await page.goto('/shutdown-command-generator');
    const output = page.getByTestId('area-content').first();
    const delayNumber = (index: number) => formItem(page, tool['label-delay']).locator('.n-input-number input').nth(index);
    const checkbox = (label: string) => page.getByRole('checkbox', { name: label, exact: true });

    await expect(output).toHaveText('shutdown /s /t 300');

    await setNumber(delayNumber(0), '1');
    await setNumber(delayNumber(1), '0');
    await setNumber(delayNumber(2), '0');
    await expect(output).toHaveText('shutdown /s /t 3600');

    await chooseCustomSelect(page, 0, tool['label-linux']);
    await expect(output).toHaveText('shutdown -h +60');
    await chooseCustomSelect(page, 0, tool['label-macos']);
    await expect(output).toHaveText('sudo shutdown -h +60');
    await chooseCustomSelect(page, 0, tool['label-windows']);
    await expect(output).toHaveText('shutdown /s /t 3600');

    const [force, reboot, logoff, cancel, hibernate] = [
      tool['label-force'],
      tool['label-reboot'],
      tool['label-logoff'],
      tool['label-cancel'],
      tool['label-hibernate'],
    ].map((label) => checkbox(label));
    const expectToggle = async (control: Locator, expected: string, base: string) => {
      await setCheckbox(control, true);
      await expect(output).toHaveText(expected);
      await setCheckbox(control, false);
      await expect(output).toHaveText(base);
    };

    await expectToggle(force, 'shutdown /s /f /t 3600', 'shutdown /s /t 3600');
    await expectToggle(reboot, 'shutdown /r /t 3600', 'shutdown /s /t 3600');
    await setCheckbox(force, true);
    await expectToggle(logoff, 'shutdown /l /f /t 3600', 'shutdown /s /f /t 3600');
    await setCheckbox(force, false);
    await setCheckbox(reboot, false);
    await expectToggle(cancel, 'shutdown /a', 'shutdown /s /t 3600');
    await expectToggle(hibernate, 'shutdown /h', 'shutdown /s /t 3600');

    await chooseCustomSelect(page, 0, tool['label-linux']);
    await expect(output).toHaveText('shutdown -h +60');
    await expectToggle(force, 'shutdown -h +60 now', 'shutdown -h +60');
    await expectToggle(reboot, 'shutdown -r +60', 'shutdown -h +60');
    await expectToggle(logoff, 'logout', 'shutdown -h +60');
    await expectToggle(cancel, 'shutdown -c', 'shutdown -h +60');
    await expectToggle(hibernate, 'sleep 3600 && systemctl hibernate', 'shutdown -h +60');

    await chooseCustomSelect(page, 0, tool['label-macos']);
    await expect(output).toHaveText('sudo shutdown -h +60');
    await expectToggle(reboot, 'sudo shutdown -r +60', 'sudo shutdown -h +60');
    await expectToggle(cancel, 'sudo killall shutdown', 'sudo shutdown -h +60');
    await expectToggle(
      hibernate,
      'sleep 3600 && sudo pmset hibernatemode 25 && sudo pmset sleepnow',
      'sudo shutdown -h +60',
    );
    await chooseCustomSelect(page, 0, tool['label-windows']);
    await expect(output).toHaveText('shutdown /s /t 3600');

    await chooseRadio(page, tool['label-specific-time']);
    const time = page.locator('.n-date-picker input');
    await time.fill('2026-01-01 12:10:00');
    await time.press('Enter');
    await time.blur();
    await expect(time).toHaveValue('2026-01-01 12:10:00');
    await expect(output).toHaveText('shutdown /s /t 600');

    await setCheckbox(hibernate, true);
    await expect(output).toHaveText('shutdown /h');
    await chooseCustomSelect(page, 0, tool['label-linux']);
    await expect(output).toHaveText('sleep 600 && systemctl hibernate');
    await chooseCustomSelect(page, 0, tool['label-macos']);
    await expect(output).toHaveText('sleep 600 && sudo pmset hibernatemode 25 && sudo pmset sleepnow');

    await setCheckbox(hibernate, false);
    await expect(output).toHaveText('sudo shutdown -h 12:10');
    await chooseCustomSelect(page, 0, tool['label-linux']);
    await expect(output).toHaveText('shutdown -h 12:10');
    await chooseCustomSelect(page, 0, tool['label-windows']);
    await expect(output).toHaveText('shutdown /s /t 600');

    await chooseRadio(page, tool['label-delay']);
    await chooseCustomSelect(page, 0, tool['label-linux']);
    await expect(output).toHaveText('shutdown -h +60');
    await chooseCustomSelect(page, 0, tool['label-macos']);
    await expect(output).toHaveText('sudo shutdown -h +60');
    await chooseCustomSelect(page, 0, tool['label-windows']);
    await expect(output).toHaveText('shutdown /s /t 3600');
  });
});

test('tcpdump-generator: composes every field, verbosity and time format', async ({ page }) => {
  const tool = texts('tcpdump-generator');
  await page.goto('/tcpdump-generator');
  const output = page.getByTestId('area-content').first();
  await expect(output).toHaveText('tcpdump');

  const field = (key: string) => page.getByPlaceholder(tool[key], { exact: true });
  await field('placeholder-e-g-eth0').fill('eth0');
  await field('placeholder-e-g-192-168-1-1').fill('192.168.1.1');
  await field('placeholder-e-g-192-168-1-2').fill('192.168.1.2');
  await field('placeholder-e-g-443').fill('443');
  await field('placeholder-e-g-80').fill('80');
  await field('placeholder-e-g-100').fill('100');
  await field('placeholder-e-g-capture-pcap').fill('capture.pcap');
  await field('placeholder-e-g-src-port-443-and-dst-10-0-0-1').fill('src port 443 and dst 10.0.0.1');
  const prefix =
    'tcpdump -i eth0 src host 192.168.1.1 dst host 192.168.1.2 src port 443 dst port 80 -c 100';
  await expect(output).toHaveText(`${prefix} -w capture.pcap src port 443 and dst 10.0.0.1`);

  const checkboxes = [
    [tool['tag-n'], ' -n'],
    [tool['tag-e'], ' -e'],
    [tool['tag-q'], ' -q'],
  ];
  let flags = '';
  for (const [label, flag] of checkboxes) {
    const checkbox = page.getByRole('checkbox', { name: label, exact: true });
    await setCheckbox(checkbox, true);
    flags += flag;
    await expect(output).toHaveText(`${prefix}${flags} -w capture.pcap src port 443 and dst 10.0.0.1`);
  }

  const verbosity = formItem(page, tool['label-verbosity-level']).locator('.n-select');
  for (const [label, flag] of [
    [tool['label-minimal-verbosity-v'], '-v'],
    [tool['label-increased-verbosity-vv'], '-vv'],
    [tool['label-maximum-verbosity-vvv'], '-vvv'],
    [tool['label-normal'], ''],
  ] as const) {
    await chooseNativeSelect(page, verbosity, label);
    await expect(output).toHaveText(
      `${prefix}${flags}${flag ? ` ${flag}` : ''} -w capture.pcap src port 443 and dst 10.0.0.1`,
    );
  }

  const timeFormat = formItem(page, tool['label-time-format']).locator('.n-select');
  for (const [label, flag] of [
    [tool['label-no-timestamp-t'], '-t'],
    [tool['label-timestamp-as-seconds-since-jan-1-1970-tt'], '-tt'],
    [tool['label-delta-micro-second-resolution-between-current-and-previous-line-ttt'], '-ttt'],
    [tool['label-current-time-with-date-yyyy-mm-dd-hh-mm-ss-microsecond-tttt'], '-tttt'],
    [tool['label-delta-micro-second-resolution-between-current-and-first-line-ttttt'], '-ttttt'],
    [tool['label-current-time-hh-mm-ss-microsecond'], ''],
  ] as const) {
    await chooseNativeSelect(page, timeFormat, label);
    await expect(output).toHaveText(
      `${prefix}${flags}${flag ? ` ${flag}` : ''} -w capture.pcap src port 443 and dst 10.0.0.1`,
    );
  }
});

test('option43-generator: shows exact visible values for every wifi and DHCP vendor and multiple addresses', async ({
  page,
}) => {
  const tool = texts('option43-generator');
  await page.goto('/option43-generator');
  const result = page.locator('.c-card').last().locator(':scope > div').nth(1);

  const wifiCases = [
    [tool['label-cisco-aironet'], 'Raw values: Option 43 Type: "Hexadecimal" Value: f104c0a8000f'],
    [
      tool['label-aruba'],
      'Raw values: Option 43 Type: "IP-Address" Value: 192.168.0.15 Option 60 Type: "String/ASCII" Value: "ArubaAP"',
    ],
    [
      tool['label-ruckus-smartzone'],
      'Raw values: Option 43 Type: "Hexadecimal" Value: 060c3139322e3136382e302e3135 Option 60 Type: "String/ASCII" Value: "Ruckus CPE"',
    ],
    [
      tool['label-ruckus-zonedirector'],
      'Raw values: Option 43 Type: "Hexadecimal" Value: 030c3139322e3136382e302e3135 Option 60 Type: "String/ASCII" Value: "Ruckus CPE"',
    ],
    [
      tool['label-ruckus-smartcellgateway'],
      'Raw values: Option 43 Type: "Hexadecimal" Value: 060c3139322e3136382e302e3135 Option 60 Type: "String/ASCII" Value: "Ruckus CPE"',
    ],
    [tool['label-ubiquiti'], 'Raw values: Option 43 Type: "Hexadecimal" Value: 0104c0a8000f'],
    [tool['label-fortinet-old'], 'Raw values: Option 43 Type: "IP-Address" Value: 192.168.0.15'],
    [tool['label-fortinet-new-capwap'], 'Raw values: Option 138 Type: "IP-Address" Value: 192.168.0.15'],
    [tool['label-netgear'], 'Raw values: Option 43 Type: "Hexadecimal" Value: 0204c0a8000f'],
    [tool['label-cambium-cnmaestro'], 'Raw values: Option 43 Type: "String/ASCII" Value: "https://192.168.0.15"'],
  ];
  for (const [label, expected] of wifiCases) {
    await chooseCustomSelect(page, 0, label);
    await expect.poll(() => visibleText(result)).toBe(expected);
  }

  await chooseCustomSelect(page, 0, tool['label-cisco-aironet']);
  const dhcpCases = [
    [tool['label-native'], 'Raw values: Option 43 Type: "Hexadecimal" Value: f104c0a8000f'],
    [tool['label-cisco-ios-device'], 'Cisco CLI commands: option 43 hex f104c0a8000f'],
    [
      tool['label-juniper-ex-device'],
      'Juniper EX CLI commands: set system services dhcp option 43 hex f104c0a8000f',
    ],
    [
      tool['label-juniper-srx-device'],
      'Juniper SRX CLI commands: set access address-assignment pool AP_DHCP_POOL family inet dhcp-attributes option 43 byte-stream "0xf1 0x04 0xc0 0xa8 0x00 0x0f"',
    ],
    [tool['label-linux-dhcpd'], 'Raw values: Option 43 Type: "Hexadecimal" Value: f104c0a8000f'],
    [tool['label-ruckus-smartcellgateway'], 'Raw values: Option 43 Type: "Hexadecimal" Value: f104c0a8000f'],
    [tool['label-lancom'], 'Raw values: Option 43 Type: "Hexadecimal" Value: f104c0a8000f'],
    [tool['label-fortinet'], 'Raw values: Option 43 Type: "Hexadecimal" Value: f104c0a8000f'],
  ];
  for (const [label, expected] of dhcpCases) {
    await chooseCustomSelect(page, 1, label);
    await expect.poll(() => visibleText(result)).toBe(expected);
  }

  const addresses = page.getByPlaceholder(tool['placeholder-enter-your-ip-addresses-one-per-line']);
  await addresses.fill('192.168.0.15\n10.0.0.1');
  await expect.poll(() => visibleText(result)).toBe('Raw values: Option 43 Type: "Hexadecimal" Value: f108c0a8000f0a000001');

  await chooseCustomSelect(page, 1, tool['label-cisco-ios-device']);
  await expect.poll(() => visibleText(result)).toBe('Cisco CLI commands: option 43 hex f108c0a8000f0a000001');

  await addresses.fill('not-an-ip');
  await expect(page.locator('.feedback')).toHaveText(
    tool['message-enter-at-least-one-valid-ipv4-address'],
  );
  await expect.poll(() => visibleText(result)).toBe('');

  await addresses.fill('');
  await expect(page.locator('.feedback')).toHaveText(
    tool['message-enter-at-least-one-valid-ipv4-address'],
  );
  await expect.poll(() => visibleText(result)).toBe('');

  await addresses.fill('192.168.0.15');
  await expect(page.locator('.feedback')).toHaveCount(0);
  await expect.poll(() => visibleText(result)).toBe('Cisco CLI commands: option 43 hex f104c0a8000f');
});

test('ipv4-subnet-calculator: shows every computed row, moves between blocks and explains invalid input', async ({
  page,
}) => {
  const tool = texts('ipv4-subnet-calculator');
  await page.goto('/ipv4-subnet-calculator');
  const input = page.getByPlaceholder(tool['placeholder-the-ipv4-address'], { exact: true });
  await input.fill('192.168.0.1/26');

  const expectedRows = [
    [tool['label-netmask'], '192.168.0.0/26'],
    [tool['label-network-address'], '192.168.0.0'],
    [tool['label-network-mask'], '255.255.255.192'],
    [tool['label-network-mask-in-binary'], '11111111.11111111.11111111.11000000'],
    [tool['label-cidr-notation'], '/26'],
    [tool['label-wildcard-mask'], '0.0.0.63'],
    [tool['label-network-size'], '64'],
    [tool['label-subnets-count'], '4'],
    [tool['label-subnets'], '192.168.0.0/26, 192.168.0.64/26, 192.168.0.128/26, 192.168.0.192/26'],
    [tool['label-first-address'], '192.168.0.1'],
    [tool['label-last-address'], '192.168.0.62'],
    [tool['label-broadcast-address'], '192.168.0.63'],
    [tool['label-arpa'], '0.0.168.192.in-addr.arpa.'],
    [tool['label-ipv4-mapped-address'], '::ffff:c0a8:0000'],
    [tool['label-ipv4-mapped-address-decimal'], '::ffff:192.168.0.0'],
    [tool['label-6to4-prefix'], '2002:c0a8:0000::/48'],
    [tool['label-ip-class'], 'C'],
    [tool['label-type'], 'Private Use'],
  ];
  const rows = page.locator('tbody tr');
  const actualRows = () =>
    rows.evaluateAll((rowElements) =>
      rowElements.map((row) =>
        Array.from(row.querySelectorAll('td')).map((cell) => (cell.textContent ?? '').trim()),
      ),
    );
  await expect.poll(actualRows).toEqual(expectedRows);

  await page.getByRole('button', { name: tool['tag-next-block'], exact: true }).click();
  await expect.poll(async () => (await actualRows())[0]).toEqual([tool['label-netmask'], '192.168.0.64/26']);
  await expect.poll(async () => (await actualRows())[1]).toEqual([tool['label-network-address'], '192.168.0.64']);
  await page.getByRole('button', { name: tool['tag-previous-block'], exact: true }).click();
  await expect.poll(actualRows).toEqual(expectedRows);

  await input.fill('999.1.1.1');
  await expect(page.locator('.feedback')).toHaveText(tool['message-we-cannot-parse-this-address-check-the-format']);
  await expect(page.locator('table')).toHaveCount(0);
});

test('ipv4-subnets-list: lists every subnet row for each smaller prefix and rejects invalid addresses', async ({
  page,
}) => {
  const tool = texts('ipv4-subnets-list');
  await page.goto('/ipv4-subnets-list');
  const input = page.getByPlaceholder(tool['placeholder-ipv4-or-cidr'], { exact: true });
  await input.fill('192.168.0.0/29');

  await expect(page.locator('.c-card-title')).toHaveText([
    '192.168.0.0/29 (32 subnets; 6 hosts)',
    '192.168.0.0/30 (64 subnets; 2 hosts)',
  ]);
  await expect(page.locator('thead th')).toHaveText(Array(2).fill([
    tool['tag-network'],
    tool['tag-first-ip'],
    tool['tag-last-ip'],
    tool['tag-broadcast'],
  ]).flat());

  const expectedRows: string[][] = [];
  for (let index = 0; index < 32; index++) {
    const base = index * 8;
    expectedRows.push([
      `192.168.0.${base}`,
      `192.168.0.${base + 1}`,
      `192.168.0.${base + 6}`,
      `192.168.0.${base + 7}`,
    ]);
  }
  for (let index = 0; index < 64; index++) {
    const base = index * 4;
    expectedRows.push([
      `192.168.0.${base}`,
      `192.168.0.${base + 1}`,
      `192.168.0.${base + 2}`,
      `192.168.0.${base + 3}`,
    ]);
  }
  const rows = page.locator('tbody tr');
  await expect(rows).toHaveCount(expectedRows.length);
  await expect
    .poll(() =>
      rows.evaluateAll((rowElements) =>
        rowElements.map((row) =>
          Array.from(row.querySelectorAll('td')).map((cell) => (cell.textContent ?? '').trim()),
        ),
      ),
    )
    .toEqual(expectedRows);

  await input.fill('not-an-address');
  await expect(page.locator('.feedback')).toHaveText(tool['message-we-cannot-parse-this-address-check-the-format']);
  await expect(page.locator('.c-card')).toHaveCount(0);
});

test('ip-address-inspector: shows exact CIDR, IPv4 and IPv6 rows and rejects invalid input', async ({ page }) => {
  const enInspector = parse(readFileSync('src/tools/ip-address-inspector/locales/en.yml', 'utf8')).tools[
    'ip-address-inspector'
  ];
  const rowLabel = (key: string) => enInspector.rows[key];
  const localized = (group: string, key: string) => enInspector[group][key];

  await page.goto('/ip-address-inspector');
  const field = page.getByLabel(enInspector['input-label'], { exact: true });
  const value = (key: string) => page.getByLabel(rowLabel(key), { exact: true });

  for (const [key, expected] of [
    ['cidr', '192.168.1.0/24'],
    ['aligned', localized('yesno', 'yes')],
    ['network', '192.168.1.0'],
    ['mask', '255.255.255.0'],
    ['wildcard', '0.0.0.255'],
    ['broadcast', '192.168.1.255'],
    ['first', '192.168.1.1'],
    ['last', '192.168.1.254'],
    ['addresses', '256'],
    ['usable', '254'],
    ['block', 'Private-Use (RFC 1918)'],
    ['scope', localized('scope', 'private')],
    ['ptrZone', '1.168.192.in-addr.arpa'],
  ] as const) {
    await expect(value(key)).toHaveValue(expected);
  }
  await expect(page.locator('.c-input-text')).toHaveCount(14);

  await field.fill('192.168.1.1');
  for (const [key, expected] of [
    ['canonical', '192.168.1.1'],
    ['class', 'C'],
    ['block', 'Private-Use (RFC 1918)'],
    ['scope', localized('scope', 'private')],
    ['global', localized('yesno', 'no')],
    ['integer', '3232235777'],
    ['hex', '0xc0a80101'],
    ['octal', '030052000401'],
    ['binary', '11000000.10101000.00000001.00000001'],
    ['ptr', '1.1.168.192.in-addr.arpa'],
    ['mapped', '::ffff:192.168.1.1'],
    ['compat', '::192.168.1.1'],
    ['nat64', '64:ff9b::192.168.1.1'],
    ['sixToFour', '2002:c0a8:101::/48'],
  ] as const) {
    await expect(value(key)).toHaveValue(expected);
  }
  await expect(page.locator('.c-input-text')).toHaveCount(15);

  await field.fill('2001:db8::1');
  for (const [key, expected] of [
    ['canonical', '2001:db8::1'],
    ['expanded', '2001:0db8:0000:0000:0000:0000:0000:0001'],
    ['block', 'Documentation (RFC 3849)'],
    ['scope', localized('scope', 'documentation')],
    ['global', localized('yesno', 'no')],
    ['integer', '42540766411282592856903984951653826561'],
    ['ptr', '1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa'],
    ['solicitedNode', 'ff02::1:ff00:1'],
  ] as const) {
    await expect(value(key)).toHaveValue(expected);
  }
  await expect(page.locator('.c-input-text')).toHaveCount(9);

  await field.fill('999.999.999.999');
  await expect(page.locator('.feedback')).toHaveText(enInspector.invalid);
  await expect(page.locator('.c-input-text')).toHaveCount(1);
  await expect(value('cidr')).toHaveCount(0);
});

test('mac-address-lookup: resolves vendor details in any separator case, unknown and invalid input', async ({ page }) => {
  const tool = texts('mac-address-lookup');
  await page.goto('/mac-address-lookup');
  const input = page.getByLabel(tool['label-mac-address'], { exact: true });
  const card = page.locator('.c-card').first();

  await expect.poll(() => visibleText(card)).toBe(
    'Cisco Systems, Inc 80 West Tasman Drive San Jose CA 94568 United States',
  );

  await input.fill('00-00-0c-aa-bb-cc');
  await expect.poll(() => visibleText(card)).toBe(
    'Cisco Systems, Inc 170 WEST TASMAN DRIVE SAN JOSE CA 95134-1706 United States',
  );

  await input.fill('FF:FF:FF:FF:FF:FF');
  await expect.poll(() => visibleText(card)).toBe(tool['tag-unknown-vendor-for-this-address']);
  await expect(page.getByRole('button', { name: tool['tag-copy-vendor-info'], exact: true })).toBeDisabled();

  await input.fill('zz');
  await expect(page.locator('.feedback')).toHaveText('Invalid MAC address');
  await expect.poll(() => visibleText(card)).toBe(tool['tag-unknown-vendor-for-this-address']);
});

test('ipv6-subnet-calculator: shows every computed row and rejects invalid addresses', async ({ page }) => {
  const tool = texts('ipv6-subnet-calculator');
  await page.goto('/ipv6-subnet-calculator');
  const input = page.getByLabel(tool['label-an-ipv6-address-with-or-without-mask'], { exact: true });
  const rows = page.locator('tbody tr');
  const actualRows = () =>
    rows.evaluateAll((rowElements) =>
      rowElements.map((row) =>
        Array.from(row.querySelectorAll('td')).map((cell) => (cell.textContent ?? '').trim()),
      ),
    );

  const expectedRows = [
    [tool['label-full-address'], '2001:0db8:0000:85a3:0000:0000:ac1f:8001'],
    [tool['label-short-address'], '2001:db8:0:85a3::ac1f:8001'],
    [
      tool['label-address-as-binary'],
      '00100000:00000001:00001101:10111000:00000000:00000000:10000101:10100011:00000000:00000000:00000000:00000000:10101100:00011111:10000000:00000001',
    ],
    [tool['label-address-as-integer'], '42540766411283223938465490632011907073'],
    [tool['label-address-as-decimal'], '08193:03512:00000:34211:00000:00000:44063:32769'],
    [tool['label-address-as-hex'], '20010db8000085a300000000ac1f8001'],
    [tool['label-network-mask-size'], '32'],
    [tool['label-network-mask'], 'ffff:ffff:0000:0000:0000:0000:0000:0000'],
    [tool['label-network-mask-as-integer'], '340282366841710300949110269838224261120'],
    [
      tool['label-network-mask-as-binary'],
      '11111111:11111111:11111111:11111111:00000000:00000000:00000000:00000000:00000000:00000000:00000000:00000000:00000000:00000000:00000000:00000000',
    ],
    [tool['label-total-ip-addresses'], '79228162514264337593543950336'],
    [tool['label-total-networks'], '4294967296'],
    [tool['label-first-address'], '2001:db8::'],
    [tool['label-last-address'], '2001:db8:ffff:ffff:ffff:ffff:ffff:ffff'],
    [tool['label-scope'], 'Global'],
    [tool['label-6to4-properties'], '{"prefix":"2001","gateway":"13.184.0.0"}'],
    [
      tool['label-teredo-properties'],
      '{"prefix":"2001:0db8","server4":"0.0.133.163","client4":"83.224.127.254","flags":"0000000000000000","coneNat":false,"microsoft":{"reserved":false,"universalLocal":false,"groupIndividual":false,"nonce":"0"},"udpPort":"65535"}',
    ],
    [tool['label-arpa'], '8.b.d.0.1.0.0.2.ip6.arpa.'],
    [tool['label-microsoft-unc-transcription'], '2001-db8-0-85a3--ac1f-8001.ipv6-literal.net'],
    [tool['label-type'], 'Documentation'],
  ];
  await expect.poll(actualRows).toEqual(expectedRows);

  await input.fill('2001:db8::1');
  await expect(rows).toHaveCount(20);
  await expect(rows.nth(0).locator('td').nth(1)).toHaveText('2001:0db8:0000:0000:0000:0000:0000:0001');
  await expect(rows.nth(10).locator('td').nth(1)).toHaveText('1');
  await expect(rows.nth(11).locator('td').nth(1)).toHaveText('');
  await expect(rows.nth(17).locator('td').nth(1)).toHaveText(
    '1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa.',
  );

  await input.fill('not-an-ipv6');
  await expect(page.locator('.feedback')).toHaveText(
    tool['message-we-cannot-parse-this-address-check-the-format'],
  );
  await expect(page.locator('table')).toHaveCount(0);
});

test('zxcvbn-password-strength: shows exact strength, crack times, warning and suggestions', async ({ page }) => {
  const tool = texts('zxcvbn-password-strength');
  await page.goto('/zxcvbn-password-strength');
  const input = page.getByPlaceholder(tool['placeholder-enter-your-password'], { exact: true });
  const row = (label: string) => page.getByText(label, { exact: true }).locator('..');

  await expect(page.locator('.n-progress')).toHaveCount(0);
  await expect(page.locator('.n-tag')).toHaveCount(0);

  await input.fill('password');
  const progress = page.getByRole('progressbar');
  await expect(progress).toHaveAttribute('aria-valuenow', '0');
  await expect(progress).toContainText('0%');
  await expect(page.locator('.n-tag')).toHaveText('Very Weak');
  for (const [label, value] of [
    [tool['tag-estimated-fast-offline-crack-time-1e10-s'], 'less than a second'],
    [tool['tag-estimated-slow-offline-crack-time-1e4-s'], 'less than a second'],
    [tool['tag-estimated-online-throttling-crack-time-10-s'], '2 minutes'],
    [tool['tag-estimated-online-no-throttling-crack-time-10-s'], 'less than a second'],
  ] as const) {
    await expect(row(label)).toHaveText(`${label} ${value}`);
  }
  await expect(page.locator('.n-alert-body__title')).toHaveText(['Warning', 'Suggestions']);
  await expect(page.locator('.n-alert-body__content')).toHaveText([
    'This is a heavily used password.',
    'Add more words that are less common.',
  ]);

  await input.fill('fwqxhvlcs');
  await expect(progress).toHaveAttribute('aria-valuenow', '75');
  await expect(progress).toContainText('75%');
  await expect(page.locator('.n-tag')).toHaveText('Strong');
  for (const [label, value] of [
    [tool['tag-estimated-fast-offline-crack-time-1e10-s'], 'less than a second'],
    [tool['tag-estimated-slow-offline-crack-time-1e4-s'], '1 day'],
    [tool['tag-estimated-online-throttling-crack-time-10-s'], 'centuries'],
    [tool['tag-estimated-online-no-throttling-crack-time-10-s'], '3 years'],
  ] as const) {
    await expect(row(label)).toHaveText(`${label} ${value}`);
  }
  await expect(page.locator('.n-alert')).toHaveCount(0);

  await input.fill('');
  await expect(page.locator('.n-progress')).toHaveCount(0);
  await expect(page.locator('.n-tag')).toHaveCount(0);
});
