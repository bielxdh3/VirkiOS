<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import X from '~icons/tabler/x';
import type { VkToolConfig } from '../kit/define-vk-tool';
import { useToasts } from '../kit/toasts';
import { optionDefaults } from './option-defaults';
import ActionRow from './parts/ActionRow.vue';
import AdvancedPanel from './parts/AdvancedPanel.vue';
import DropZone from './parts/DropZone.vue';
import OptionsForm from './parts/OptionsForm.vue';
import SortableList from './parts/SortableList.vue';
import ToolPanel from './parts/ToolPanel.vue';
import WhyBox from './parts/WhyBox.vue';
import { formatBytes } from './parts/format';
import { useSingleJob } from './use-single-job';

const props = defineProps<{ config: VkToolConfig }>();
const { t, te, locale } = useI18n();
const { undoToast } = useToasts();
const base = `tools.${props.config.id}`;
const tool = (key: string) => t(`${base}.${key}`);

const values = ref<Record<string, unknown>>(optionDefaults(props.config));
interface Entry { id: string; file: File }
const entries = ref<Entry[]>([]);
let counter = 0;
const MIN_FILES = 2;

const sorted = computed(() => entries.value.map((e) => ({ id: e.id, label: e.file.name, hint: formatBytes(e.file.size, locale.value) })));
function onSorted(next: { id: string }[]) {
  const byId = new Map(entries.value.map((e) => [e.id, e]));
  entries.value = next.map((i) => byId.get(i.id)!);
}
function onFiles(files: File[]) {
  entries.value = [...entries.value, ...files.map((file) => ({ id: `j${++counter}`, file }))];
}
function remove(id: string) {
  const index = entries.value.findIndex((e) => e.id === id);
  if (index < 0) {
    return;
  }
  const [entry] = entries.value.splice(index, 1);
  undoToast({
    label: t('vkParts.file.removed', { name: entry.file.name }),
    onUndo: () => {
      if (!entries.value.some((e) => e.id === entry.id)) {
        entries.value.splice(Math.min(index, entries.value.length), 0, entry);
      }
    },
  });
}

const signature = () => JSON.stringify([entries.value.map((e) => `${e.id}:${e.file.name}:${e.file.size}`), Object.entries(values.value).map(([k, v]) => [k, v instanceof File ? v.name : v])]);
const job = useSingleJob({
  config: props.config,
  values,
  input: () => (entries.value.length >= MIN_FILES ? { id: 'juntar', files: entries.value.map((e) => e.file) } : null),
  signature,
});

const failure = computed(() => {
  const r = job.result.value;
  if (r?.status !== 'error') {
    return null;
  }
  const code = r.error?.code ?? 'falha';
  const known = te(`${base}.errors.${code}.what`);
  return { what: known ? tool(`errors.${code}.what`) : t('vkParts.error.what'), todo: known ? tool(`errors.${code}.todo`) : t('vkParts.error.todo'), details: r.error?.details === undefined ? code : String(r.error.details) };
});
const enough = computed(() => entries.value.length >= MIN_FILES);
</script>

<template>
  <ToolPanel :title="tool('title')" :description="tool('description')" :icon="config.icon">
    <DropZone :big="entries.length === 0" :accept="config.accept" :limits="config.limits" @files="onFiles" />
    <SortableList v-if="entries.length" :items="sorted" :label="t('vkParts.juntar.list')" @update:items="onSorted">
      <template #actions="{ item }">
        <button type="button" class="vk-remove" data-test="remove" :aria-label="t('vkParts.file.removeNamed', { name: item.label })" :title="t('vkParts.file.remove')" @click="remove(item.id)"><X aria-hidden="true" /></button>
      </template>
    </SortableList>

    <OptionsForm v-if="config.options.length" v-model="values" :tool-id="config.id" :options="config.options" />
    <AdvancedPanel v-if="config.advanced?.length" v-model="values" :tool-id="config.id" :groups="config.advanced" />

    <WhyBox v-if="failure" :what="failure.what" :todo="failure.todo" :details="failure.details" role="alert" tone="warn" />

    <ActionRow
      :action="tool('action')"
      :running="tool('running')"
      :kind="tool('kind')"
      :files="entries.length"
      :idle-hint="t('vkParts.juntar.needTwo')"
      :pending="enough && (!job.ok.value) ? 1 : 0"
      :done="job.ok.value ? 1 : 0"
      :failed="job.failed.value ? 1 : 0"
      :stale="job.stale.value"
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
.vk-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  font-size: 17px;
  color: var(--vk-text-2);
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
}

.vk-remove:hover {
  color: var(--vk-text);
  background: var(--vk-surface-active);
}

.vk-remove:focus-visible {
  outline: 2px solid var(--vk-brand);
  outline-offset: 1px;
}

@media (max-width: 640px) {
  .vk-remove {
    width: 44px;
    height: 44px;
  }
}
</style>
