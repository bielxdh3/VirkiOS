<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { VkInput, VkOption, VkToolConfig } from '../kit/define-vk-tool';
import { missingCapabilities } from '../kit/engines';
import { createJobRunner } from '../kit/job-runner';
import type { JobItem } from '../kit/job-runner';
import { downloadBlob, zipBlobs } from './download';
import ActionRow from './parts/ActionRow.vue';
import AdvancedPanel from './parts/AdvancedPanel.vue';
import DropZone from './parts/DropZone.vue';
import EngineLoader from './parts/EngineLoader.vue';
import FileList from './parts/FileList.vue';
import { formatBytes } from './parts/format';
import OptionsForm from './parts/OptionsForm.vue';
import ToolPanel from './parts/ToolPanel.vue';
import type { VkFileItem } from './parts/types';
import WhyBox from './parts/WhyBox.vue';

const props = defineProps<{ config: VkToolConfig }>();
const { t, te, locale } = useI18n();
const base = `tools.${props.config.id}`;
const tool = (key: string) => t(`${base}.${key}`);

// ---- options (main and advanced share one object) ----
const defaultFor = (o: VkOption): unknown => {
  if (o.default !== undefined) {
    return o.default;
  }
  if ('values' in o) {
    return o.values[0];
  }
  return o.kind === 'toggle' || o.kind === 'checkbox' ? false : o.kind === 'range' ? o.min : '';
};
const allOptions = [...props.config.options, ...(props.config.advanced ?? []).flatMap((g) => g.options)];
const values = ref<Record<string, unknown>>(Object.fromEntries(allOptions.map((o) => [o.key, defaultFor(o)])));
const signature = computed(() => JSON.stringify(Object.entries(values.value).map(([k, v]) => [k, v instanceof File ? `${v.name}:${v.size}` : v])));

// ---- files ----
interface Entry { id: string; seq: number; name: string; size: number }
const entries = ref<Entry[]>([]);
const inputs = new Map<string, VkInput>();
const passwords = new Map<string, string>();
const removed = new Map<string, JobItem<VkInput>>();
let counter = 0;

const runner = createJobRunner<VkInput>({
  concurrency: 2,
  run: ({ id, input }, ctx) => props.config.run({ ...input, password: passwords.get(id) }, { ...values.value }, ctx),
});
watch(signature, (sig) => runner.setSignature(sig), { immediate: true, flush: 'sync' });

const job = (id: string) => runner.items.value.find((i) => i.id === id);

function toItem(e: Entry): VkFileItem {
  const j = job(e.id);
  const item: VkFileItem = { id: e.id, seq: e.seq, name: e.name, size: e.size, status: 'pending' };
  if (!j) {
    return item;
  }
  item.stale = j.stale;
  if (j.status === 'running') {
    return { ...item, status: 'running', progress: j.progress };
  }
  const r = j.result;
  if (j.status === 'error') {
    const code = r?.error?.code ?? 'falha';
    const known = te(`${base}.errors.${code}.what`);
    return {
      ...item,
      status: 'error',
      why: { what: known ? tool(`errors.${code}.what`) : t('vkParts.error.what'), todo: known ? tool(`errors.${code}.todo`) : t('vkParts.error.todo'), details: r?.error?.details === undefined ? code : String(r.error.details) },
    };
  }
  if (j.status === 'done' && r) {
    if (r.status === 'locked') {
      return { ...item, status: 'locked', wrongPassword: r.error?.code === 'wrong-password' };
    }
    if (r.status === 'same') {
      return { ...item, status: 'same' };
    }
    return { ...item, status: 'done', sizeAfter: r.bytesAfter ?? r.blob?.size };
  }
  return item;
}
const items = computed(() => entries.value.map(toItem));

function onFiles(files: File[]) {
  for (const file of files) {
    const id = `f${++counter}`;
    const input: VkInput = { id, file };
    inputs.set(id, input);
    entries.value.push({ id, seq: counter, name: file.name, size: file.size });
    runner.add([{ id, input }]);
  }
}

