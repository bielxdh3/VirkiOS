import { describe, expect, it } from 'vitest';
import { nextTick, ref } from 'vue';
import { computedRefreshableAsync } from './computedRefreshable';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

async function flushAsync() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

describe('computedRefreshableAsync', () => {
  it('keeps the newest result when an older run resolves last', async () => {
    const input = ref(1);
    const pending = new Map<number, ReturnType<typeof deferred<string>>>();
    const getter = () => {
      const run = deferred<string>();
      pending.set(input.value, run);
      return run.promise;
    };

    const [value] = computedRefreshableAsync(getter, 'default');
    expect(pending.has(1)).toBe(true);

    input.value = 2;
    await nextTick();
    expect(pending.has(2)).toBe(true);

    input.value = 3;
    await nextTick();
    expect(pending.has(3)).toBe(true);

    pending.get(3)!.resolve('three');
    await flushAsync();
    expect(value.value).toBe('three');

    pending.get(1)!.resolve('one');
    await flushAsync();
    expect(value.value).toBe('three');

    pending.get(2)!.resolve('two');
    await flushAsync();
    expect(value.value).toBe('three');
  });
});