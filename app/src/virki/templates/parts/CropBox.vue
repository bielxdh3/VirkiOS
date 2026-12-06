<script setup lang="ts">
import { useLatest } from '../../kit/use-latest';
import { useI18n } from 'vue-i18n';

interface Rect { x: number; y: number; w: number; h: number }
const props = defineProps<{ modelValue: Rect; describedby?: string }>();
const emit = defineEmits<{ (e: 'update:modelValue', rect: Rect): void }>();
const latest = useLatest(() => props.modelValue);

const { t } = useI18n();
const box = ref<HTMLElement>();
const MIN = 0.05;
const STEP = 0.01;
const BIG_STEP = 0.05;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v * 1000) / 1000;

function normalize(r: Rect): Rect {
  const w = clamp(r.w, MIN, 1);
  const h = clamp(r.h, MIN, 1);
  return { x: round(clamp(r.x, 0, 1 - w)), y: round(clamp(r.y, 0, 1 - h)), w: round(w), h: round(h) };
}
// The newest rectangle is kept locally: key repeats or pointer moves in one tick must build on each other.
const set = (r: Rect) => {
  latest.value = normalize(r);
  emit('update:modelValue', latest.value);
};

// Arrows move the box; Shift+arrows resize it from the bottom-right; Ctrl makes the steps bigger.
function onKey(event: KeyboardEvent) {
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!dir) {
    return;
  }
  event.preventDefault();
  const step = event.ctrlKey || event.metaKey ? BIG_STEP : STEP;
  const r = latest.value;
  set(event.shiftKey ? { ...r, w: r.w + dir[0] * step, h: r.h + dir[1] * step } : { ...r, x: r.x + dir[0] * step, y: r.y + dir[1] * step });
}

// Pointer: drag the body to move, drag a handle to resize that corner.
type Mode = 'move' | 'nw' | 'ne' | 'sw' | 'se';
let drag: { mode: Mode; startX: number; startY: number; rect: Rect; width: number; height: number } | null = null;

function start(event: PointerEvent, mode: Mode) {
  const parent = box.value?.parentElement?.getBoundingClientRect();
  if (!parent || parent.width === 0) {
    return;
  }
  event.preventDefault();
  (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  drag = { mode, startX: event.clientX, startY: event.clientY, rect: { ...props.modelValue }, width: parent.width, height: parent.height };
}
function onMove(event: PointerEvent) {
  if (!drag) {
    return;
  }
  const dx = (event.clientX - drag.startX) / drag.width;
  const dy = (event.clientY - drag.startY) / drag.height;
  const r = drag.rect;
  if (drag.mode === 'move') {
    set({ ...r, x: r.x + dx, y: r.y + dy });
    return;
  }
  const west = drag.mode.includes('w');
  const north = drag.mode.startsWith('n');
  set({
    x: west ? r.x + dx : r.x,
    y: north ? r.y + dy : r.y,
    w: west ? r.w - dx : r.w + dx,
    h: north ? r.h - dy : r.h + dy,
  });
}
const end = () => (drag = null);

const percent = (v: number) => `${Math.round(v * 100)}%`;
const rectStyle = computed(() => ({ left: percent(props.modelValue.x), top: percent(props.modelValue.y), width: percent(props.modelValue.w), height: percent(props.modelValue.h) }));
const valueText = computed(() => t('vkParts.visual.cropValue', { x: percent(props.modelValue.x), y: percent(props.modelValue.y), w: percent(props.modelValue.w), h: percent(props.modelValue.h) }));
</script>

<template>
  <!-- The layer covers the picture: the dim is clipped to it and never paints over the page around it. -->
  <div class="vk-crop-layer">
    <div class="vk-dim" aria-hidden="true">
      <div class="vk-dim-hole" :style="rectStyle" />
    </div>
    <div
      ref="box"
      class="vk-crop"
      data-test="crop"
      role="group"
      tabindex="0"
      :aria-label="`${t('vkParts.visual.crop')}: ${valueText}`"
      :aria-describedby="describedby"
      :data-rect="JSON.stringify(modelValue)"
      :style="rectStyle"
      @keydown="onKey"
      @pointerdown="start($event, 'move')"
      @pointermove="onMove"
      @pointerup="end"
      @pointercancel="end"
    >
      <span v-for="h in ['nw', 'ne', 'sw', 'se']" :key="h" class="vk-handle" :class="`vk-handle-${h}`" aria-hidden="true" @pointerdown.stop="start($event, h as Mode)" @pointermove="onMove" @pointerup="end" />
    </div>
  </div>
</template>

<style scoped>
.vk-crop-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.vk-dim {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: inherit;
}

.vk-dim-hole {
  position: absolute;
  box-shadow: 0 0 0 9999px rgb(0 0 0 / 50%);
}

.vk-crop {
  position: absolute;
  pointer-events: auto;
  cursor: move;
  touch-action: none;
  border: 2px solid var(--vk-brand);
}

.vk-crop:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

.vk-handle {
  position: absolute;
  width: 14px;
  height: 14px;
  background: var(--vk-brand);
  border: 2px solid #fff;
  border-radius: 50%;
  touch-action: none;
}

/* The dot stays small; the part you can touch is 44px. */
.vk-handle::before {
  position: absolute;
  inset: -15px;
  content: '';
}

.vk-handle-nw { top: -8px; left: -8px; cursor: nwse-resize; }
.vk-handle-ne { top: -8px; right: -8px; cursor: nesw-resize; }
.vk-handle-sw { bottom: -8px; left: -8px; cursor: nesw-resize; }
.vk-handle-se { right: -8px; bottom: -8px; cursor: nwse-resize; }
</style>