// FileList reports every change of the list: a removal (kept aside with its result for undo) or a restore.
function onItems(next: VkFileItem[]) {
  const nextIds = new Set(next.map((i) => i.id));
  for (const e of entries.value) {
    if (!nextIds.has(e.id)) {
      const j = job(e.id);
      if (j) {
        removed.set(e.id, { ...j });
      }
      runner.remove(e.id);
    }
  }
  const known = new Map(entries.value.map((e) => [e.id, e]));
  entries.value = next.flatMap((i) => {
    const e = known.get(i.id) ?? { id: i.id, seq: i.seq, name: i.name, size: i.size };
    if (!known.has(i.id)) {
      const snapshot = removed.get(i.id);
      if (snapshot) {
        runner.restore(snapshot);
        removed.delete(i.id);
      }
    }
    return [e];
  });
}

// ---- running ----
const busy = ref(false);
const runTotal = ref(0);
const engineOpen = ref(false);
const unfinished = computed(() => runner.items.value.filter((i) => i.status === 'pending' || i.status === 'running').length);
const current = computed(() => Math.min(runTotal.value, runTotal.value - unfinished.value + 1));

async function execute(ids?: string[]) {
  busy.value = true;
  try {
    await runner.runFrom(ids);
  }
  finally {
    busy.value = false;
  }
}
function start() {
  if (busy.value) {
    return;
  }
  runner.refreshStale();
  runTotal.value = runner.items.value.filter((i) => i.status === 'pending').length;
  if (props.config.engine) {
    engineOpen.value = true;
    return;
  }
  execute();
}
function onEngineReady() {
  engineOpen.value = false;
  execute();
}
function cancel() {
  runner.cancel();
}
function unlock({ id, password }: { id: string; password: string }) {
  passwords.set(id, password);
  runner.reset(id);
  runTotal.value = 1;
  execute([id]);
}

// ---- counts for the action row ----
const resultOf = (i: JobItem<VkInput>) => i.result?.status;
const list = computed(() => runner.items.value);
const pending = computed(() => list.value.filter((i) => i.status === 'pending').length);
const ready = computed(() => list.value.filter((i) => i.status === 'done' && (resultOf(i) === 'ok' || resultOf(i) === 'same')));
const failed = computed(() => list.value.filter((i) => i.status === 'error').length);
const locked = computed(() => list.value.filter((i) => i.status === 'done' && resultOf(i) === 'locked').length);
const stale = computed(() => ready.value.some((i) => i.stale));
const estimate = computed(() => {
  const pend = list.value.filter((i) => i.status === 'pending');
  if (!props.config.estimate || pend.length === 0) {
    return undefined;
  }
  const opts = { ...values.value };
  const from = pend.reduce((n, i) => n + (i.input.file?.size ?? 0), 0);
  const to = pend.reduce((n, i) => n + props.config.estimate!(i.input, opts), 0);
  return t('vkParts.action.estimate', { from: formatBytes(from, locale.value), to: formatBytes(to, locale.value) });
});

// ---- download ----
const downloaded = ref(new Set<string>());
function blobOf(i: JobItem<VkInput>): { name: string; blob: Blob } | null {
  const r = i.result;
  const blob = r?.blob ?? (r?.status === 'same' ? i.input.file : undefined);
  return blob ? { name: r?.name ?? i.input.file?.name ?? 'resultado', blob } : null;
}
function save(i: JobItem<VkInput>) {
  const b = blobOf(i);
  if (b) {
    downloadBlob(b.blob, b.name);
    downloaded.value = new Set(downloaded.value).add(i.id);
  }
}
const downloadOne = () => ready.value[0] && save(ready.value[0]);
const downloadRow = (id: string) => {
  const i = job(id);
  if (i) {
    save(i);
  }
};
function downloadAll() {
  // Separate downloads, one after another (browsers drop a burst of them).
  ready.value.forEach((i, n) => setTimeout(() => save(i), n * 300));
}
async function downloadZip() {
  const files = ready.value.map(blobOf).filter((b): b is { name: string; blob: Blob } => b !== null);
  downloadBlob(await zipBlobs(files), `${props.config.id}.zip`);
  downloaded.value = new Set([...downloaded.value, ...ready.value.map((i) => i.id)]);
}

