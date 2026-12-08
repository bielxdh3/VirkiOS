import { onUnmounted, ref } from 'vue';

export { useLiveRun, LIVE_DELAY_MS };

const LIVE_DELAY_MS = 250;

/** Live tools run 250 ms after the last change; a timer, never an animation frame. */
function useLiveRun(run: () => unknown) {
  /** True from a change until its run starts. */
  const waiting = ref(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancel() {
    clearTimeout(timer);
    waiting.value = false;
  }
  function schedule() {
    cancel();
    waiting.value = true;
    timer = setTimeout(() => {
      waiting.value = false;
      run();
    }, LIVE_DELAY_MS);
  }
  onUnmounted(cancel);

  return { waiting, schedule, cancel };
}
