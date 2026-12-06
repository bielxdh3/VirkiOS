import { watch } from 'vue';

export { useLatest };

/**
 * The newest value of something the parent owns (a prop), including changes made by this component before the parent has
 * re-rendered. Several clicks or key presses in one tick then build on each other instead of overwriting each other.
 * Read and write `.value`; writes are local, the component still emits the change.
 */
function useLatest<T>(source: () => T): { value: T } {
  const latest = { value: source() };
  watch(source, (next) => (latest.value = next));
  return latest;
}
