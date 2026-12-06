// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToasts, resetToasts } from './toasts';

beforeEach(() => {
  vi.useFakeTimers();
  // Animation frames never fire: state must not depend on them.
  vi.stubGlobal('requestAnimationFrame', () => 0);
  resetToasts();
});

afterEach(() => {
  resetToasts();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useToasts', () => {
  it('lists the newest toast first and removes both after 5 s', () => {
    const { undoToast, toasts } = useToasts();
    const a = undoToast({ label: 'a', onUndo: vi.fn<() => void>() });
    const b = undoToast({ label: 'b', onUndo: vi.fn<() => void>() });
    expect(toasts.value.map((t) => t.id)).toEqual([b, a]);
    vi.advanceTimersByTime(4900);
    expect(toasts.value).toHaveLength(2);
    vi.advanceTimersByTime(700);
    expect(toasts.value).toHaveLength(0);
  });

  it('counts down in whole seconds, never below 1', () => {
    const { undoToast, toasts } = useToasts();
    undoToast({ label: 'a', onUndo: vi.fn<() => void>() });
    expect(toasts.value[0].seconds).toBe(5);
    vi.advanceTimersByTime(1100);
    expect(toasts.value[0].seconds).toBe(4);
    vi.advanceTimersByTime(3850);
    expect(toasts.value[0].seconds).toBe(1);
  });

  it('pauses while hovered or focused and resumes afterwards', () => {
    const { undoToast, setPaused, toasts } = useToasts();
    const id = undoToast({ label: 'a', onUndo: vi.fn<() => void>() });
    vi.advanceTimersByTime(2000);
    setPaused(id, true);
    vi.advanceTimersByTime(20000);
    expect(toasts.value).toHaveLength(1);
    setPaused(id, false);
    vi.advanceTimersByTime(2900);
    expect(toasts.value).toHaveLength(1);
    vi.advanceTimersByTime(600);
    expect(toasts.value).toHaveLength(0);
  });

  it('undoLast runs onUndo of the newest toast only and removes it', () => {
    const { undoToast, undoLast, toasts } = useToasts();
    const first = vi.fn<() => void>();
    const second = vi.fn<() => void>();
    undoToast({ label: 'a', onUndo: first });
    undoToast({ label: 'b', onUndo: second });
    expect(undoLast()).toBe(true);
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    vi.advanceTimersByTime(600);
    expect(toasts.value).toHaveLength(1);
    expect(undoLast()).toBe(true);
    expect(first).toHaveBeenCalledTimes(1);
  });

  it('undoLast does nothing without an undo toast and ignores notices', () => {
    const { notice, undoLast } = useToasts();
    expect(undoLast()).toBe(false);
    notice({ text: 'x', tone: 'warn' });
    expect(undoLast()).toBe(false);
  });

  it('does not run onUndo twice and an expired toast cannot be undone', () => {
    const { undoToast, undoLast } = useToasts();
    const fn = vi.fn<() => void>();
    undoToast({ label: 'a', onUndo: fn });
    undoLast();
    undoLast();
    expect(fn).toHaveBeenCalledTimes(1);
    const late = vi.fn<() => void>();
    undoToast({ label: 'b', onUndo: late });
    vi.advanceTimersByTime(6000);
    expect(undoLast()).toBe(false);
    expect(late).not.toHaveBeenCalled();
  });

  it('notice disappears after 5 s and dismiss removes it early', () => {
    const { notice, dismiss, toasts } = useToasts();
    notice({ text: 'oi', tone: 'info' });
    const id = notice({ text: 'tchau', tone: 'warn' });
    dismiss(id);
    vi.advanceTimersByTime(600);
    expect(toasts.value).toHaveLength(1);
    vi.advanceTimersByTime(5000);
    expect(toasts.value).toHaveLength(0);
  });

  it('honours a custom durationMs', () => {
    const { undoToast, toasts } = useToasts();
    undoToast({ label: 'a', onUndo: vi.fn<() => void>(), durationMs: 1000 });
    vi.advanceTimersByTime(1500);
    expect(toasts.value).toHaveLength(0);
  });

  it('calls onClose only when the toast really leaves, not while it is paused by hover', () => {
    const { undoToast, setPaused } = useToasts();
    const onClose = vi.fn<() => void>();
    const id = undoToast({ label: 'a', onUndo: vi.fn<() => void>(), onClose });
    setPaused(id, true);
    vi.advanceTimersByTime(30000);
    expect(onClose).not.toHaveBeenCalled();
    setPaused(id, false);
    vi.advanceTimersByTime(6000);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose after an undo too', () => {
    const { undoToast, undoLast } = useToasts();
    const onClose = vi.fn<() => void>();
    undoToast({ label: 'a', onUndo: vi.fn<() => void>(), onClose });
    undoLast();
    vi.advanceTimersByTime(400);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
