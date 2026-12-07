<script setup lang="ts">
import { useLatest } from '../../kit/use-latest';
import { useI18n } from 'vue-i18n';
import ChevronLeft from '~icons/tabler/chevron-left';
import ChevronRight from '~icons/tabler/chevron-right';
import Rotate from '~icons/tabler/rotate-clockwise-2';
import X from '~icons/tabler/x';
import { useToasts } from '../../kit/toasts';
import { focusAfterRemoval } from '../../kit/keep-focus';

/** `deleted` pages stay in the list (hidden) until their undo notice has gone, so each can return to its exact slot. */
interface PageState { number: number; rotation: number; deleted?: boolean }
const props = defineProps<{
  pages: PageState[];
  selected: number[];
  /** Draws page n into a canvas; thumbnails are drawn lazily (when a cell nears the screen). */
  render?: (n: number, canvas: HTMLCanvasElement) => Promise<void>;
}>();
const emit = defineEmits<{
  (e: 'update:pages', pages: PageState[]): void;
  (e: 'update:selected', selected: number[]): void;
}>();
const latestSelected = useLatest(() => props.selected);
const latestPages = useLatest(() => props.pages);

const { t } = useI18n();
const root = ref<HTMLElement>();
const canvases = new Map<number, HTMLCanvasElement>();
const drawn = new Set<number>();
let observer: IntersectionObserver | undefined;
const dragFrom = ref(-1);
const { undoToast } = useToasts();
const visible = computed(() => props.pages.filter((p) => !p.deleted));

function draw(n: number) {
  const canvas = canvases.get(n);
  if (!canvas || drawn.has(n) || !props.render) {
    return;
  }
  drawn.add(n);
  props.render(n, canvas).catch(() => drawn.delete(n));
}

function setCanvas(el: unknown, n: number) {
  if (!(el instanceof HTMLCanvasElement)) {
    canvases.delete(n);
    return;
  }
  canvases.set(n, el);
  el.dataset.n = String(n);
  if (observer) {
    observer.observe(el);
  }
  else {
    // No IntersectionObserver (old browsers, tests): draw everything.
    draw(n);
  }
}

onMounted(() => {
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          draw(Number((entry.target as HTMLElement).dataset.n));
          observer?.unobserve(entry.target);
        }
      }
    }, { rootMargin: '300px' });
    canvases.forEach((c) => observer!.observe(c));
  }
});
onUnmounted(() => observer?.disconnect());

// The newest values are kept locally, so several changes in one tick do not overwrite each other before the parent re-renders.
const isSelected = (n: number) => props.selected.includes(n);
function setSelected(next: number[]) {
  latestSelected.value = next;
  emit('update:selected', next);
}
function setPages(next: PageState[]) {
  latestPages.value = next;
  emit('update:pages', next);
}
function toggle(n: number) {
  setSelected(latestSelected.value.includes(n) ? latestSelected.value.filter((x) => x !== n) : [...latestSelected.value, n]);
}
function rotate(n: number) {
  setPages(latestPages.value.map((p) => (p.number === n ? { ...p, rotation: (p.rotation + 90) % 360 } : p)));
}

const generation = new Map<number, number>();
function remove(n: number) {
  const wasSelected = latestSelected.value.includes(n);
  const index = visible.value.findIndex((p) => p.number === n);
  setPages(latestPages.value.map((p) => (p.number === n ? { ...p, deleted: true } : p)));
  focusAfterRemoval(root.value, '[data-test="delete"]', index);
  if (wasSelected) {
    setSelected(latestSelected.value.filter((x) => x !== n));
  }
  // Each deletion has its own number: the end of an older notice must not remove a page that was deleted again.
  const gen = (generation.get(n) ?? 0) + 1;
  generation.set(n, gen);
  undoToast({
    label: t('vkParts.pages.deleted', { n }),
    onUndo: () => {
      setPages(latestPages.value.map((p) => (p.number === n ? { ...p, deleted: false } : p)));
      if (wasSelected && !latestSelected.value.includes(n)) {
        setSelected([...latestSelected.value, n]);
      }
    },
    onClose: () => {
      if (generation.get(n) === gen && latestPages.value.some((p) => p.number === n && p.deleted)) {
        setPages(latestPages.value.filter((p) => p.number !== n));
      }
    },
  });
}

