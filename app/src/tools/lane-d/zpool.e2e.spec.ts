import { type Locator, type Page, expect, test } from '@playwright/test';

// Expected values below are derived from the documented ZFS vdev/metaslab
// maths, independently of the bundled calculator script. A 4 TB disk holds
// 232 * 2^34 bytes of usable metaslab space (3.625 TiB) after labels and boot
// blocks; RAIDZ ratios use the sector/recordsize padding formula.
function cell(page: Page, table: string, className: string): Locator {
  return page.locator(`table#${table} td[class~="${className}"]`);
}

async function fillAndBlur(locator: Locator, value: string) {
  await locator.fill(value);
  await locator.press('Tab');
}

function round(value: number, decimals: number) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function raidzDeflatePercent(width: number, parity: number, recordsizeKiB: number, ashift: number) {
  const sectorsPerRecord = (recordsizeKiB * 1024) / 2 ** ashift;
  const stripes = Math.ceil(sectorsPerRecord / (width - parity));
  const rawSectors = sectorsPerRecord + stripes * parity;
  const minSectors = parity + 1;
  const totalSectors = Math.ceil(rawSectors / minSectors) * minSectors;
  const ratio = Math.floor((sectorsPerRecord / totalSectors) * 512) / 512;
  return round(ratio * 100, 3);
}

function poolAfrPercent(vdevWidth: number, redundancy: number, vdevCount: number, diskAfrPercent: number) {
  const p = diskAfrPercent / 100;
  const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));
  const choose = (n: number, k: number) => factorial(n) / (factorial(k) * factorial(n - k));
  let alive = 0;
  for (let failures = redundancy; failures >= 0; failures--) {
    alive += choose(vdevWidth, failures) * p ** failures * (1 - p) ** (vdevWidth - failures);
  }
  return round((1 - alive ** vdevCount) * 100, 3);
}

