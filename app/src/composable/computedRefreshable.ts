import { computedAsync, watchThrottled } from '@vueuse/core';
import { computed, ref, watch } from 'vue';

export { computedRefreshable, computedRefreshableAsync };

function computedRefreshable<T>(getter: () => T, { throttle }: { throttle?: number } = {}) {
  const dirty = ref(true);
  let value: T;

  const update = () => (dirty.value = true);

  if (throttle) {
    watchThrottled(getter, update, { throttle });
  } else {
    watch(getter, update);
  }

  const computedValue = computed(() => {
    if (dirty.value) {
      value = getter();
      dirty.value = false;
    }
    return value;
  });

  return [computedValue, update] as const;
}

function computedRefreshableAsync<T>(getter: () => Promise<T>, defaultValue?: T) {
  const refreshVersion = ref(0);
  let value: T;
  let runId = 0;

  const update = () => {
    refreshVersion.value += 1;
  };

  // Reading the getter inside computedAsync lets it track every reactive dependency it touches,
  // while the run id makes sure a slow older run cannot overwrite a newer result.
  const computedValue = computedAsync(async () => {
    const currentRunId = ++runId;
    const refreshAtStart = refreshVersion.value;
    const result = await getter();
    if (currentRunId !== runId || refreshAtStart !== refreshVersion.value) {
      return value;
    }

    value = result;
    return value;
  }, defaultValue);

  return [computedValue, update] as const;
}
