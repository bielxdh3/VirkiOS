<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { VkDataSet, VkToolConfig } from '../kit/define-vk-tool';
import { useExplain } from './explain-error';
import { optionDefaults } from './option-defaults';
import { useCapabilities } from './use-capabilities';
import ActionRow from './parts/ActionRow.vue';
import CapabilityNotice from './parts/CapabilityNotice.vue';
import AdvancedPanel from './parts/AdvancedPanel.vue';
import DataTable from './parts/DataTable.vue';
import DropZone from './parts/DropZone.vue';
import OptionsForm from './parts/OptionsForm.vue';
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
const columns = ref<string[]>([]);
const rows = ref<string[][]>([]);
const loaded = ref(false);
const loadError = ref('');
const original = ref('');

// The leave-page guard of the job asks whether there are unsaved edits; `dirty` itself needs the job, so it is plugged in below.
const guard = { dirty: () => false };
const rowsSignature = () => JSON.stringify(rows.value);
const signature = () => JSON.stringify([rowsSignature(), file.value?.name, Object.entries(values.value).map(([k, v]) => [k, v instanceof File ? v.name : v])]);
const job = useSingleJob({
  config: props.config,
  values,
  input: () => (loaded.value && file.value ? { id: 'dados', file: file.value, dataset: { columns: [...columns.value], rows: rows.value.map((r) => [...r]) } } : null),
  signature,
  extraWarning: () => guard.dirty(),
});

// Unsaved = the table differs from what was last saved (or, before any save, from what was loaded).
const dirty = computed(() => (job.ok.value ? job.stale.value : loaded.value && rowsSignature() !== original.value));
guard.dirty = () => dirty.value;
const { missing } = useCapabilities(props.config);

// A new file while there are unsaved edits is asked about first; the edited table stays until the answer.
const pendingFile = ref<File | null>(null);
function onFiles(files: File[]) {
  if (loaded.value && dirty.value) {
    pendingFile.value = files[0];
    return;
  }
  open(files[0]);
}
function discardAndOpen() {
  const next = pendingFile.value;
  pendingFile.value = null;
  if (next) {
    open(next);
  }
}

async function open(next: File) {
  job.reset();
  file.value = next;
  loadError.value = '';
  loaded.value = false;
  try {
    const data: VkDataSet = await props.config.data!.load(next);
    columns.value = data.columns;
    rows.value = data.rows;
    original.value = JSON.stringify(data.rows);
    loaded.value = true;
  }
  catch (error) {
    columns.value = [];
    rows.value = [];
    loadError.value = error instanceof Error ? error.message : String(error);
  }
}

const explain = useExplain(props.config.id);
const failure = computed(() => {
  if (loadError.value) {
    return { what: t('vkParts.data.unreadableWhat'), todo: t('vkParts.data.unreadableTodo'), details: loadError.value };
  }
  return explain(job.result.value);
});
</script>

<template>
  <ToolPanel :title="tool('title')" :description="tool('description')" :icon="config.icon">
    <DropZone :big="!file" :accept="config.accept" :limits="config.limits" :multiple="false" @files="onFiles" />
    <div v-if="pendingFile" class="vk-discard" data-test="discard-ask" role="alertdialog" aria-labelledby="vk-discard-title">
      <b id="vk-discard-title">{{ t('vkParts.data.discardTitle', { name: pendingFile.name }) }}</b>
      <span>{{ t('vkParts.data.discardText') }}</span>
      <span class="vk-discard-acts">
        <n-button type="primary" data-test="discard-keep" @click="pendingFile = null">{{ t('vkParts.data.keep') }}</n-button>
        <n-button data-test="discard-yes" @click="discardAndOpen">{{ t('vkParts.data.discard') }}</n-button>
      </span>
    </div>
    <CapabilityNotice :missing="missing" />
    <WhyBox v-if="failure" :what="failure.what" :todo="failure.todo" :details="failure.details" tone="warn" />

    <template v-if="loaded">
      <div class="vk-dirty-row" aria-live="polite">
        <span v-if="dirty" class="vk-dirty" data-test="dirty">{{ t('vkParts.data.dirty') }}</span>
      </div>
      <DataTable v-model:rows="rows" :columns="columns" />
    </template>

    <OptionsForm v-if="config.options.length" v-model="values" :tool-id="config.id" :options="config.options" />
    <AdvancedPanel v-if="config.advanced?.length" v-model="values" :tool-id="config.id" :groups="config.advanced" />

    <ActionRow
      :action="tool('action')"
      :running="tool('running')"
      :kind="tool('kind')"
      :files="loaded ? 1 : 0"
      :pending="loaded && !job.ok.value ? 1 : 0"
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
.vk-discard {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  font-size: 13px;
  background: var(--vk-surface);
  border: 1px solid color-mix(in srgb, var(--vk-warn) 45%, transparent);
  border-radius: var(--vk-radius);
}

.vk-discard-acts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.vk-discard-acts :deep(.n-button) {
  min-height: 44px;
}

.vk-dirty-row {
  min-height: 20px;
}

.vk-dirty {
  font-size: 13px;
  color: var(--vk-warn);
}
</style>
