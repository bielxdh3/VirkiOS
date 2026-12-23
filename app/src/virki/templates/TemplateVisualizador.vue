<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import Minus from '~icons/tabler/minus';
import Plus from '~icons/tabler/plus';
import type { VkToolConfig, VkViewerMode } from '../kit/define-vk-tool';
import { useToasts } from '../kit/toasts';
import DocViewer from './parts/DocViewer.vue';
import CapabilityNotice from './parts/CapabilityNotice.vue';
import DropZone from './parts/DropZone.vue';
import { openPdf } from './parts/pdf-thumbs';
import type { OpenPdf } from './parts/pdf-thumbs';
import RunStatus from './parts/RunStatus.vue';
import ToolPanel from './parts/ToolPanel.vue';
import { useCapabilities } from './use-capabilities';
import WhyBox from './parts/WhyBox.vue';

const props = defineProps<{ config: VkToolConfig }>();
const { t } = useI18n();
const { notice } = useToasts();
const base = `tools.${props.config.id}`;
const tool = (key: string) => t(`${base}.${key}`);

const file = ref<File | null>(null);
const pdf = shallowRef<OpenPdf | null>(null);
const pageCount = ref(0);
const zoom = ref(1);
const loadError = ref('');
const passwordNeeded = ref(false);
const { missing } = useCapabilities(props.config);
const modeError = ref('');
const loading = ref(false);
const active = ref(new Set<string>());
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2];

async function onFiles(files: File[]) {
  pdf.value?.destroy();
  file.value = files[0];
  loadError.value = '';
  passwordNeeded.value = false;
  modeError.value = '';
  active.value = new Set();
  loading.value = true;
  try {
    const doc = await openPdf(files[0]);
    pdf.value = doc;
    pageCount.value = doc.numPages;
  }
  catch (error) {
    pdf.value = null;
    pageCount.value = 0;
    passwordNeeded.value = error instanceof Error && error.name === 'PasswordException';
    loadError.value = error instanceof Error ? error.message : String(error);
  }
  finally {
    loading.value = false;
  }
}
onUnmounted(() => pdf.value?.destroy());

const render = (n: number, canvas: HTMLCanvasElement, width: number) => (pdf.value ? pdf.value.renderPage(n, canvas, width) : Promise.resolve());

function step(direction: 1 | -1) {
  const i = ZOOMS.indexOf(zoom.value);
  zoom.value = ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, i + direction))];
}

const running = ref(false);
async function runMode(mode: VkViewerMode) {
  // One click at a time: a second one while the first still works is ignored.
  if (!file.value || running.value) {
    return;
  }
  running.value = true;
  const on = mode.toggle ? !active.value.has(mode.id) : false;
  if (mode.toggle) {
    const next = new Set(active.value);
    if (on) {
      next.add(mode.id);
    }
    else {
      next.delete(mode.id);
    }
    active.value = next;
  }
  modeError.value = '';
  try {
    await mode.run({ file: file.value, pageCount: pageCount.value, zoom: zoom.value, active: on, notice: (text) => notice({ text, tone: 'info' }) });
  }
  catch (error) {
    if (mode.toggle) {
      // The mode did not switch on (or off): the button must not pretend it did.
      const back = new Set(active.value);
      if (on) {
        back.delete(mode.id);
      }
      else {
        back.add(mode.id);
      }
      active.value = back;
    }
    modeError.value = error instanceof Error ? error.message : String(error);
  }
  finally {
    running.value = false;
  }
}

const failure = computed(() => {
  if (passwordNeeded.value) {
    return { what: t('vkParts.locked.what'), todo: t('vkParts.pages.unlockFirst'), details: undefined };
  }
  if (loadError.value) {
    return { what: t('vkParts.error.what'), todo: t('vkParts.error.todo'), details: loadError.value };
  }
  if (modeError.value) {
    return { what: t('vkParts.viewer.modeFailedWhat'), todo: t('vkParts.viewer.modeFailedTodo'), details: modeError.value };
  }
  return null;
});
const modes = computed(() => props.config.viewer?.modes ?? []);
</script>

<template>
  <ToolPanel :title="tool('title')" :description="tool('description')" :icon="config.icon">
    <DropZone :big="!file" :accept="config.accept" :limits="config.limits" :multiple="false" @files="onFiles" />
    <CapabilityNotice :missing="missing" />
    <WhyBox v-if="failure" :what="failure.what" :todo="failure.todo" :details="failure.details" tone="warn" />

    <div v-if="pageCount" class="vk-viewer">
      <div class="vk-bar" role="toolbar" :aria-label="t('vkParts.viewer.toolbar')">
        <button type="button" class="vk-bar-btn" data-test="zoom-out" :aria-label="t('vkParts.viewer.zoomOut')" :title="t('vkParts.viewer.zoomOut')" :disabled="zoom <= ZOOMS[0]" @click="step(-1)"><Minus aria-hidden="true" /></button>
        <span class="vk-bar-zoom" aria-live="polite">{{ Math.round(zoom * 100) }}%</span>
        <button type="button" class="vk-bar-btn" data-test="zoom-in" :aria-label="t('vkParts.viewer.zoomIn')" :title="t('vkParts.viewer.zoomIn')" :disabled="zoom >= ZOOMS[ZOOMS.length - 1]" @click="step(1)"><Plus aria-hidden="true" /></button>
        <span class="vk-bar-sep" aria-hidden="true" />
        <button
          v-for="mode in modes"
          :key="mode.id"
          type="button"
          class="vk-bar-btn"
          :class="{ 'vk-bar-on': active.has(mode.id) }"
          :data-mode="mode.id"
          :aria-label="t(`${base}.modes.${mode.id}`)"
          :title="t(`${base}.modes.${mode.id}`)"
          :aria-pressed="mode.toggle ? active.has(mode.id) : undefined"
          @click="runMode(mode)"
        >
          <component :is="mode.icon" aria-hidden="true" />
        </button>
        <span class="vk-bar-count">{{ t('vkParts.viewer.pages', pageCount) }}</span>
      </div>
      <DocViewer :page-count="pageCount" :zoom="zoom" :render="render" />
    </div>
    <RunStatus :busy="loading" :done="pageCount > 0" :error="failure" />
  </ToolPanel>
</template>

<style scoped>
.vk-viewer {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.vk-bar {
  position: sticky;
  top: 76px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: center;
  padding: 8px;
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius);
}

.vk-bar-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  font-size: 18px;
  color: var(--vk-text-2);
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
}

.vk-bar-btn:hover:not(:disabled) {
  color: var(--vk-text);
  background: var(--vk-surface-active);
}

.vk-bar-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.vk-bar-btn:focus-visible {
  outline: 2px solid var(--vk-brand);
  outline-offset: 1px;
}

.vk-bar-on {
  color: var(--vk-brand-text);
  background: color-mix(in srgb, var(--vk-brand) 12%, transparent);
  border-color: var(--vk-brand);
}

.vk-bar-zoom,
.vk-bar-count {
  font-size: 12px;
  color: var(--vk-text-2);
}

.vk-bar-sep {
  width: 24px;
  height: 1px;
  background: var(--vk-border);
}

@media (max-width: 640px) {
  .vk-viewer {
    grid-template-columns: 1fr;
  }

  .vk-bar {
    position: sticky;
    top: 60px;
    z-index: 2;
    flex-flow: row wrap;
    justify-content: center;
  }

  .vk-bar-sep {
    width: 1px;
    height: 24px;
  }

  .vk-bar-btn {
    width: 44px;
    height: 44px;
  }
}
</style>
