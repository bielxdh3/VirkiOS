import { beforeAll, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { useFlexSearch } from './flexSearch';

beforeAll(() => {
  globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => setTimeout(() => cb(0), 0)) as never;
});

describe('useFlexSearch', () => {
  it('reindexes when reactive options change, dropping the old list and its matches', async () => {
    const options = ref([
      { label: 'French', value: 'fr' },
      { label: 'German', value: 'de' },
    ]);
    const query = ref('');
    const { searchResult } = useFlexSearch({
      search: query,
      data: options,
      options: { keys: ['label'], filterEmpty: false, shouldSort: false },
    });

    await vi.waitFor(() => expect(searchResult.value.map(option => option.value)).toEqual(['fr', 'de']));
    query.value = 'ger';
    await vi.waitFor(() => expect(searchResult.value.map(option => option.value)).toEqual(['de']));

    options.value = [{ label: 'English', value: 'en' }];
    await vi.waitFor(() => expect(searchResult.value).toEqual([]));
    query.value = '';
    await nextTick();
    expect(searchResult.value.map(option => option.value)).toEqual(['en']);
    query.value = 'eng';
    await vi.waitFor(() => expect(searchResult.value.map(option => option.value)).toEqual(['en']));
    query.value = 'ger';
    await nextTick();
    expect(searchResult.value).toEqual([]);
  });

  it('stops an unfinished rebuild from adding the old options after a newer list arrives', async () => {
    const frames: FrameRequestCallback[] = [];
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => frames.push(cb)) as never;
    try {
      const options = ref([{ label: 'French', value: 'fr' }, { label: 'German', value: 'de' }]);
      const query = ref('eng');
      const { searchResult } = useFlexSearch({
        search: query,
        data: options,
        options: { keys: ['label'], filterEmpty: false, shouldSort: false },
      });
      options.value = [{ label: 'English', value: 'en' }];
      await nextTick();
      while (frames.length) {
        frames.shift()!(0);
        await nextTick();
      }
      await vi.waitFor(() => expect(searchResult.value.map(option => option.value)).toEqual(['en']));
    }
    finally {
      globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => setTimeout(() => cb(0), 0)) as never;
    }
  });
});