<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { VkToolConfig } from '../kit/define-vk-tool';
import { useExplain } from './explain-error';
import { optionDefaults } from './option-defaults';
import { useCapabilities } from './use-capabilities';
import ActionRow from './parts/ActionRow.vue';
import CapabilityNotice from './parts/CapabilityNotice.vue';
import AdvancedPanel from './parts/AdvancedPanel.vue';
import DropZone from './parts/DropZone.vue';
import OptionsForm from './parts/OptionsForm.vue';
import PageGrid from './parts/PageGrid.vue';
import { formatPageRange, parsePageRange } from './parts/page-range';
import { openPdf } from './parts/pdf-thumbs';
import type { OpenPdf } from './parts/pdf-thumbs';
import RunStatus from './parts/RunStatus.vue';
import ToolPanel from './parts/ToolPanel.vue';
import WhyBox from './parts/WhyBox.vue';
import { useSingleJob } from './use-single-job';

const props = defineProps<{ config: VkToolConfig }>();
const { t, te } = useI18n();
const base = `tools.${props.config.id}`;
const tool = (key: string) => t(`${base}.${key}`);

const values = ref<Record<string, unknown>>(optionDefaults(props.config));
const file = ref<File | null>(null);
const pdf = shallowRef<OpenPdf | null>(null);
const pages = ref<{ number: number; rotation: number; deleted?: boolean }[]>([]);
// Pages that are not (hidden-)deleted: what the user sees and what the tool gets.
const shown = computed(() => pages.value.filter((p) => !p.deleted));
const selected = ref<number[]>([]);
const rangeText = ref('');
const loadError = ref('');
const passwordNeeded = ref(false);
const total = ref(0);
// A new document gets a new grid, so no thumbnail of the old one can stay on screen.
const docKey = ref(0);

async function onFiles(files: File[]) {
  pdf.value?.destroy();
  file.value = files[0];
  loadError.value = '';
  passwordNeeded.value = false;
  try {
    const doc = await openPdf(files[0]);
    pdf.value = doc;
    docKey.value++;
    total.value = doc.numPages;
    pages.value = Array.from({ length: doc.numPages }, (_, i) => ({ number: i + 1, rotation: 0 }));
    selected.value = [];
    rangeText.value = '';
  }
  catch (error) {
    pdf.value = null;
    pages.value = [];
    passwordNeeded.value = error instanceof Error && error.name === 'PasswordException';
    loadError.value = error instanceof Error ? error.message : String(error);
  }
}
onUnmounted(() => pdf.value?.destroy());

// Cells -> field: the field always shows the ticked pages. Field -> cells: valid parts are applied, wrong parts are explained.
const invalid = ref<string[]>([]);
function onSelected(next: number[]) {
  selected.value = next;
  rangeText.value = formatPageRange(next);
  invalid.value = [];
}
function onRange(text: string) {
  rangeText.value = text;
  const parsed = parsePageRange(text, total.value);
  invalid.value = parsed.invalid;
  selected.value = parsed.pages.filter((n) => shown.value.some((p) => p.number === n));
}

const { missing } = useCapabilities(props.config);
const render = (n: number, canvas: HTMLCanvasElement) => (pdf.value ? pdf.value.renderPage(n, canvas, 240) : Promise.resolve());

const signature = () => JSON.stringify([file.value?.name, file.value?.size, shown.value.map((p) => [p.number, p.rotation]), selected.value, Object.entries(values.value).map(([k, v]) => [k, v instanceof File ? v.name : v])]);
const job = useSingleJob({
  config: props.config,
  values,
  input: () => (file.value && shown.value.length ? { id: 'paginas', file: file.value, pages: shown.value.map((p) => ({ number: p.number, rotation: p.rotation })), selected: [...selected.value] } : null),
  signature,
});

const explain = useExplain(props.config.id);
const failure = computed(() => {
  if (passwordNeeded.value) {
    return { what: t('vkParts.locked.what'), todo: t('vkParts.pages.unlockFirst'), details: undefined };
  }
  if (loadError.value) {
    return { what: t('vkParts.error.what'), todo: t('vkParts.error.todo'), details: loadError.value };
  }
  return explain(job.result.value);
});
</script>

<template>
  <ToolPanel :title="tool('title')" :description="tool('description')" :icon="config.icon">
    <DropZone :big="!file" :accept="config.accept" :limits="config.limits" :multiple="false" @files="onFiles" />
    <CapabilityNotice :missing="missing" />
    <WhyBox v-if="failure" :what="failure.what" :todo="failure.todo" :details="failure.details" tone="warn" />

    <template v-if="shown.length">
      <div class="vk-range" data-test="range">
        <div class="vk-range-label">{{ t('vkParts.pages.range') }}</div>
        <n-input :value="rangeText" :placeholder="t('vkParts.pages.rangePlaceholder')" :input-props="{ 'aria-label': t('vkParts.pages.range'), 'aria-invalid': invalid.length ? 'true' : undefined }" :status="invalid.length ? 'warning' : undefined" @update:value="onRange" />
        <div v-if="invalid.length" class="vk-range-error" data-test="range-error" role="alert">{{ t('vkParts.pages.invalid', { list: invalid.join(', '), total }) }}</div>
        <div v-else class="vk-range-hint">{{ t('vkParts.pages.rangeHint', { n: selected.length, total: shown.length }) }}</div>
      </div>
      <PageGrid :key="docKey" v-model:pages="pages" :selected="selected" :render="render" @update:selected="onSelected" />
    </template>

    <OptionsForm v-if="config.options.length" v-model="values" :tool-id="config.id" :options="config.options" />
    <AdvancedPanel v-if="config.advanced?.length" v-model="values" :tool-id="config.id" :groups="config.advanced" />

    <ActionRow
      :action="tool('action')"
      :running="tool('running')"
      :kind="tool('kind')"
      :files="shown.length ? 1 : 0"
      :pending="shown.length && !job.ok.value ? 1 : 0"
      :done="job.ok.value ? 1 : 0"
      :failed="job.failed.value ? 1 : 0"
      :stale="job.stale.value"
      :blocked="missing.length > 0"
      :busy="job.busy.value"
      :current="1"
      :total="1"
      @run="job.run"
      @cancel="job.cancel"
      @download-one="job.save"
    />
    <RunStatus :busy="job.busy.value" :done="job.ok.value && !job.stale.value" :error="failure" />
  </ToolPanel>
</template>

<style scoped>
.vk-range {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vk-range-label {
  font-size: 12.5px;
  color: var(--vk-text-2);
}

.vk-range-hint {
  font-size: 12px;
  color: var(--vk-text-2);
}

.vk-range-error {
  font-size: 12px;
  color: var(--vk-warn);
}

@media (max-width: 640px) {
  .vk-range :deep(.n-input) {
    min-height: 44px;
  }
}
</style>