// ---- leaving the page ----
const needsWarning = computed(() => busy.value || ready.value.some((i) => !downloaded.value.has(i.id)));
const warn = (event: BeforeUnloadEvent) => {
  event.preventDefault();
  event.returnValue = '';
};
watch(needsWarning, (on) => (on ? window.addEventListener('beforeunload', warn) : window.removeEventListener('beforeunload', warn)), { immediate: true, flush: 'sync' });
onUnmounted(() => window.removeEventListener('beforeunload', warn));

// ---- preview of the first result ----
const previewUrl = ref('');
const firstBlob = computed(() => (props.config.preview ? ready.value.map(blobOf).find((b) => b)?.blob : undefined));
watch(firstBlob, (blob) => {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value);
  }
  previewUrl.value = blob ? URL.createObjectURL(blob) : '';
}, { immediate: true });
onUnmounted(() => previewUrl.value && URL.revokeObjectURL(previewUrl.value));

// ---- drop zone size ----
const ghosts = ref(0);
const big = computed(() => entries.value.length === 0 && ghosts.value === 0);

const missing = computed(() => missingCapabilities(props.config.capabilities ?? []));
</script>

<template>
  <ToolPanel :title="tool('title')" :description="tool('description')" :icon="config.icon">
    <WhyBox v-if="missing.length" :what="t('vkParts.capability.what', { list: missing.join(', ') })" :todo="t('vkParts.capability.todo')" role="alert" tone="warn" />
    <EngineLoader v-if="engineOpen && config.engine" :engine="config.engine" @ready="onEngineReady" @cancel="engineOpen = false" />

    <DropZone :big="big" :accept="config.accept" :limits="config.limits" :multiple="config.limits?.maxFiles !== 1" @files="onFiles" />
    <FileList :items="items" @update:items="onItems" @download="downloadRow" @unlock="unlock" @ghosts="ghosts = $event" />

    <div v-if="previewUrl" class="vk-preview" data-test="preview">
      <img v-if="config.preview === 'image'" :src="previewUrl" :alt="tool('title')">
      <audio v-else-if="config.preview === 'audio'" :src="previewUrl" controls />
      <video v-else-if="config.preview === 'video'" :src="previewUrl" controls />
      <iframe v-else :src="previewUrl" :title="tool('title')" />
    </div>

    <OptionsForm v-if="config.options.length" v-model="values" :tool-id="config.id" :options="config.options" />
    <AdvancedPanel v-if="config.advanced?.length" v-model="values" :tool-id="config.id" :groups="config.advanced" />

    <ActionRow
      :action="tool('action')"
      :running="tool('running')"
      :kind="tool('kind')"
      :files="entries.length"
      :pending="pending"
      :done="ready.length"
      :failed="failed"
      :locked="locked"
      :stale="stale"
      :busy="busy"
      :current="current"
      :total="runTotal"
      :estimate="estimate"
      @run="start"
      @cancel="cancel"
      @download-one="downloadOne"
      @download-all="downloadAll"
      @download-zip="downloadZip"
    />
  </ToolPanel>
</template>

<style scoped>
.vk-preview {
  display: flex;
  justify-content: center;
  padding: 12px;
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius);
}

.vk-preview img,
.vk-preview video,
.vk-preview iframe {
  max-width: 100%;
  max-height: 420px;
  border: 0;
  border-radius: 8px;
}

.vk-preview iframe {
  width: 100%;
  height: 420px;
}

.vk-preview audio {
  width: 100%;
}
</style>
