import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import type { Ref } from 'vue';
import type { VkInput, VkToolConfig } from '../kit/define-vk-tool';
import type { VkItemResult } from '../kit/job-runner';
import { downloadBlob } from './download';

export { useSingleJob };

/**
 * One result from many inputs (merge, page edit, image edit). The result is "stale" as soon as `signature()` differs
 * from the one it was made with; leaving the page is questioned while it runs or until the result is downloaded.
 * Everything is timers and promises, never animation events.
 */
function useSingleJob(opts: { config: VkToolConfig; values: Ref<Record<string, unknown>>; input: () => VkInput | null; signature: () => string; /** Also question leaving the page while this is true (e.g. unsaved edits). */ extraWarning?: () => boolean }) {
  const result = ref<VkItemResult | null>(null);
  const ranWith = ref('');
  const busy = ref(false);
  const progress = ref(0);
  const downloaded = ref(false);
  let controller: AbortController | undefined;
  let number = 0;

  const ok = computed(() => result.value !== null && (result.value.status === 'ok' || result.value.status === 'same'));
  const failed = computed(() => result.value?.status === 'error');
  const stale = computed(() => result.value !== null && ranWith.value !== opts.signature());

  async function run() {
    const input = opts.input();
    if (!input || busy.value) {
      return;
    }
    const mine = new AbortController();
    controller = mine;
    const mineNumber = ++number;
    const signature = opts.signature();
    busy.value = true;
    progress.value = 0;
    try {
      const r = await opts.config.run(input, { ...opts.values.value }, { signal: mine.signal, progress: (f) => (progress.value = f) });
      if (mineNumber === number && !mine.signal.aborted) {
        result.value = r;
        ranWith.value = signature;
        downloaded.value = false;
      }
    }
    catch (error) {
      if (mineNumber === number && !mine.signal.aborted) {
        result.value = { id: input.id, status: 'error', error: { code: 'falha', details: error instanceof Error ? error.message : String(error) } };
        ranWith.value = signature;
      }
    }
    finally {
      if (mineNumber === number) {
        busy.value = false;
      }
    }
  }

  /** Forgets the result (e.g. a different file was opened). */
  function reset() {
    controller?.abort();
    number++;
    busy.value = false;
    result.value = null;
    ranWith.value = '';
    downloaded.value = false;
  }

  function cancel() {
    controller?.abort();
    number++;
    busy.value = false;
  }

  function save() {
    const r = result.value;
    if (r?.blob) {
      downloadBlob(r.blob, r.name ?? 'resultado');
      downloaded.value = true;
    }
  }

  const needsWarning = computed(() => busy.value || (ok.value && !downloaded.value) || Boolean(opts.extraWarning?.()));
  const warn = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = '';
  };
  watch(needsWarning, (on) => (on ? window.addEventListener('beforeunload', warn) : window.removeEventListener('beforeunload', warn)), { flush: 'sync' });
  // Checked once everything exists (the caller's `extraWarning` may use the job being built).
  onMounted(() => needsWarning.value && window.addEventListener('beforeunload', warn));
  onUnmounted(() => {
    window.removeEventListener('beforeunload', warn);
    controller?.abort();
  });

  return { result, busy, progress, ok, failed, stale, run, cancel, save, downloaded, reset };
}
