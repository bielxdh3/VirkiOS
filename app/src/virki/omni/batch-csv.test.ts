// @vitest-environment jsdom
// Leva 2, Task 6: the CSV batch of OmniTools.
import { describe, expect, it } from 'vitest';
import omni from '@/external-tools/omnitools.json';
import { tools } from '@/tools';
import { registeredTool } from '@/tools/_omni-utils/csv-test-tool';
import { OMNI_MIGRATED } from './migrated';

const native = [
  'change-csv-separator',
  'csv-rows-to-columns',
  'csv-to-tsv',
  'find-incomplete-csv-records',
  'insert-csv-columns',
  'swap-csv-columns',
  'transpose-csv',
  'tsv-to-json',
];
const batch: [string, string][] = [
  ...native.map((id): [string, string] => [`/omni/csv/${id}`, `/${id}`]),
  ['/omni/csv/csv-to-xml', '/csv-to-data'],
  ['/omni/csv/csv-to-yaml', '/csv-to-data'],
];

describe('csv batch', () => {
  it('maps every csv entry of the sub-app to its new address and drops it from the menu', () => {
    const menu = JSON.stringify(omni);
    const paths = tools.map((tool) => tool.path);
    for (const [from, to] of batch) {
      expect(menu).toContain(`"${from}"`);
      expect(OMNI_MIGRATED[from]).toBe(to);
      expect(paths).not.toContain(from);
      expect(paths).toContain(to);
    }
  });

  it.each(native)('%s: empty or blank text gives an empty result, without error', async (id) => {
    // insert-csv-columns only does work when there is something to insert.
    const extra = id === 'insert-csv-columns' ? { csvToInsert: 'b\n2' } : {};
    for (const text of ['', '   ', ' \n\t\n ']) {
      expect(await registeredTool(id).run(text, extra)).toEqual({ id: 'texto', status: 'ok', text: '' });
    }
  });
});