// Moves among the visible pages; deleted ones keep their absolute slot.
function move(from: number, to: number) {
  const shown = latestPages.value.filter((p) => !p.deleted);
  if (from < 0 || to < 0 || to >= shown.length || from === to) {
    return;
  }
  const [p] = shown.splice(from, 1);
  shown.splice(to, 0, p);
  latestPages.value.forEach((q, index) => {
    if (q.deleted) {
      shown.splice(Math.min(index, shown.length), 0, q);
    }
  });
  setPages(shown);
}
</script>

<template>
  <div ref="root" class="vk-grid" role="list" :aria-label="t('vkParts.pages.grid')">
    <div
      v-for="(page, index) in visible"
      :key="page.number"
      class="vk-cell"
      :class="{ 'vk-cell-on': isSelected(page.number), 'vk-cell-drag': dragFrom === index }"
      role="listitem"
      :data-page="page.number"
      draggable="true"
      @dragstart="dragFrom = index"
      @dragover.prevent
      @drop.prevent="move(dragFrom, index); dragFrom = -1"
      @dragend="dragFrom = -1"
    >
      <button type="button" class="vk-thumb" data-test="select" :aria-pressed="isSelected(page.number)" :aria-label="t('vkParts.pages.select', { n: page.number })" @click="toggle(page.number)">
        <canvas :ref="(el) => setCanvas(el, page.number)" :style="{ transform: `rotate(${page.rotation}deg)` }" />
        <span class="vk-cell-n">{{ page.number }}</span>
      </button>
      <div class="vk-cell-acts">
        <button type="button" class="vk-cell-btn" data-test="left" :disabled="index === 0" :aria-label="t('vkParts.pages.left', { n: page.number })" @click="move(index, index - 1)"><ChevronLeft aria-hidden="true" /></button>
        <button type="button" class="vk-cell-btn" data-test="rotate" :aria-label="t('vkParts.pages.rotate', { n: page.number })" @click="rotate(page.number)"><Rotate aria-hidden="true" /></button>
        <button type="button" class="vk-cell-btn" data-test="delete" :aria-label="t('vkParts.pages.delete', { n: page.number })" @click="remove(page.number)"><X aria-hidden="true" /></button>
        <button type="button" class="vk-cell-btn" data-test="right" :disabled="index === visible.length - 1" :aria-label="t('vkParts.pages.right', { n: page.number })" @click="move(index, index + 1)"><ChevronRight aria-hidden="true" /></button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.vk-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
  gap: 12px;
}

.vk-cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius);
  transition: border-color 0.2s, background 0.2s;
}

.vk-cell-on {
  background: color-mix(in srgb, var(--vk-brand) 8%, var(--vk-surface));
  border-color: var(--vk-brand);
}

.vk-cell-drag {
  opacity: 0.45;
}

.vk-thumb {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 150px;
  padding: 0;
  overflow: hidden;
  cursor: pointer;
  background: var(--vk-sidebar);
  border: 0;
  border-radius: 6px;
}

.vk-thumb:focus-visible {
  outline: 2px solid var(--vk-brand);
  outline-offset: 2px;
}

.vk-thumb canvas {
  max-width: 100%;
  max-height: 150px;
  background: #fff;
  transition: transform 0.25s var(--vk-ease);
}

.vk-cell-n {
  position: absolute;
  bottom: 4px;
  left: 6px;
  padding: 0 6px;
  font-size: 11.5px;
  color: var(--vk-text);
  background: var(--vk-surface-active);
  border-radius: 6px;
}

.vk-cell-acts {
  display: flex;
  justify-content: space-between;
}

.vk-cell-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  color: var(--vk-text-2);
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 6px;
}

.vk-cell-btn:hover:not(:disabled) {
  color: var(--vk-text);
  background: var(--vk-surface-active);
}

.vk-cell-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.vk-cell-btn:focus-visible {
  outline: 2px solid var(--vk-brand);
}

@media (max-width: 640px) {
  .vk-grid {
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  }

  .vk-cell-btn {
    width: 44px;
    height: 44px;
  }

  .vk-cell-acts {
    flex-wrap: wrap;
    justify-content: center;
  }
}
</style>
