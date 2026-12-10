<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import X from '~icons/tabler/x';
import type { VkToolConfig } from '../kit/define-vk-tool';
import { useToasts } from '../kit/toasts';
import { focusAfterRemoval } from '../kit/keep-focus';
import { useExplain } from './explain-error';
import { optionDefaults } from './option-defaults';
import { useCapabilities } from './use-capabilities';
import ActionRow from './parts/ActionRow.vue';
import CapabilityNotice from './parts/CapabilityNotice.vue';
import AdvancedPanel from './parts/AdvancedPanel.vue';
import DropZone from './parts/DropZone.vue';
import EngineLoader from './parts/EngineLoader.vue';
import OptionsForm from './parts/OptionsForm.vue';
import ResultPreview from './parts/ResultPreview.vue';
import SortableList from './parts/SortableList.vue';
import ResultText from './parts/ResultText.vue';
import RunStatus from './parts/RunStatus.vue';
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
// A removed file stays in `all` (hidden) until its undo toast has really gone, so it can return to its exact slot
// whatever order several removals are undone in.
interface Entry { id: string; file: File; hidden?: boolean; gen?: number }
const all = ref<Entry[]>([]);
const entries = computed(() => all.value.filter((e) => !e.hidden));
let counter = 0;
const MIN_FILES = 2;

const sorted = computed(() => entries.value.map((e) => ({ id: e.id, label: e.file.name, hint: formatBytes(e.file.size, locale.value) })));
function onSorted(next: { id: string }[]) {
  const byId = new Map(all.value.map((e) => [e.id, e]));
  const full = next.map((i) => byId.get(i.id)!);
  // Hidden files keep their absolute slot while the visible ones are moved around.
  all.value.forEach((e, index) => {
    if (e.hidden) {
      full.splice(Math.min(index, full.length), 0, e);
    }
  });
  all.value = full;
}
function onFiles(files: File[]) {
  all.value = [...all.value, ...files.map((file) => ({ id: `j${++counter}`, file }))];
}
const list = ref<InstanceType<typeof SortableList>>();
function remove(id: string) {
  const entry = all.value.find((e) => e.id === id && !e.hidden);
  if (!entry) {
    return;
  }
  const index = entries.value.indexOf(entry);
  entry.hidden = true;
  focusAfterRemoval(list.value?.$el, '[data-test="remove"]', index);
  // Each removal has its own number: a toast of an earlier removal must not free an entry that was removed again.
  const gen = (entry.gen = (entry.gen ?? 0) + 1);
  undoToast({
    label: t('vkParts.file.removed', { name: entry.file.name }),
    onUndo: () => {
      entry.hidden = false;
    },
    onClose: () => {
      if (entry.hidden && entry.gen === gen) {
        all.value = all.value.filter((e) => e !== entry);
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

const explain = useExplain(props.config.id);
const failure = computed(() => explain(job.result.value));
const enough = computed(() => entries.value.length >= MIN_FILES);
const { missing } = useCapabilities(props.config);

const engineOpen = ref(false);
// What the screen reader hears while the engine downloads.
const engineNote = ref('');
const engineKey = ref(0);
function start() {
  if (!props.config.engine) {
    job.run();
    return;
  }
  // A new key restarts the loader, so pressing run again retries a failed download.
  engineKey.value++;
  engineOpen.value = true;
}
function onEngineCancel() {
  engineOpen.value = false;
  engineNote.value = '';
}
function onEngineReady() {
  onEngineCancel();
  job.run();
}
</script>

<template>
  <ToolPanel :title="tool('title')" :description="tool('description')" :icon="config.icon">
    <EngineLoader v-if="engineOpen && config.engine" :key="engineKey" :engine="config.engine" @download="engineNote = $event" @fail="engineNote = ''" @ready="onEngineReady" @cancel="onEngineCancel" />
    <DropZone :big="entries.length === 0" :accept="config.accept" :limits="config.limits" @files="onFiles" />
    <SortableList v-if="entries.length" ref="list" :items="sorted" :label="t('vkParts.juntar.list')" @update:items="onSorted">
      <template #actions="{ item }">
        <button type="button" class="vk-remove" data-test="remove" :aria-label="t('vkParts.file.removeNamed', { name: item.label })" :title="t('vkParts.file.remove')" @click="remove(item.id)"><X aria-hidden="true" /></button>
      </template>
    </SortableList>
    <ResultPreview v-if="config.preview" :kind="config.preview" :blob="job.result.value?.blob" :stale="job.stale.value" :title="tool('title')" />

    <OptionsForm v-if="config.options.length" v-model="values" :tool-id="config.id" :options="config.options" />
    <AdvancedPanel v-if="config.advanced?.length" v-model="values" :tool-id="config.id" :groups="config.advanced" />

    <ResultText v-if="job.result.value?.text" :text="job.result.value.text" :label="te(`${base}.output.label`) ? tool('output.label') : t('vkParts.text.output')" :stale="job.stale.value" />
    <CapabilityNotice :missing="missing" />
    <WhyBox v-if="failure" :what="failure.what" :todo="failure.todo" :details="failure.details" tone="warn" />

    <ActionRow
      :action="tool('action')"
      :running="tool('running')"
      :kind="tool('kind')"
      :add-hint="te(`${base}.addFile`) ? tool('addFile') : undefined"
      :files="entries.length"
      :idle-hint="t('vkParts.juntar.needTwo')"
      :pending="enough && (!job.ok.value) ? 1 : 0"
      :done="job.ok.value ? 1 : 0"
      :failed="job.failed.value ? 1 : 0"
      :stale="job.stale.value"
      :blocked="!enough || missing.length > 0"
      :busy="job.busy.value"
      :current="1"
      :total="1"
      @run="start"
      @cancel="job.cancel"
      @download-one="job.save"
    />
    <RunStatus :busy="job.busy.value" :loading="engineNote" :done="job.ok.value && !job.stale.value" :error="failure" />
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