test.describe('Tool - ZPOOL RAID calculator', () => {
  test('calculates capacities, table data formats, deflate ratios, AFR and swap/recordsize options', async ({ page }) => {
    await page.goto('/zpool-calculator');

    await expect(cell(page, 'stripes', '4t0wm')).toHaveText('96 TB');
    await expect(cell(page, 'stripes', 'vdev0wm')).toHaveText('24 disks');
    await expect(page.locator('input#disks')).toHaveValue('24');
    await expect(page.locator('input#min_spares')).toHaveValue('0');
    await expect(page.locator('input#use_new_slop')).toBeChecked();
    await expect(page.locator('select#recordsize')).toHaveValue('128');
    await expect(page.locator('select#ashift')).toHaveValue('12');
    await expect(page.locator('select#swap_size')).toHaveValue('0');
    await expect(page.locator('input#usable_cap_tib')).toBeChecked();
    await expect(page.locator('select#decimal_places')).toHaveValue('3');
    await expect(page.locator('input#fast_draid')).toBeChecked();
    await expect(page.locator('input#disk_afr')).toBeDisabled();
    await expect(page.locator('input#reservation')).toBeDisabled();

    await page.locator('details#common > summary').click();
    await expect(page.locator('table#common')).toBeVisible();
    await page.locator('details#stripes > summary').click();
    await expect(page.locator('table#stripes')).toBeVisible();
    await expect(cell(page, 'common', '4t2wm')).toHaveText('43.375 TiB');

    await fillAndBlur(page.locator('input#disks'), '6');
    await expect(cell(page, 'stripes', '4t0wm')).toHaveText('24 TB');
    await expect(cell(page, 'stripes', 'vdev0wm')).toHaveText('6 disks');
    await expect(cell(page, 'common', '4t2wm')).toHaveText('10.75 TiB');
    await expect(cell(page, 'common', 'vdev2wm')).toHaveText('3 vdev + 0 spare');
    await expect(cell(page, 'common', 'vdev3wz1')).toHaveText('2 vdev + 0 spare');
    await expect(cell(page, 'common', 'vdev5wz2')).toHaveText('1 vdev + 1 spare');
    await expect(cell(page, 'common', 'vdev6wz2')).toHaveText('1 vdev + 0 spare');

    await page.locator('input#usable_cap_tb').check();
    await expect(cell(page, 'common', '4t2wm')).toHaveText('11.82 TB');

    await page.locator('input#efficiency').check();
    await expect(cell(page, 'common', '4t2wm')).toHaveText('49.249%');

    await page.locator('input#overhead').check();
    await expect(cell(page, 'common', '4t2wm')).toHaveText('1.502%');

    await page.locator('input#cap_w_reserve').check();
    await expect(page.locator('input#reservation')).toBeEnabled();
    await expect(cell(page, 'common', '4t2wm')).toHaveText('8.6 TiB');
    await fillAndBlur(page.locator('input#reservation'), '50');
    await expect(cell(page, 'common', '4t2wm')).toHaveText('5.375 TiB');
    await fillAndBlur(page.locator('input#reservation'), 'abc');
    await expect(page.locator('input#reservation')).toHaveValue('20');
    await expect(cell(page, 'common', '4t2wm')).toHaveText('8.6 TiB');
    await expect(page.locator('input#disk_afr')).toBeDisabled();

    await page.locator('input#usable_cap_tib').check();
    await expect(page.locator('input#reservation')).toBeDisabled();
    await page.locator('select#decimal_places').selectOption('0');
    await expect(cell(page, 'common', '4t2wm')).toHaveText('11 TiB');
    await page.locator('select#decimal_places').selectOption('6');
    await expect(cell(page, 'common', '4t2wm')).toHaveText('10.75 TiB');
    await page.locator('select#decimal_places').selectOption('bytes');
    await expect(cell(page, 'common', '4t2wm')).toHaveText('11819749998592');
    await page.locator('select#decimal_places').selectOption('3');

    await page.locator('input#show_deflate').check();
    await expect(cell(page, 'stripes', 'vdev0wmdeflate')).toHaveText(' - ');
    await expect(cell(page, 'common', 'vdev2wmdeflate')).toHaveText('100%');
    await expect(cell(page, 'common', 'vdev5wz2deflate')).toHaveText('59.18%');
    await expect(cell(page, 'common', 'vdev6wz2deflate')).toHaveText('66.602%');

    for (const recordsize of [4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384]) {
      await page.locator('select#recordsize').selectOption(String(recordsize));
      await expect(cell(page, 'common', 'vdev5wz2deflate')).toHaveText(
        `${raidzDeflatePercent(5, 2, recordsize, 12)}%`,
      );
    }
    await page.locator('select#recordsize').selectOption('128');
    for (const ashift of [9, 12, 13, 14]) {
      await page.locator('select#ashift').selectOption(String(ashift));
      await expect(cell(page, 'common', 'vdev5wz2deflate')).toHaveText(
        `${raidzDeflatePercent(5, 2, 128, ashift)}%`,
      );
    }
    await page.locator('select#ashift').selectOption('12');

    await page.locator('input#show_afr').check();
    await expect(page.locator('input#disk_afr')).toBeEnabled();
    await expect(cell(page, 'stripes', 'vdev0wmafr')).toHaveText(' - ');
    await expect(cell(page, 'common', 'vdev2wmafr')).toHaveText(
      `${poolAfrPercent(2, 1, 3, 5)}%`,
    );
    await expect(cell(page, 'common', 'vdev6wz2afr')).toHaveText(
      `${poolAfrPercent(6, 2, 1, 5)}%`,
    );
    await fillAndBlur(page.locator('input#disk_afr'), '10');
    await expect(cell(page, 'common', 'vdev2wmafr')).toHaveText(
      `${poolAfrPercent(2, 1, 3, 10)}%`,
    );
    await page.locator('input#show_afr').uncheck();
    await expect(cell(page, 'common', 'vdev2wmafr')).toHaveCount(0);
    await expect(page.locator('input#disk_afr')).toBeDisabled();

    await page.locator('input#show_deflate').uncheck();
    await expect(cell(page, 'common', 'vdev2wmdeflate')).toHaveCount(0);

    for (const swap of ['0', '2', '4', '8']) {
      await page.locator('select#swap_size').selectOption(swap);
      await expect(cell(page, 'common', '12t2wm')).toHaveText(swap === '8' ? '32.547 TiB' : '32.594 TiB');
    }
    await page.locator('select#swap_size').selectOption('0');

    await fillAndBlur(page.locator('input#disks'), '12');
    await fillAndBlur(page.locator('input#min_spares'), '0');
    await expect(cell(page, 'common', 'vdev6wz2')).toHaveText('2 vdev + 0 spare');
    await expect(cell(page, 'common', '8t6wz2')).toHaveText('57.881 TiB');
    await fillAndBlur(page.locator('input#min_spares'), '4');
    await expect(cell(page, 'common', 'vdev6wz2')).toHaveText('1 vdev + 6 spare');
    await expect(cell(page, 'common', '8t6wz2')).toHaveText('28.94 TiB');
    await fillAndBlur(page.locator('input#min_spares'), 'invalid');
    await expect(page.locator('input#min_spares')).toHaveValue('0');
    await expect(cell(page, 'common', 'vdev6wz2')).toHaveText('2 vdev + 0 spare');
  });

  test('covers custom disks, vdev layouts, validation errors, reset and table filters', async ({ page }) => {
    await page.goto('/zpool-calculator');
    await page.locator('details#common > summary').click();
    await fillAndBlur(page.locator('input#disks'), '6');
    await expect(cell(page, 'common', '4t2wm')).toHaveText('10.75 TiB');

    await page.locator('input#use_new_slop').uncheck();
    await expect(cell(page, 'common', '4t2wm')).toHaveText('10.535 TiB');
    await page.locator('input#use_new_slop').check();
    await expect(cell(page, 'common', '4t2wm')).toHaveText('10.75 TiB');

    await page.locator('select#add_vdev_type').selectOption('z1');
    await expect(page.locator('input#use_new_slop')).toBeChecked();
    await page.locator('input#use_new_slop').uncheck();
    await expect(cell(page, 'common', '4t2wm')).toHaveText('10.535 TiB');
    await page.locator('input#use_new_slop').check();
    await expect(cell(page, 'common', '4t2wm')).toHaveText('10.75 TiB');
    await page.locator('select#add_vdev_type').selectOption('mirror');

    const addDisk = page.locator('button#add_disk');
    const addDiskInput = page.locator('input#add_disk');
    const status = page.locator('td#status');

    await addDisk.click();
    await expect(status).toHaveText('Invalid disk size');
    await expect(addDiskInput).toHaveValue('');
    await addDiskInput.fill('0');
    await addDisk.click();
    await expect(status).toHaveText('Invalid disk size');
    await addDiskInput.fill('-2');
    await addDisk.click();
    await expect(status).toHaveText('Invalid disk size');

    await addDiskInput.fill('5');
    await addDisk.click();
    await expect(status).toHaveText('5TB disk added');
    await expect(addDiskInput).toHaveValue('');
    await expect(page.locator('table#common th#lowest_custom_size')).toHaveText('5TB');
    await expect(cell(page, 'common', '5t2wm')).toHaveText(/\d/);
    await addDiskInput.fill('5');
    await addDisk.click();
    await expect(status).toHaveText('5TB disk already added');

    await page.locator('button#tb_gb').click();
    await expect(page.locator('label#add_disk')).toHaveText('Add Disk (GB):');
    await addDiskInput.fill('500');
    await addDisk.click();
    await expect(status).toHaveText('500GB disk added');
    await expect(page.locator('table#common th', { hasText: /^500GB$/ })).toHaveCount(1);
    await addDiskInput.fill('500');
    await addDisk.click();
    await expect(status).toHaveText('500GB disk already added');

    await page.locator('select#swap_size').selectOption('8');
    await addDiskInput.fill('2');
    await addDisk.click();
    await expect(status).toHaveText(/^2(?:\.0+)?GB disk added \(check swap size\)$/);
    await page.locator('select#swap_size').selectOption('0');

    const addLayout = page.locator('button#add_vdev');
    const layoutInput = page.locator('input#add_vdev');

    await page.locator('select#add_vdev_type').selectOption('mirror');
    await layoutInput.fill('5');
    await addLayout.click();
    await expect(status).toHaveText('5-way mirror added');
    await page.locator('details#stripes > summary').click();
    await expect(page.locator('table#stripes th', { hasText: /^5-Way Mirror$/ })).toHaveCount(1);
    await layoutInput.fill('5');
    await addLayout.click();
    await expect(status).toHaveText('5-way mirror already added');
    await layoutInput.fill('2');
    await addLayout.click();
    await expect(status).toHaveText('2-way mirror already added');

    await page.locator('select#add_vdev_type').selectOption('z1');
    await layoutInput.fill('1');
    await addLayout.click();
    await expect(status).toHaveText('1-wide Z1 invalid');
    await layoutInput.fill('11');
    await addLayout.click();
    await expect(status).toHaveText('11-wide Z1 added');
    await page.locator('details#raidz1 > summary').click();
    await expect(page.locator('table#raidz1 th', { hasText: /^11-Wide Z1$/ })).toHaveCount(1);
    await layoutInput.fill('11');
    await addLayout.click();
    await expect(status).toHaveText('11-wide Z1 already added');

    await page.locator('select#add_vdev_type').selectOption('z2');
    await layoutInput.fill('2');
    await addLayout.click();
    await expect(status).toHaveText('2-wide Z2 invalid');
    await layoutInput.fill('13');
    await addLayout.click();
    await expect(status).toHaveText('13-wide Z2 added');
    await page.locator('details#raidz2 > summary').click();
    await expect(page.locator('table#raidz2 th', { hasText: /^13-Wide Z2$/ })).toHaveCount(1);
    await layoutInput.fill('13');
    await addLayout.click();
    await expect(status).toHaveText('13-wide Z2 already added');

    await page.locator('select#add_vdev_type').selectOption('z3');
    await layoutInput.fill('3');
    await addLayout.click();
    await expect(status).toHaveText('3-wide Z3 invalid');
    await layoutInput.fill('15');
    await addLayout.click();
    await expect(status).toHaveText('15-wide Z3 added');
    await page.locator('details#raidz3 > summary').click();
    await expect(page.locator('table#raidz3 th', { hasText: /^15-Wide Z3$/ })).toHaveCount(1);
    await layoutInput.fill('15');
    await addLayout.click();
    await expect(status).toHaveText('15-wide Z3 already added');

    await page.locator('select#add_vdev_type').selectOption('draid');
    await expect(layoutInput).toHaveCount(0);
    const parity = page.locator('input#draid_parity');
    const data = page.locator('input#draid_data');
    const children = page.locator('input#draid_children');
    const spares = page.locator('input#draid_spares');
    await addLayout.click();
    await expect(status).toHaveText('Invalid vdev layout');
    await parity.fill('0');
    await data.fill('8');
    await children.fill('24');
    await spares.fill('0');
    await addLayout.click();
    await expect(status).toHaveText('Invalid vdev layout');
    await parity.fill('4');
    await addLayout.click();
    await expect(status).toHaveText('dRAID parity must be between 1 and 3');
    await parity.fill('2');
    await spares.fill('16');
    await addLayout.click();
    await expect(status).toHaveText('dRAID parity + data + spares must not exceed children');
    await parity.fill('1');
    await data.fill('9');
    await children.fill('12');
    await spares.fill('1');
    await addLayout.click();
    await expect(status).toHaveText('draid1:9d:12c:1s added');
    await page.locator('details#draid > summary').click();
    await expect(page.locator('table#draid th', { hasText: /^draid1:9d:12c:1s$/ })).toHaveCount(1);
    await addLayout.click();
    await expect(status).toHaveText('draid1:9d:12c:1s already added');
    await expect(parity).toHaveValue('');
    await expect(data).toHaveValue('');
    await expect(children).toHaveValue('');
    await expect(spares).toHaveValue('');

    const details = ['common', 'stripes', 'raidz1', 'raidz2', 'raidz3', 'draid'] as const;
    for (const show of ['stripes', 'raidz1', 'raidz2', 'raidz3', 'draid', 'all'] as const) {
      await page.locator('select#show').selectOption(show);
      for (const name of details) {
        if (show === 'all' || show === name) {
          await expect(page.locator(`details#${name}`)).toBeVisible();
        } else {
          await expect(page.locator(`details#${name}`)).toBeHidden();
        }
      }
    }

    await page.locator('button#reset_button').click();
    await expect(status).toHaveText('Custom disks and layouts cleared.');
    await expect(page.locator('table#common th#lowest_custom_size')).toHaveCount(0);
    await expect(page.locator('table#common th', { hasText: /^500GB$/ })).toHaveCount(0);
    await expect(page.locator('table#stripes th', { hasText: /^5-Way Mirror$/ })).toHaveCount(0);
    await expect(page.locator('table#raidz1 th', { hasText: /^11-Wide Z1$/ })).toHaveCount(0);
    await expect(page.locator('table#raidz2 th', { hasText: /^13-Wide Z2$/ })).toHaveCount(0);
    await expect(page.locator('table#raidz3 th', { hasText: /^15-Wide Z3$/ })).toHaveCount(0);
    await expect(page.locator('table#draid th', { hasText: /^draid1:9d:12c:1s$/ })).toHaveCount(0);
    await expect(page.locator('table#common th', { hasText: /^2-Way Mirror$/ })).toHaveCount(1);
  });

  test('supports URL parameters, dRAID fast mode, shelf counts, debug inspection and freezing cells', async ({ page }) => {
    await page.goto('/zpool-calculator?disks=6&swap=8');
    await expect(page.locator('input#disks')).toHaveValue('6');
    await expect(page.locator('select#swap_size')).toHaveValue('8');
    await page.locator('details#common > summary').click();
    await expect(cell(page, 'common', '12t2wm')).toHaveText('32.547 TiB');
    await page.locator('select#swap_size').selectOption('0');
    await expect(cell(page, 'common', '12t2wm')).toHaveText('32.594 TiB');

    await page.goto('/zpool-calculator?disks=abc&swap=99');
    await expect(page.locator('input#disks')).toHaveValue('24');
    await expect(page.locator('select#swap_size')).toHaveValue('8');

    await page.goto('/zpool-calculator');
    await page.locator('details#common > summary').click();
    await page.locator('details#draid > summary').click();
    await page.locator('select#decimal_places').selectOption('6');
    const draidCell = cell(page, 'draid', '4tdraid2-8d-24c-0s');
    await expect(draidCell).toHaveText('69.610132 TiB');
    await expect(cell(page, 'draid', 'vdevdraid2-8d-24c-0s')).toHaveText('1 vdev + 0 spare');
    await page.locator('input#fast_draid').uncheck();
    await expect(draidCell).toHaveText('69.610066 TiB');
    await page.locator('input#fast_draid').check();
    await expect(draidCell).toHaveText('69.610132 TiB');

    await page.locator('select#decimal_places').selectOption('3');
    await page.locator('input#show_afr').check();
    await expect(cell(page, 'draid', 'vdevdraid2-8d-24c-0safr')).toHaveText(
      `${poolAfrPercent(24, 2, 1, 5)}%`,
    );
    await page.locator('input#show_afr').uncheck();

    await page.locator('label#disks.tooltip').hover();
    const shelfRows = page.locator('td#status table.shelf_count tr');
    await expect(shelfRows.nth(1).locator('td')).toHaveText(['24-Bay Shelf', '1 (12 free)', '0 (0 free)', '0 (24 free)']);
    await expect(shelfRows.nth(2).locator('td')).toHaveText(['60-Bay Shelf', '1 (48 free)', '0 (36 free)', '0 (36 free)']);
    await expect(shelfRows.nth(3).locator('td')).toHaveText(['102-Bay Shelf', '1 (90 free)', '0 (78 free)', '0 (78 free)']);
    await fillAndBlur(page.locator('input#disks'), '48');
    await expect(shelfRows.nth(1).locator('td')).toHaveText(['24-Bay Shelf', '2 (12 free)', '1 (0 free)', '0 (0 free)']);
    await expect(shelfRows.nth(2).locator('td')).toHaveText(['60-Bay Shelf', '1 (24 free)', '1 (36 free)', '0 (12 free)']);
    await expect(shelfRows.nth(3).locator('td')).toHaveText(['102-Bay Shelf', '1 (66 free)', '1 (78 free)', '0 (54 free)']);
    await fillAndBlur(page.locator('input#disks'), '24');

    await page.locator('label#min_spares.tooltip').hover();
    await expect(page.locator('td#status')).toHaveText(
      'Minimum Spares: Set aside at least this many disks as hot spares for the pool.',
    );

    const mirrorCell = cell(page, 'common', '4t2wm');
    const raidzCell = cell(page, 'common', '4t3wz1');
    const debug = page.locator('table#debug_vals');
    await mirrorCell.hover();
    await expect(debug).toContainText('2-way Mirror (4 TB disks)');
    await expect(debug).toContainText('12 vdevs (24 disks, 0 spares)');
    await expect(debug).toContainText('pool_usable_bytes');

    await mirrorCell.click();
    await expect(mirrorCell).toHaveCSS('background-color', 'rgb(232, 58, 58)');
    const frozenDebug = await debug.innerText();
    await raidzCell.hover();
    expect(await debug.innerText()).toBe(frozenDebug);

    await raidzCell.click();
    await expect(mirrorCell).not.toHaveCSS('background-color', 'rgb(232, 58, 58)');
    await mirrorCell.hover();
    await expect(debug).toContainText('2-way Mirror (4 TB disks)');
    await raidzCell.hover();
    await expect(debug).toContainText('3-wide RAIDZ1 (4 TB disks)');
    await expect(debug).toContainText('8 vdevs (24 disks, 0 spares)');
  });
});