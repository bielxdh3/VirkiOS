<script setup lang="ts">
import IconDownload from '~icons/tabler/download';
import DownloadDialog from './DownloadDialog.vue';
import { offlinePaths } from './offline';
import { translate as t } from '@/plugins/i18n.plugin';
import type { ToolRef } from './summary';

const props = defineProps<{
  /** Button text: "Baixar <nome>", "Baixar <categoria> (N ferramentas)", ... */
  label: string;
  tools: ToolRef[];
  zipName: string;
}>();

const open = ref(false);
const saved = offlinePaths();
const native = computed(() => props.tools.filter((t) => !t.externalUrl));
const subAppOnly = computed(() => native.value.length === 0);
const allSaved = computed(() => native.value.length > 0 && native.value.every((t) => saved.value.includes(t.path)));
</script>

<template>
  <div class="download-footer">
    <button v-if="subAppOnly" type="button" class="download-button" disabled data-test="download-button">
      <IconDownload /> {{ t('virkiDownload.button.subAppOnly') }}
    </button>
    <template v-else>
      <button type="button" class="download-button" data-test="download-button" @click="open = true">
        <IconDownload /> {{ label }}
      </button>
      <span v-if="allSaved" class="offline-badge" data-test="offline-badge">{{ t('virkiDownload.dialog.saved') }}</span>
      <DownloadDialog v-model:show="open" :title="label" :tools="tools" :zip-name="zipName" />
    </template>
  </div>
</template>

<style scoped>
.download-footer { display: flex; align-items: center; justify-content: center; gap: 12px; margin: 32px 0 8px; }
.download-button { display: inline-flex; align-items: center; gap: 8px; padding: 9px 16px; font-family: inherit; font-size: 14px; font-weight: 500; color: var(--vk-text); background: var(--vk-surface); border: 1px solid var(--vk-border); border-radius: 10px; cursor: pointer; }
.download-button:hover:not(:disabled) { border-color: var(--vk-brand); color: var(--vk-brand-text); }
.download-button:disabled { cursor: not-allowed; color: var(--vk-text-2); opacity: 0.8; }
.offline-badge { font-size: 12px; font-weight: 600; color: var(--vk-brand-text); }
</style>
