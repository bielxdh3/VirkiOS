import { type Page, expect, test } from '@playwright/test';

function cell(page: Page, table: string, selector: string) {
  return page.locator(`table#${table} ${selector}`);
}

async function textCell(page: Page, table: string, selector: string, expected: string) {
  await expect(cell(page, table, selector)).toHaveText(expected);
}

test.describe('Network - zpool-calculator', () => {
  test('renders every table, disk size, vdev count, hover debug data and shelf count', async ({ page }) => {
    await page.goto('/zpool-calculator');
    await expect(page.locator('table#common tr')).toHaveCount(16);
    await expect(page.locator('table#stripes tr')).toHaveCount(16);
    await expect(page.locator('table#raidz1 tr')).toHaveCount(16);
    await expect(page.locator('table#raidz2 tr')).toHaveCount(16);
    await expect(page.locator('table#raidz3 tr')).toHaveCount(16);
    await expect(page.locator('table#draid tr')).toHaveCount(16);

    const shelf = page.locator('table.shelf_count tr');
    await expect(shelf).toHaveCount(4);
    await expect(shelf.nth(0)).toContainText('Shelf Count');
    await expect(shelf.nth(0)).toContainText('12-Bay Head');
    await expect(shelf.nth(0)).toContainText('24-Bay Head');
    await expect(shelf.nth(0)).toContainText('48-Bay Head');
    await expect(shelf.nth(1).locator('td')).toHaveText([
      '24-Bay Shelf',
      '1 (12 free)',
      '0 (0 free)',
      '0 (24 free)',
    ]);
    await expect(shelf.nth(2).locator('td')).toHaveText([
      '60-Bay Shelf',
      '1 (48 free)',
      '0 (36 free)',
      '0 (36 free)',
    ]);
    await expect(shelf.nth(3).locator('td')).toHaveText([
      '102-Bay Shelf',
      '1 (90 free)',
      '0 (78 free)',
      '0 (78 free)',
    ]);

    await page.locator('details#common summary').click();
    await expect(cell(page, 'common', 'tr').first().locator('th')).toHaveText([
      '2-Way Mirror',
      '3-Wide Z1',
      '4-Wide Z1',
      '5-Wide Z1',
      '5-Wide Z2',
      '6-Wide Z2',
      '10-Wide Z2',
      '11-Wide Z2',
    ]);
    await textCell(page, 'common', 'td.vdev2wm', '24 disks');
    await textCell(page, 'common', 'td.vdev3wz1', '8 vdev + 0 spare');
    await textCell(page, 'common', 'td.vdev4wz1', '6 vdev + 0 spare');
    await textCell(page, 'common', 'td.vdev5wz1', '4 vdev + 4 spare');
    await textCell(page, 'common', 'td.vdev5wz2', '4 vdev + 4 spare');
    await textCell(page, 'common', 'td.vdev6wz2', '4 vdev + 0 spare');
    await textCell(page, 'common', 'td.vdev10wz2', '2 vdev + 4 spare');
    await textCell(page, 'common', 'td.vdev11wz2', '2 vdev + 2 spare');
    await expect(page.locator('table#common tr > th:first-child')).toHaveText([
      '4TB',
      '8TB',
      '12TB',
      '18TB',
      '22TB',
      '24TB',
      '26TB',
      '1920GB',
      '3840GB',
      '7680GB',
      '15360GB',
      '30720GB',
      '61440GB',
      '122880GB',
    ]);
    for (const [cls, expected] of [
      ['24t2wm', '261.625 TiB'],
      ['24t3wz1', '348.701 TiB'],
      ['24t4wz1', '380.435 TiB'],
      ['24t5wz1', '348.563 TiB'],
      ['24t5wz2', '258.194 TiB'],
      ['24t6wz2', '348.742 TiB'],
      ['24t10wz2', '332.389 TiB'],
      ['24t11wz2', '365.643 TiB'],
      ['4t2wm', '43.375 TiB'],
      ['4t3wz1', '57.985 TiB'],
      ['4t4wz1', '63.29 TiB'],
      ['4t5wz1', '57.99 TiB'],
      ['4t5wz2', '42.928 TiB'],
      ['4t6wz2', '57.985 TiB'],
      ['4t10wz2', '55.29 TiB'],
      ['4t11wz2', '60.836 TiB'],
    ] as const) {
      await textCell(page, 'common', `td[class~="${cls}"]`, expected);
    }

    await page.locator('details#stripes summary').click();
    await expect(cell(page, 'stripes', 'tr').first().locator('th')).toHaveText([
      'Raw',
      'Stripe',
      '2-Way Mirror',
      '3-Way Mirror',
    ]);
    await textCell(page, 'stripes', 'td.vdev0wm', '24 disks');
    await textCell(page, 'stripes', 'td.vdev1wm', '24 vdev + 0 spare');
    await textCell(page, 'stripes', 'td.vdev2wm', '12 vdev + 0 spare');
    await textCell(page, 'stripes', 'td.vdev3wm', '8 vdev + 0 spare');
    for (const [cls, expected] of [
      ['24t0wm', '0 GiB'],
      ['24t1wm', '523.375 TiB'],
      ['24t2wm', '261.625 TiB'],
      ['24t3wm', '174.375 TiB'],
    ] as const) {
      await textCell(page, 'stripes', `td[class~="${cls}"]`, expected);
    }

    await page.locator('details#raidz2 summary').click();
    await expect(cell(page, 'raidz2', 'tr').first().locator('th')).toHaveText([
      '5-Wide Z2',
      '6-Wide Z2',
      '7-Wide Z2',
      '8-Wide Z2',
      '9-Wide Z2',
      '10-Wide Z2',
      '11-Wide Z2',
      '12-Wide Z2',
    ]);
    for (const [cls, expected] of [
      ['24t5wz2', '258.194 TiB'],
      ['24t6wz2', '348.742 TiB'],
      ['24t7wz2', '305.139 TiB'],
      ['24t8wz2', '372.284 TiB'],
      ['24t9wz2', '299.135 TiB'],
      ['24t10wz2', '332.389 TiB'],
      ['24t11wz2', '365.643 TiB'],
      ['24t12wz2', '398.897 TiB'],
    ] as const) {
      await textCell(page, 'raidz2', `td[class~="${cls}"]`, expected);
    }

    await page.locator('details#draid summary').click();
    await expect(cell(page, 'draid', 'tr').first().locator('th')).toHaveText([
      'draid1:4d:24c:0s',
      'draid1:8d:24c:0s',
      'draid2:8d:24c:0s',
      'draid2:16d:24c:0s',
      'draid3:8d:24c:0s',
      'draid3:16d:24c:0s',
    ]);
    for (const [cls, expected] of [
      ['24tdraid1-4d-24c-0s', '418.348 TiB'],
      ['24tdraid1-8d-24c-0s', '465.413 TiB'],
      ['24tdraid2-8d-24c-0s', '418.348 TiB'],
      ['24tdraid2-16d-24c-0s', '465.412 TiB'],
      ['24tdraid3-8d-24c-0s', '380.491 TiB'],
      ['24tdraid3-16d-24c-0s', '440.857 TiB'],
    ] as const) {
      await textCell(page, 'draid', `td[class~="${cls}"]`, expected);
    }
    await textCell(page, 'draid', 'td.vdevdraid1-4d-24c-0s', '1 vdev + 0 spare');

    const debug = page.locator('table#debug_vals');
    await expect(debug).toContainText('7-wide RAIDZ2 (18 TB disks)');
    await expect(debug).toContainText('3 vdevs (24 disks, 3 spares)');
    const debugRows = debug.locator('tr');
    const debugValue = (key: string) =>
      debugRows.filter({ has: page.locator('td:first-child', { hasText: new RegExp(`^${key}$`) }) }).locator('td').nth(1);
    await expect(debugValue('disk_size')).toHaveText('18');
    await expect(debugValue('parity_level')).toHaveText('2');
    await expect(debugValue('vdev_count')).toHaveText('3');
    await expect(debugValue('spares_count')).toHaveText('3');
    await expect(debugValue('zfs_osize')).toHaveText('17999994552320');
    await expect(debugValue('vdev_raw_size')).toHaveText('125997160595456');
    await expect(debugValue('vdev_deflate_ratio')).toHaveText('0.666015625');
    await expect(debugValue('pool_usable_bytes')).toHaveText('251610794033152');
    await expect(debugValue('pool_usable_tib')).toHaveText('228.83868408203125');
    await expect(debugValue('storage_efficiency')).toHaveText('66.56370212517248');
    await expect(debugValue('zfs_overhead')).toHaveText('6.81081702475852');

    await cell(page, 'common', 'td[class~="24t3wz1"]').hover();
    await expect(debug).toContainText('3-wide RAIDZ1 (24 TB disks)');
    await expect(debug).toContainText('8 vdevs (24 disks, 0 spares)');
    await expect(debugValue('disk_size')).toHaveText('24');
    await expect(debugValue('vdev_width')).toHaveText('3');
    await expect(debugValue('vdev_deflate_ratio')).toHaveText('0.666015625');

    await page.locator('select#show').selectOption('stripes');
    await expect(page.locator('details#stripes')).toBeVisible();
    await expect(page.locator('details#common')).toBeHidden();
    await expect(page.locator('details#raidz1')).toBeHidden();
    await expect(page.locator('details#raidz2')).toBeHidden();
    await expect(page.locator('details#raidz3')).toBeHidden();
    await expect(page.locator('details#draid')).toBeHidden();
    await page.locator('select#show').selectOption('all');
    await expect(page.locator('details#common')).toBeVisible();
    await expect(page.locator('details#draid')).toBeVisible();
  });

  test('recalculates every table mode, option and input, and adds custom disks and vdev layouts', async ({
    page,
  }) => {
    await page.goto('/zpool-calculator');
    await page.locator('details#common summary').click();
    await page.locator('details#stripes summary').click();
    await page.locator('details#draid summary').click();
    await expect(cell(page, 'common', 'td[class~="24t2wm"]')).toHaveText('261.625 TiB');

    // Table data modes.
    await page.locator('input#usable_cap_tb').check();
    await textCell(page, 'common', 'td[class~="24t2wm"]', '287.66 TB');
    await textCell(page, 'common', 'td[class~="24t3wz1"]', '383.4 TB');
    await page.locator('input#efficiency').check();
    await textCell(page, 'common', 'td[class~="24t2wm"]', '49.941%');
    await textCell(page, 'common', 'td[class~="24t5wz2"]', '59.143%');
    await page.locator('input#overhead').check();
    await textCell(page, 'common', 'td[class~="24t2wm"]', '0.118%');
    await textCell(page, 'common', 'td[class~="24t5wz2"]', '1.428%');
    await page.locator('input#cap_w_reserve').check();
    await textCell(page, 'common', 'td[class~="24t2wm"]', '209.3 TiB');
    await expect(page.locator('input#reservation')).toBeEnabled();
    await page.locator('input#reservation').fill('30');
    await page.locator('input#reservation').blur();
    await textCell(page, 'common', 'td[class~="24t2wm"]', '183.138 TiB');
    await page.locator('input#usable_cap_tib').check();
    await expect(page.locator('input#reservation')).toBeDisabled();
    await textCell(page, 'common', 'td[class~="24t2wm"]', '261.625 TiB');

    // Decimal places and byte display.
    await page.locator('select#decimal_places').selectOption('1');
    await textCell(page, 'common', 'td[class~="24t2wm"]', '261.6 TiB');
    await page.locator('select#decimal_places').selectOption('2');
    await textCell(page, 'common', 'td[class~="24t2wm"]', '261.63 TiB');
    await page.locator('select#decimal_places').selectOption('bytes');
    await textCell(page, 'common', 'td[class~="24t2wm"]', '287659729616896');
    await page.locator('select#decimal_places').selectOption('3');
    await textCell(page, 'common', 'td[class~="24t2wm"]', '261.625 TiB');

    // Deflate ratio and AFR rows.
    await page.locator('input#show_deflate').check();
    await textCell(page, 'common', 'td.vdev2wmdeflate', ' - ');
    await textCell(page, 'common', 'td.vdev3wz1deflate', '66.602%');
    await textCell(page, 'common', 'td.vdev5wz2deflate', '59.18%');
    await textCell(page, 'draid', 'td.vdevdraid1-4d-24c-0sdeflate', '79.883%');
    await page.locator('input#show_afr').check();
    await textCell(page, 'common', 'td.vdev2wmafr', ' - ');
    await textCell(page, 'common', 'td.vdev3wz1afr', '5.655%');
    await textCell(page, 'common', 'td.vdev5wz2afr', '0.462%');
    await textCell(page, 'draid', 'td.vdevdraid1-4d-24c-0safr', '33.918%');
    await page.locator('input#show_deflate').uncheck();
    await page.locator('input#show_afr').uncheck();
    await textCell(page, 'common', 'td[class~="24t2wm"]', '261.625 TiB');

    // Inputs that change the calculation.
    await page.locator('input#min_spares').fill('2');
    await page.locator('input#min_spares').blur();
    await textCell(page, 'common', 'td.vdev3wz1', '7 vdev + 3 spare');
    await textCell(page, 'common', 'td[class~="24t3wz1"]', '305.097 TiB');
    await page.locator('input#min_spares').fill('0');
    await page.locator('input#min_spares').blur();
    await textCell(page, 'common', 'td[class~="24t3wz1"]', '348.701 TiB');

    await page.locator('input#use_new_slop').uncheck();
    await textCell(page, 'common', 'td[class~="24t5wz2"]', '250.247 TiB');
    await page.locator('input#use_new_slop').check();
    await textCell(page, 'common', 'td[class~="24t5wz2"]', '258.194 TiB');

    await page.locator('select#recordsize').selectOption('4');
    await textCell(page, 'common', 'td[class~="24t5wz2"]', '144.807 TiB');
    await page.locator('select#recordsize').selectOption('128');
    await page.locator('select#ashift').selectOption('9');
    await textCell(page, 'common', 'td[class~="24t5wz2"]', '259.899 TiB');
    await page.locator('select#ashift').selectOption('12');
    await page.locator('select#swap_size').selectOption('8');
    await textCell(page, 'common', 'td[class~="24t5wz2"]', '258.12 TiB');
    await page.locator('select#swap_size').selectOption('0');
    await textCell(page, 'common', 'td[class~="24t5wz2"]', '258.194 TiB');

    await page.locator('input#fast_draid').uncheck();
    await textCell(page, 'draid', 'td[class~="24tdraid1-4d-24c-0s"]', '418.348 TiB');
    await page.locator('input#fast_draid').check();

    // Add custom disks in TB and GB, with validation messages.
    const status = page.locator('td#status');
    const addDisk = page.locator('button#add_disk');
    const addDiskInput = page.locator('input#add_disk');

    await addDiskInput.fill('abc');
    await addDisk.click();
    await expect(status).toHaveText('Invalid disk size');
    await expect(addDiskInput).toHaveValue('');

    await addDiskInput.fill('20');
    await addDisk.click();
    await expect(status).toHaveText('20TB disk added');
    await expect(page.locator('table#common tr')).toHaveCount(17);
    await textCell(page, 'common', 'td[class~="20t5wz2"]', '215.141 TiB');
    await textCell(page, 'common', 'td[class~="20t2wm"]', '218.125 TiB');

    await addDiskInput.fill('24');
    await addDisk.click();
    await expect(status).toHaveText('24TB disk already added');

    await page.locator('button#tb_gb').click();
    await expect(page.locator('label#add_disk')).toHaveText('Add Disk (GB):');
    await addDiskInput.fill('500');
    await addDisk.click();
    await expect(status).toHaveText('500GB disk added');
    await expect(page.locator('table#common tr')).toHaveCount(18);
    await textCell(page, 'common', 'td[class~="0_5t2wm"]', '5.313 TiB');
    await textCell(page, 'common', 'td[class~="0_5t5wz2"]', '5.238 TiB');

    await page.locator('select#swap_size').selectOption('8');
    await addDiskInput.fill('4');
    await addDisk.click();
    await expect(status).toHaveText('4GB disk added (check swap size)');
    await page.locator('select#swap_size').selectOption('0');

    // Add custom vdev layouts: mirror, z1, invalid widths, duplicates and dRAID validation.
    const addVdev = page.locator('button#add_vdev');
    const vdevWidth = page.locator('input#add_vdev');
    const vdevType = page.locator('select#add_vdev_type');

    await vdevType.selectOption('mirror');
    await vdevWidth.fill('4');
    await addVdev.click();
    await expect(status).toHaveText('4-way mirror added');
    await expect(cell(page, 'stripes', 'tr').first().locator('th')).toHaveText([
      'Raw',
      'Stripe',
      '2-Way Mirror',
      '3-Way Mirror',
      '4-Way Mirror',
    ]);
    await textCell(page, 'stripes', 'td[class~="24t4wm"]', '130.75 TiB');

    await vdevWidth.fill('2');
    await addVdev.click();
    await expect(status).toHaveText('2-way mirror already added');

    await vdevWidth.fill('');
    await addVdev.click();
    await expect(status).toHaveText('Invalid vdev layout');

    await vdevType.selectOption('z1');
    await vdevWidth.fill('1');
    await addVdev.click();
    await expect(status).toHaveText('1-wide Z1 invalid');
    await vdevWidth.fill('3');
    await addVdev.click();
    await expect(status).toHaveText('3-wide Z1 already added');
    await vdevWidth.fill('11');
    await addVdev.click();
    await expect(status).toHaveText('11-wide Z1 added');
    await page.locator('details#raidz1 summary').click();
    await expect(cell(page, 'raidz1', 'tr').first().locator('th').last()).toHaveText('11-Wide Z1');
    await textCell(page, 'raidz1', 'td[class~="24t11wz1"]', '426.604 TiB');

    await vdevType.selectOption('z2');
    await vdevWidth.fill('2');
    await addVdev.click();
    await expect(status).toHaveText('2-wide Z2 invalid');
    await vdevWidth.fill('5');
    await addVdev.click();
    await expect(status).toHaveText('5-wide Z2 already added');
    await vdevWidth.fill('13');
    await addVdev.click();
    await expect(status).toHaveText('13-wide Z2 added');
    await textCell(page, 'raidz2', 'td[class~="24t13wz2"]', '232.639 TiB');

    await vdevType.selectOption('z3');
    await vdevWidth.fill('3');
    await addVdev.click();
    await expect(status).toHaveText('3-wide Z3 invalid');
    await vdevWidth.fill('7');
    await addVdev.click();
    await expect(status).toHaveText('7-wide Z3 already added');

    await vdevType.selectOption('draid');
    await addVdev.click();
    await expect(status).toHaveText('Invalid vdev layout');
    const fillDraid = async (parity: string, data: string, children: string, spares: string) => {
      await page.locator('input#draid_parity').fill(parity);
      await page.locator('input#draid_data').fill(data);
      await page.locator('input#draid_children').fill(children);
      await page.locator('input#draid_spares').fill(spares);
      await addVdev.click();
    };
    await fillDraid('4', '4', '24', '0');
    await expect(status).toHaveText('dRAID parity must be between 1 and 3');
    await fillDraid('1', '4', '24', '20');
    await expect(status).toHaveText('dRAID parity + data + spares must be greater than children');
    await fillDraid('1', '6', '20', '2');
    await expect(status).toHaveText('draid1:6d:20c:2s added');
    await expect(cell(page, 'draid', 'tr').first().locator('th').last()).toHaveText('draid1:6d:20c:2s');
    await textCell(page, 'draid', 'td[class~="24tdraid1-6d-20c-2s"]', '299.147 TiB');
    await textCell(page, 'draid', 'td.vdevdraid1-6d-20c-2s', '1 vdev + 4 spare');
    await fillDraid('1', '6', '20', '2');
    await expect(status).toHaveText('draid1:6d:20c:2s already added');

    await page.locator('button#reset_button').click();
    await expect(status).toHaveText('Custom disks and layouts cleared.');
    await expect(page.locator('table#common tr')).toHaveCount(16);
    await expect(cell(page, 'stripes', 'tr').first().locator('th')).toHaveText([
      'Raw',
      'Stripe',
      '2-Way Mirror',
      '3-Way Mirror',
    ]);
    await expect(cell(page, 'draid', 'tr').first().locator('th')).toHaveCount(6);
  });
});