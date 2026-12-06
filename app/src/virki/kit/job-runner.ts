import { ref } from 'vue';
import type { Ref } from 'vue';

export { createJobRunner };
export type { JobItem, JobStatus, JobContext, JobRunner, VkItemResult, VkItemStatus };

type VkItemStatus = 'ok' | 'same' | 'error' | 'locked';

interface VkItemResult {
  id: string;
  status: VkItemStatus;
  blob?: Blob;
  name?: string;
  text?: string;
  bytesBefore?: number;
  bytesAfter?: number;
  error?: { code: string; details?: unknown };
}

type JobStatus = 'pending' | 'running' | 'done' | 'error';

interface JobItem<I = unknown> {
  id: string;
  input: I;
  status: JobStatus;
  /** 0 to 1 */
  progress: number;
  result?: VkItemResult;
  /** Finished with other options than the current ones: its result is out of date. */
  stale: boolean;
  /** Options signature the result was made with. */
  signature?: string;
}

interface JobContext {
  /** Aborted by cancel(). Engines hook it to end their Workers. */
  signal: AbortSignal;
  progress: (fraction: number) => void;
}

interface JobRunner<I = unknown> {
  items: Ref<JobItem<I>[]>;
  add: (inputs: { id: string; input: I }[]) => void;
  remove: (id: string) => void;
  /** Processes pending items (all of them, or only the given ids). Resolves when the batch is over or cancelled. */
  runFrom: (ids?: string[]) => Promise<void>;
  /** Stops in-flight items (they go back to pending) and the queue; finished items stay. */
  cancel: () => void;
  /** Declares the current options; finished items made with other options become stale. */
  setSignature: (signature: string) => void;
  /** Sends stale items back to pending so runFrom redoes them. */
  refreshStale: () => void;
  /** e.g. "197 de 200": finished without error, and total. */
  summary: () => { ok: number; failed: number; total: number };
}

function createJobRunner<I>(options: {
  concurrency?: number;
  run: (item: { id: string; input: I }, ctx: JobContext) => Promise<VkItemResult>;
}): JobRunner<I> {
  const concurrency = Math.max(1, options.concurrency ?? 2);
  const items = ref([]) as Ref<JobItem<I>[]>;
  let signature = '';
  let controller: AbortController | null = null;

  const find = (id: string) => items.value.find((i) => i.id === id);

  function add(inputs: { id: string; input: I }[]) {
    for (const { id, input } of inputs) {
      if (!find(id)) {
        items.value.push({ id, input, status: 'pending', progress: 0, stale: false });
      }
    }
  }

  function remove(id: string) {
    items.value = items.value.filter((i) => i.id !== id);
  }

  async function runOne(item: JobItem<I>, signal: AbortSignal) {
    item.status = 'running';
    item.progress = 0;
    item.signature = signature;
    try {
      const result = await options.run(
        { id: item.id, input: item.input },
        { signal, progress: (fraction) => (item.progress = Math.min(1, Math.max(0, fraction))) },
      );
      if (signal.aborted) {
        item.status = 'pending';
        item.progress = 0;
        return;
      }
      item.result = result;
      item.status = result.status === 'error' ? 'error' : 'done';
      item.progress = 1;
    }
    catch (error) {
      if (signal.aborted) {
        item.status = 'pending';
        item.progress = 0;
        return;
      }
      item.result = { id: item.id, status: 'error', error: { code: 'falha', details: error instanceof Error ? error.message : String(error) } };
      item.status = 'error';
    }
  }

  async function runFrom(ids?: string[]) {
    const mine = new AbortController();
    controller = mine;
    const queue = items.value.filter((i) => i.status === 'pending' && (!ids || ids.includes(i.id)));
    const puller = async () => {
      for (let item = queue.shift(); item && !mine.signal.aborted; item = queue.shift()) {
        await runOne(item, mine.signal);
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, puller));
    if (controller === mine) {
      controller = null;
    }
  }

  function cancel() {
    controller?.abort();
  }

  function setSignature(next: string) {
    signature = next;
    for (const item of items.value) {
      if ((item.status === 'done' || item.status === 'error') && item.signature !== next) {
        item.stale = true;
      }
    }
  }

  function refreshStale() {
    for (const item of items.value) {
      if (item.stale) {
        item.stale = false;
        item.status = 'pending';
        item.progress = 0;
      }
    }
  }

  function summary() {
    const failed = items.value.filter((i) => i.status === 'error').length;
    const ok = items.value.filter((i) => i.status === 'done').length;
    return { ok, failed, total: items.value.length };
  }

  return { items, add, remove, runFrom, cancel, setSignature, refreshStale, summary };
}
