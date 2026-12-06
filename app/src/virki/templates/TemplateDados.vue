<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { VkDataSet, VkToolConfig } from '../kit/define-vk-tool';
import { missingCapabilities } from '../kit/engines';
import { optionDefaults } from './option-defaults';
import ActionRow from './parts/ActionRow.vue';
import AdvancedPanel from './parts/AdvancedPanel.vue';
import DataTable from './parts/DataTable.vue';
import DropZone from './parts/DropZone.vue';
import OptionsForm from './parts/OptionsForm.vue';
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

async function onFiles(files: File[]) {
  file.value = files[0];
  loadError.value = '';
  loaded.value = false;
  try {
    const data: VkDataSet = await props.config.data!.load(files[0]);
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

const rowsSignature = () => JSON.stringify(rows.value);
// `dirty` needs the job, and the job's leave-page guard needs `dirty`: the job is handed over after it exists.
const jobRef = shallowRef<{ ok: { value: boolean }; stale: { value: boolean } } | null>(null);
const dirty = computed(() => {
  const j = jobRef.value;
  if (j?.ok.value) {
    return j.stale.value;
  }
  return loaded.value && rowsSignature() !== original.value;
});
const signature = () => JSON.stringify([rowsSignature(), file.value?.name, Object.entries(values.value).map(([k, v]) => [k, v instanceof File ? v.name : v])]);
const job = useSingleJob({
  config: props.config,
  values,
  input: () => (loaded.value && file.value ? { id: 'dados', file: file.value, dataset: { columns: [...columns.value], rows: rows.value.map((r) => [...r]) } } : null),
  signature,
  extraWarning: () => dirty.value,
});

jobRef.value = job;
const missing = computed(() => missingCapabilities(props.config.capabilities ?? []));

const failure = computed(() => {
  if (loadError.value) {
    return { what: t('vkParts.data.unreadableWhat'), todo: t('vkParts.data.unreadableTodo'), details: loadError.value };
  }
  const r = job.result.value;
  if (r?.status !== 'error') {
    return null;
  }
  const code = r.error?.code ?? 'falha';
  const known = te(`${base}.errors.${code}.what`);
  return { what: known ? tool(`errors.${code}.what`) : t('vkParts.error.what'), todo: known ? tool(`errors.${code}.todo`) : t('vkParts.error.todo'), details: r.error?.details === undefined ? code : String(r.error.details) };
});
</script>

<template>
  <ToolPanel :title="tool('title')" :description="tool('description')" :icon="config.icon">
    <DropZone :big="!file" :accept="config.accept" :limits="config.limits" :multiple="false" @files="onFiles" />
    <WhyBox v-if="missing.length" :what="t('vkParts.capability.what', { list: missing.join(', ') })" :todo="t('vkParts.capability.todo')" role="alert" tone="warn" />
    <WhyBox v-if="failure" :what="failure.what" :todo="failure.todo" :details="failure.details" role="alert" tone="warn" />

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
  </ToolPanel>
</template>

<style scoped>
.vk-dirty-row {
  min-height: 20px;
}

.vk-dirty {
  font-size: 13px;
  color: var(--vk-warn);
}
</style>
