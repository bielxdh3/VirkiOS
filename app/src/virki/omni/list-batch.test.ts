import { describe, expect, it } from 'vitest';
import { tools } from '@/tools';
import { vkToolConfigs } from '../kit/define-vk-tool';
import { optionDefaults } from '../templates/option-defaults';
import { OMNI_MIGRATED } from './migrated';

// Batch "list" of Leva 2 (Task 5).
const BATCH = {
  '/omni/list/duplicate': '/list-duplicates',
  '/omni/list/find-most-popular': '/list-most-popular',
  '/omni/list/chunk': '/list-chunk',
  '/omni/list/rotate': '/list-rotate',
  '/omni/list/shuffle': '/list-shuffle',
  '/omni/list/truncate': '/list-truncate',
  '/omni/list/unwrap': '/list-unwrap',
  '/omni/list/wrap': '/list-wrap',
};

describe('list tools that came from OmniTools', () => {
  it('replaced their sub-app entries', () => {
    expect(OMNI_MIGRATED).toMatchObject(BATCH);
    expect(tools.map((tool) => tool.path)).toEqual(expect.arrayContaining(Object.values(BATCH)));
    expect(tools.map((tool) => tool.path).filter((path) => path in BATCH)).toEqual([]);
  });

  it.each(Object.values(BATCH))('%s gives an empty result, not an error, for blank text', async (path) => {
    const config = vkToolConfigs().find((c) => `/${c.id}` === path)!;
    const ctx = { signal: new AbortController().signal, progress: () => {} };
    for (const text of ['', '   ']) {
      expect(await config.run({ id: 'texto', text }, optionDefaults(config), ctx)).toEqual({ id: 'texto', status: 'ok', text: '' });
    }
  });
});
