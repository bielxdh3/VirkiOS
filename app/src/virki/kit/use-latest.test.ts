// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { nextTick, ref } from 'vue';
import { useLatest } from './use-latest';

describe('useLatest', () => {
  it('starts with the prop, follows it, and keeps local writes until the prop catches up', async () => {
    const prop = ref([1]);
    const latest = useLatest(() => prop.value);
    expect(latest.value).toEqual([1]);
    latest.value = [1, 2];
    latest.value = [...latest.value, 3];
    expect(latest.value).toEqual([1, 2, 3]);
    prop.value = [1, 2, 3];
    await nextTick();
    expect(latest.value).toEqual([1, 2, 3]);
    prop.value = [9];
    await nextTick();
    expect(latest.value).toEqual([9]);
  });
});
