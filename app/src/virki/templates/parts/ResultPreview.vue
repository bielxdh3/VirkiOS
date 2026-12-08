<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { VkToolConfig } from '../../kit/define-vk-tool';

const props = defineProps<{ kind: NonNullable<VkToolConfig['preview']>; blob?: Blob; stale?: boolean; title: string }>();
const { t } = useI18n();

const url = ref('');
watch(() => props.blob, (blob) => {
  if (url.value) {
    URL.revokeObjectURL(url.value);
  }
  url.value = blob ? URL.createObjectURL(blob) : '';
}, { immediate: true });
onUnmounted(() => url.value && URL.revokeObjectURL(url.value));
</script>

<template>
  <div v-if="url" class="vk-preview" :class="{ 'vk-preview-stale': stale }" data-test="preview" :data-stale="stale ? 'true' : undefined">
    <span v-if="stale" class="vk-preview-note">{{ t('vkParts.preview.stale') }}</span>
    <img v-if="kind === 'image'" :src="url" :alt="title">
    <audio v-else-if="kind === 'audio'" :src="url" controls />
    <video v-else-if="kind === 'video'" :src="url" controls />
    <iframe v-else :src="url" :title="title" />
  </div>
</template>

<style scoped>
.vk-preview {
  position: relative;
  display: flex;
  justify-content: center;
  padding: 12px;
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius);
}

.vk-preview-stale > :not(.vk-preview-note) {
  opacity: 0.45;
}

.vk-preview-note {
  position: absolute;
  top: 8px;
  left: 12px;
  z-index: 1;
  padding: 2px 8px;
  font-size: 12px;
  color: var(--vk-warn);
  background: var(--vk-sidebar);
  border-radius: 6px;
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
