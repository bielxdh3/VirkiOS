<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const props = defineProps<{ pageCount: number; zoom: number; render: (n: number, canvas: HTMLCanvasElement, width: number) => Promise<void> }>();

const { t } = useI18n();
const BASE_WIDTH = 640;
const canvases = new Map<number, HTMLCanvasElement>();
let observer: IntersectionObserver | undefined;
// For each page, the width it was last drawn at: a zoom change redraws only what is on screen or was drawn before.
const drawnAt = new Map<number, number>();
const visible = new Set<number>();

const width = computed(() => Math.round(BASE_WIDTH * props.zoom));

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
  else {
    // No IntersectionObserver: draw everything.
    draw(n);
  }
}

onMounted(() => {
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
});
onUnmounted(() => observer?.disconnect());

watch(width, () => {
  for (const n of observer ? visible : canvases.keys()) {
    draw(n);
  }
});
</script>

<template>
  <div class="vk-doc" role="document">
    <div v-for="n in pageCount" :key="n" class="vk-doc-page" data-viewer-page :aria-label="t('vkParts.viewer.page', { n })">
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
