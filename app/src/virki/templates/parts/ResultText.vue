<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import Copy from '~icons/tabler/copy';
import { useToasts } from '../../kit/toasts';

// The text a picture tool gives next to its file (colour codes, CSS, a report), ready to read and copy.
const props = defineProps<{ text: string; label: string; stale?: boolean }>();
const { t } = useI18n();
const { notice } = useToasts();
const copied = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

async function copy() {
  try {
    await navigator.clipboard.writeText(props.text);
    copied.value = true;
    clearTimeout(timer);
    timer = setTimeout(() => (copied.value = false), 2000);
  }
  catch (_) {
    notice({ text: t('vkParts.text.copyFailed'), tone: 'warn' });
  }
}
onUnmounted(() => clearTimeout(timer));
</script>

<template>
  <div class="vk-result-text" :class="{ 'vk-result-old': stale }" data-test="result-text">
    <div class="vk-result-label">{{ label }}</div>
    <n-input type="textarea" readonly :value="text" :autosize="{ minRows: 3, maxRows: 14 }" :input-props="{ 'aria-label': label }" />
    <div class="vk-result-actions">
      <n-button type="primary" data-test="copy-result" @click="copy">
        <template #icon><Copy aria-hidden="true" /></template>
        {{ copied ? t('vkParts.text.copied') : t('vkParts.text.copy') }}
      </n-button>
      <span class="vk-sr" aria-live="polite">{{ copied ? t('vkParts.text.copied') : '' }}</span>
    </div>
  </div>
</template>

<style scoped>
.vk-result-text {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vk-result-label {
  font-size: 12.5px;
  color: var(--vk-text-2);
}

.vk-result-old {
  opacity: 0.55;
}

.vk-result-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.vk-result-actions :deep(.n-button) {
  min-height: 44px;
}

</style>
