import { ref, toRaw } from 'vue';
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
  /** Puts one item back to pending (e.g. after a password was typed) and forgets its result. */
  reset: (id: string) => void;
  /** Puts back an item that was removed, with the result it had. */
  restore: (item: JobItem<I>) => void;
  /** Sends stale items back to pending so runFrom redoes them. */
  refreshStale: () => void;
  /** e.g. "197 de 200": finished without error, and total. */
  summary: () => { ok: number; same: number; locked: number; failed: number; total: number };
}

function createJobRunner<I>(options: {
  concurrency?: number;
  run: (item: { id: string; input: I }, ctx: JobContext) => Promise<VkItemResult>;
}): JobRunner<I> {
  const concurrency = Math.max(1, options.concurrency ?? 2);
  const items = ref([]) as Ref<JobItem<I>[]>;
  const attempts = new Map<string, number>();
  const controllers = new Set<AbortController>();
  let signature = '';

  const find = (id: string) => items.value.find((i) => i.id === id);
  const attemptOf = (id: string) => attempts.get(id) ?? 0;

  function add(inputs: { id: string; input: I }[]) {
    for (const { id, input } of inputs) {
      if (!find(id)) {
        items.value.push({ id, input, status: 'pending', progress: 0, stale: false });
      }
    }
  }

  function remove(id: string) {
    attempts.set(id, attemptOf(id) + 1);
    items.value = items.value.filter((i) => i.id !== id);
  }

  // Each start gets a number; anything that comes back with an older number (cancelled, restarted) is dropped.
  async function runOne(item: JobItem<I>, signal: AbortSignal) {
    const mine = attemptOf(item.id) + 1;
    attempts.set(item.id, mine);
    const current = () => attemptOf(item.id) === mine && !signal.aborted;
    item.status = 'running';
    item.progress = 0;
    item.stale = false;
    item.signature = signature;
    const aborted = new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    });
    aborted.catch(() => {});
    try {
      const result = await Promise.race([
        options.run(
          { id: item.id, input: item.input },
          { signal, progress: (fraction) => current() && (item.progress = Math.min(1, Math.max(0, fraction))) },
        ),
        aborted,
      ]);
      if (!current()) {
        return;
      }
      item.result = result;
      item.status = result.status === 'error' ? 'error' : 'done';
    }
    catch (error) {
      if (!current()) {
        return;
      }
      item.result = { id: item.id, status: 'error', error: { code: 'falha', details: error instanceof Error ? error.message : String(error) } };
      item.status = 'error';
    }
    item.progress = 1;
    // The options may have changed while it ran: never present that result as current.
    item.stale = item.signature !== signature;
  }

  async function runFrom(ids?: string[]) {
    const mine = new AbortController();
    controllers.add(mine);
    const queue = items.value.filter((i) => i.status === 'pending' && (!ids || ids.includes(i.id)));
    const puller = async () => {
      for (let item = queue.shift(); item && !mine.signal.aborted; item = queue.shift()) {
        // Removed (or restarted) while it waited in the queue: do not start it.
        // (a file removed and put back meanwhile is a different object and is not run from this queue)
        const current = find(item.id);
        if (current && toRaw(current) === toRaw(item) && current.status === 'pending') {
          await runOne(item, mine.signal);
        }
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, puller));
    }
    finally {
      controllers.delete(mine);
    }
  }

  function cancel() {
    controllers.forEach((c) => c.abort());
    controllers.clear();
    for (const item of items.value) {
      if (item.status === 'running') {
        attempts.set(item.id, attemptOf(item.id) + 1);
        item.status = 'pending';
        item.progress = 0;
      }
    }
  }

  function reset(id: string) {
    const item = find(id);
    if (item && item.status !== 'running') {
      attempts.set(id, attemptOf(id) + 1);
      item.status = 'pending';
      item.progress = 0;
      item.stale = false;
      item.result = undefined;
    }
  }

  function restore(item: JobItem<I>) {
    if (!find(item.id)) {
      const status = item.status === 'running' ? 'pending' : item.status;
      // It may have been made with options that changed while it was away.
      const stale = (status === 'done' || status === 'error') && item.signature !== signature;
      items.value.push({ ...item, status, stale });
    }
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
    const count = (fn: (i: JobItem<I>) => boolean) => items.value.filter(fn).length;
    return {
      ok: count((i) => i.status === 'done' && i.result?.status === 'ok'),
      same: count((i) => i.status === 'done' && i.result?.status === 'same'),
      locked: count((i) => i.status === 'done' && i.result?.status === 'locked'),
      failed: count((i) => i.status === 'error'),
      total: items.value.length,
    };
  }

  return { items, add, remove, runFrom, cancel, setSignature, reset, restore, refreshStale, summary };
}
