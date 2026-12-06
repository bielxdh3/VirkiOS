import { ref } from 'vue';
import type { Ref } from 'vue';

export { useToasts, resetToasts };
export type { ToastItem, ToastTone };

type ToastTone = 'info' | 'warn';

interface ToastItem {
  id: string;
  kind: 'undo' | 'notice';
  label: string;
  tone: ToastTone;
  /** Whole seconds left, shown in the ring (never below 1 while visible). */
  seconds: number;
  /** 0 to 1, how much of the time is gone (drives the ring). */
  progress: number;
  /** Already expired or dismissed; stays in the list only for the short exit effect. */
  leaving: boolean;
  paused: boolean;
  hovered: boolean;
  focused: boolean;
}

interface Internal {
  left: number;
  duration: number;
  last: number;
  onUndo?: () => void;
  onClose?: () => void;
}

const DEFAULT_MS = 5000;
const TICK_MS = 50;
const EXIT_MS = 300;

// Time is wall-clock and removal is timer-only: animations and animation frames never decide state.
const toasts = ref<ToastItem[]>([]);
const internal = new Map<string, Internal>();
const exitTimers = new Map<string, ReturnType<typeof setTimeout>>();
let ticker: ReturnType<typeof setInterval> | undefined;
let counter = 0;

function now() {
  return performance.now();
}

function find(id: string): ToastItem | undefined {
  return toasts.value.find((t) => t.id === id);
}

function stopTickerIfIdle() {
  if (ticker !== undefined && ![...internal.keys()].some((id) => !find(id)?.leaving)) {
    clearInterval(ticker);
    ticker = undefined;
  }
}

function tick() {
  const t = now();
  for (const [id, state] of internal) {
    const item = find(id);
    if (!item || item.leaving) {
      continue;
    }
    const dt = t - state.last;
    state.last = t;
    if (item.paused) {
      continue;
    }
    state.left -= dt;
    item.seconds = Math.max(1, Math.ceil(state.left / 1000));
    item.progress = Math.min(1, Math.max(0, 1 - state.left / state.duration));
    if (state.left <= 0) {
      dismiss(id);
    }
  }
  stopTickerIfIdle();
}

function ensureTicker() {
  ticker ??= setInterval(tick, TICK_MS);
}

function add(item: Omit<ToastItem, 'id' | 'leaving' | 'paused' | 'hovered' | 'focused' | 'progress'>, duration: number, onUndo?: () => void, onClose?: () => void): string {
  const id = `vk-toast-${++counter}`;
  toasts.value.unshift({ ...item, id, leaving: false, paused: false, hovered: false, focused: false, progress: 0 });
  internal.set(id, { left: duration, duration, last: now(), onUndo, onClose });
  ensureTicker();
  return id;
}

function dismiss(id: string) {
  const item = find(id);
  if (!item || item.leaving) {
    return;
  }
  item.leaving = true;
  exitTimers.set(
    id,
    setTimeout(() => {
      exitTimers.delete(id);
      const onClose = internal.get(id)?.onClose;
      internal.delete(id);
      toasts.value = toasts.value.filter((t) => t.id !== id);
      stopTickerIfIdle();
      onClose?.();
    }, EXIT_MS),
  );
  stopTickerIfIdle();
}

/** `onClose` runs once when the toast has really left (expired, dismissed or undone), never while it is paused. */
function undoToast({ label, onUndo, durationMs = DEFAULT_MS, onClose }: { label: string; onUndo: () => void; durationMs?: number; onClose?: () => void }): string {
  return add({ kind: 'undo', label, tone: 'info', seconds: Math.max(1, Math.ceil(durationMs / 1000)) }, durationMs, onUndo, onClose);
}

function notice({ text, tone }: { text: string; tone: ToastTone }): string {
  return add({ kind: 'notice', label: text, tone, seconds: 5 }, DEFAULT_MS);
}

/** Hover and focus pause independently: the countdown runs only when neither is active. */
function setPaused(id: string, paused: boolean, source: 'hover' | 'focus' = 'hover') {
  const item = find(id);
  const state = internal.get(id);
  if (!item || !state || item.leaving) {
    return;
  }
  if (source === 'focus') {
    item.focused = paused;
  }
  else {
    item.hovered = paused;
  }
  item.paused = item.hovered || item.focused;
  state.last = now();
}

/** Runs the undo of one live toast. Returns whether it ran. */
function undoById(id: string): boolean {
  const item = find(id);
  const state = internal.get(id);
  if (!item || item.leaving || item.kind !== 'undo' || !state?.onUndo) {
    return false;
  }
  const { onUndo } = state;
  state.onUndo = undefined;
  dismiss(id);
  onUndo();
  return true;
}

/** Runs the undo of the newest live undo toast. Returns whether there was one. */
function undoLast(): boolean {
  const item = toasts.value.find((t) => t.kind === 'undo' && !t.leaving);
  return item ? undoById(item.id) : false;
}

function resetToasts() {
  exitTimers.forEach(clearTimeout);
  exitTimers.clear();
  internal.clear();
  toasts.value = [];
  if (ticker !== undefined) {
    clearInterval(ticker);
    ticker = undefined;
  }
}

function useToasts(): {
  toasts: Ref<ToastItem[]>;
  undoToast: typeof undoToast;
  notice: typeof notice;
  dismiss: typeof dismiss;
  undoLast: typeof undoLast;
  undoById: typeof undoById;
  setPaused: typeof setPaused;
} {
  return { toasts, undoToast, notice, dismiss, undoLast, undoById, setPaused };
}
