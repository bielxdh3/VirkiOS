<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { engineInfo, isEngineCached, loadEngine } from '../../kit/engines';
import type { EngineId } from '../../kit/engines';
import { formatBytes } from './format';

const props = defineProps<{ engine: EngineId }>();
const emit = defineEmits<{ (e: 'ready'): void; (e: 'cancel'): void }>();

const { t, locale } = useI18n();
const needsDownload = ref(false);
const loaded = ref(0);
const total = ref(engineInfo(props.engine).bytes);
let controller: AbortController | undefined;

onMounted(async () => {
  if (await isEngineCached(props.engine)) {
    emit('ready');
    return;
  }
  needsDownload.value = true;
  controller = new AbortController();
  try {
    await loadEngine(props.engine, (p) => {
      loaded.value = p.loaded;
      total.value = p.total;
    }, { signal: controller.signal });
    needsDownload.value = false;
    emit('ready');
  }
  catch (_) {
    needsDownload.value = false;
    emit('cancel');
  }
});
onUnmounted(() => controller?.abort());

const percent = computed(() => Math.min(100, Math.round((loaded.value / Math.max(1, total.value)) * 100)));
</script>

<template>
  <div v-if="needsDownload" class="vk-engine" role="status">
    <span>{{ t('vkParts.engine.needs', { name: t(`vkParts.engine.names.${engine}`), size: formatBytes(engineInfo(engine).bytes, locale) }) }}</span>
    <div class="vk-engine-bar" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100" :aria-label="t('vkParts.engine.progress')">
      <div :style="{ width: `${percent}%` }" />
    </div>
    <n-button size="small" data-test="engine-cancel" @click="controller?.abort()">{{ t('vkParts.engine.cancel') }}</n-button>
  </div>
</template>

<style scoped>
.vk-engine {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  padding: 12px 14px;
  font-size: 13px;
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius);
}

.vk-engine-bar {
  flex: 1;
  min-width: 120px;
  height: 4px;
  overflow: hidden;
  background: var(--vk-surface-active);
  border-radius: 2px;
}

.vk-engine-bar div {
  height: 100%;
  background: var(--vk-brand);
  transition: width 0.25s linear;
}

@media (max-width: 640px) {
  .vk-engine :deep(.n-button) {
    min-height: 44px;
  }
}
</style>
