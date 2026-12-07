<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const props = defineProps<{ pageCount: number; zoom: number; render: (n: number, canvas: HTMLCanvasElement, width: number) => Promise<void> }>();

const { t } = useI18n();
const MAX_BASE_WIDTH = 640;
// 100% means "fits the stage": as wide as the container, up to 640 px.
const stage = ref<HTMLElement>();
const stageWidth = ref(MAX_BASE_WIDTH);
const canvases = new Map<number, HTMLCanvasElement>();
let observer: IntersectionObserver | undefined;
// For each page, the width it was last drawn at: a zoom change redraws only what is on screen or was drawn before.
const drawnAt = new Map<number, number>();
const visible = new Set<number>();

const width = computed(() => Math.round(Math.min(MAX_BASE_WIDTH, stageWidth.value) * props.zoom));
function measure() {
  // jsdom and hidden containers report 0: keep the last good value.
  const w = stage.value?.clientWidth ?? 0;
  if (w > 0) {
    stageWidth.value = w;
  }
}
let resizeObserver: ResizeObserver | undefined;
let mounted = false;

function draw(n: number) {
  const canvas = canvases.get(n);
  if (!canvas || drawnAt.get(n) === width.value) {
    return;
  }
  drawnAt.set(n, width.value);
  props.render(n, canvas, width.value).catch(() => drawnAt.delete(n));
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
  else if (mounted) {
    // No IntersectionObserver: draw everything (the first time, once the stage has been measured).
    draw(n);
  }
}

onMounted(() => {
  measure();
  mounted = true;
  if (typeof ResizeObserver !== 'undefined' && stage.value) {
    resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(stage.value);
  }
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const n = Number((entry.target as HTMLElement).dataset.n);
        if (entry.isIntersecting) {
          visible.add(n);
          draw(n);
        }
        else {
          visible.delete(n);
        }
      }
    }, { rootMargin: '400px' });
    canvases.forEach((c) => observer!.observe(c));
  }
  else {
    canvases.forEach((_, n) => draw(n));
  }
});
onUnmounted(() => {
  observer?.disconnect();
  resizeObserver?.disconnect();
});

watch(width, () => {
  for (const n of observer ? visible : canvases.keys()) {
    draw(n);
  }
});
</script>

<template>
  <div ref="stage" class="vk-doc" role="document">
    <div v-for="n in pageCount" :key="n" class="vk-doc-page" data-viewer-page role="img" :aria-label="t('vkParts.viewer.page', { n })">
      <canvas :ref="(el) => setCanvas(el, n)" :style="{ width: `${width}px` }" />
    </div>
  </div>
</template>

<style scoped>
.vk-doc {
  display: flex;
  flex-direction: column;
  gap: 16px;
  align-items: center;
  min-width: 0;
  overflow: auto;
}

.vk-doc-page canvas {
  display: block;
  max-width: none;
  height: auto;
  background: #fff;
  border-radius: 4px;
  box-shadow: 0 6px 20px rgb(0 0 0 / 35%);
}
</style>
