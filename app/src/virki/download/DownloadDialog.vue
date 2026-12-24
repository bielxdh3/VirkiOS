<script setup lang="ts">
import { translate as t } from '@/plugins/i18n.plugin';
import { canUseOffline, offlinePaths, saveOffline } from './offline';
import { FileSizeLimitError, packMany, packTool, slugFor } from './pack';
import { type DownloadManifest, type ToolRef, formatSize, loadDownloadManifest, saveBlob, summarize } from './summary';

const props = defineProps<{
  show: boolean;
  title: string;
  tools: ToolRef[];
  /** File name of the zip when more than one tool is packed. */
  zipName: string;
}>();
const emit = defineEmits<{ 'update:show': [value: boolean] }>();

const manifest = ref<DownloadManifest>();
const loadError = ref(false);
const busy = ref<'file' | 'offline' | ''>('');
const progress = ref({ done: 0, total: 1 });
const message = ref<'saved' | 'downloaded' | 'cancelled' | ''>('');
const failure = ref('');
let controller: AbortController | undefined;

const saved = offlinePaths();
const summary = computed(() => (manifest.value ? summarize(manifest.value, props.tools) : undefined));
const percentage = computed(() => Math.min(100, Math.round((progress.value.done / Math.max(1, progress.value.total)) * 100)));
const offlineSupported = canUseOffline();
const allSaved = computed(() => !!summary.value?.native.length && summary.value.native.every((p) => saved.value.includes(p)));

watch(
  () => props.show,
  async (open) => {
    if (!open || manifest.value) {
      return;
    }
    loadError.value = false;
    try {
      manifest.value = await loadDownloadManifest();
    } catch {
      loadError.value = true;
    }
  },
  { immediate: true },
);

async function run(kind: 'file' | 'offline') {
  if (!summary.value || busy.value) {
    return;
  }
  busy.value = kind;
  message.value = '';
  failure.value = '';
  progress.value = { done: 0, total: 1 };
  controller = new AbortController();
  const onProgress = (done: number, total: number) => {
    progress.value = { done, total };
  };
  try {
    if (kind === 'offline') {
      await saveOffline(summary.value.native, onProgress, controller.signal);
      saved.value = [...new Set([...saved.value, ...summary.value.native])];
      message.value = 'saved';
    }
    else {
      const paths = summary.value.packable;
      const blob = paths.length === 1 ? await packTool(paths[0], onProgress, controller.signal) : await packMany(paths, onProgress, controller.signal);
      saveBlob(blob, paths.length === 1 ? `${slugFor(paths[0], new Set())}.html` : props.zipName);
      message.value = 'downloaded';
    }
  }
  catch (error) {
    if ((error as Error).name === 'AbortError') {
      message.value = 'cancelled';
    }
    else if (error instanceof FileSizeLimitError) {
      failure.value = t('virkiDownload.size.tooLarge');
    }
    else {
      failure.value = t('virkiDownload.errors.buildFailed');
    }
  }
  finally {
    busy.value = '';
    controller = undefined;
  }
}

function cancel() {
  controller?.abort();
}

function close() {
  if (!busy.value) {
    emit('update:show', false);
  }
}
</script>

<template>
  <n-modal :show="show" :mask-closable="!busy" @update:show="(v: boolean) => (v ? emit('update:show', true) : close())">
    <n-card :title="title" class="download-dialog" size="medium" :bordered="true" role="dialog" aria-modal="true">
      <p v-if="loadError" class="error" data-test="load-error">{{ t('virkiDownload.dialog.loadError') }}</p>
      <p v-else-if="!summary" class="muted">{{ t('virkiDownload.dialog.loading') }}</p>
      <template v-else>
        <section class="option" data-test="option-offline">
          <div class="option-text">
            <div class="option-title">{{ t('virkiDownload.dialog.offlineButton') }}</div>
            <div class="muted">{{ t('virkiDownload.dialog.offlineDescription') }} {{ t('virkiDownload.dialog.approxSize', { size: formatSize(summary.offlineBytes) }) }}</div>
            <div v-if="!offlineSupported" class="reason" data-test="offline-reason">{{ t('virkiDownload.dialog.offlineUnsupported') }}</div>
          </div>
          <span v-if="allSaved" class="saved" data-test="saved">{{ t('virkiDownload.dialog.saved') }}</span>
          <n-button v-else :disabled="!offlineSupported || !!busy || !summary.native.length" type="primary" data-test="offline-button" @click="run('offline')">
            {{ t('virkiDownload.dialog.offlineButton') }}
          </n-button>
        </section>

        <section class="option" data-test="option-file">
          <div class="option-text">
            <div class="option-title">{{ t('virkiDownload.dialog.fileButton') }}</div>
            <div class="muted">
              {{ t(summary.packable.length > 1 ? 'virkiDownload.dialog.zipDescription' : 'virkiDownload.dialog.htmlDescription') }}
              <template v-if="summary.packable.length">{{ t('virkiDownload.dialog.approxSize', { size: formatSize(summary.fileBytes) }) }}</template>
              <template v-if="summary.packable.length > 1"> {{ t('virkiDownload.size.zipEstimate') }}</template>
            </div>
            <div v-for="item in summary.excludedReasons" :key="item.path" class="reason" data-test="file-reason">{{ item.path }}: {{ item.reason }}</div>
            <div v-if="summary.fileWarning" class="reason" data-test="file-size-warning">{{ t('virkiDownload.size.warning') }}</div>
            <div v-if="summary.fileTooLarge" class="error" data-test="file-too-large">{{ t('virkiDownload.size.tooLarge') }}</div>
          </div>
          <n-button :disabled="summary.fileTooLarge || !!busy || !summary.packable.length" data-test="file-button" @click="run('file')">{{ t('virkiDownload.dialog.fileButton') }}</n-button>
        </section>

        <div v-if="busy" class="progress" data-test="progress">
          <n-progress type="line" :percentage="percentage" :show-indicator="true" />
          <n-button size="small" data-test="cancel" @click="cancel">{{ t('virkiDownload.dialog.cancel') }}</n-button>
        </div>
        <p v-if="message" class="muted" data-test="message">{{ t(`virkiDownload.dialog.${message}`) }}</p>
        <p v-if="failure" class="error" role="alert" aria-live="assertive" data-test="failure">{{ failure }}</p>
      </template>
      <template #footer>
        <n-button :disabled="!!busy" data-test="close" @click="close">{{ t('virkiDownload.dialog.close') }}</n-button>
      </template>
    </n-card>
  </n-modal>
</template>

<style scoped>
.download-dialog { width: min(560px, calc(100vw - 32px)); background: var(--vk-surface); color: var(--vk-text); border-color: var(--vk-border); }
.option { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px; margin-bottom: 10px; background: var(--vk-surface-active); border: 1px solid var(--vk-border); border-radius: 10px; }
.option-title { font-size: 15px; font-weight: 600; color: var(--vk-text); }
.muted { font-size: 13px; color: var(--vk-text-2); }
.reason { margin-top: 4px; font-size: 13px; color: var(--vk-brand-text); }
.error { color: #e5484d; font-size: 13px; }
.saved { font-size: 13px; font-weight: 600; color: var(--vk-brand-text); white-space: nowrap; }
.progress { display: flex; align-items: center; gap: 12px; margin-top: 8px; }
.progress :deep(.n-progress) { flex: 1; }
/* A long button label would squeeze the text to a few letters per line on a phone: stack them instead. */
@media (max-width: 520px) { .option { flex-direction: column; align-items: stretch; } }
</style>
