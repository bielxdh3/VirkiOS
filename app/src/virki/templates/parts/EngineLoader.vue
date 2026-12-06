<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { engineInfo, isEngineCached, loadEngine } from '../../kit/engines';
import type { EngineId } from '../../kit/engines';
import { formatBytes } from './format';
import WhyBox from './WhyBox.vue';

const props = defineProps<{ engine: EngineId }>();
const emit = defineEmits<{ (e: 'ready'): void; (e: 'cancel'): void; (e: 'fail', reason: string): void }>();

const { t, locale } = useI18n();
const phase = ref<'idle' | 'downloading' | 'failed'>('idle');
const reason = ref('');
const loaded = ref(0);
const total = ref(engineInfo(props.engine).bytes);
let controller: AbortController | undefined;
let unmounted = false;

async function start() {
  if (await isEngineCached(props.engine)) {
    emit('ready');
    return;
  }
  phase.value = 'downloading';
  loaded.value = 0;
  controller = new AbortController();
  const mine = controller;
  try {
    await loadEngine(props.engine, (p) => {
      loaded.value = p.loaded;
      total.value = p.total;
    }, { signal: mine.signal });
    phase.value = 'idle';
    emit('ready');
  }
  catch (error) {
    if (unmounted) {
      return;
    }
    if (mine.signal.aborted) {
      // The user cancelled: not an error, nothing to explain.
      phase.value = 'idle';
      emit('cancel');
      return;
    }
    reason.value = error instanceof Error ? error.message : String(error);
    phase.value = 'failed';
    emit('fail', reason.value);
  }
}

onMounted(start);
onUnmounted(() => {
  unmounted = true;
  controller?.abort();
});

const percent = computed(() => Math.min(100, Math.round((loaded.value / Math.max(1, total.value)) * 100)));
const name = computed(() => t(`vkParts.engine.names.${props.engine}`));
</script>

<template>
  <div v-if="phase === 'downloading'" class="vk-engine" role="status">
    <span>{{ t('vkParts.engine.needs', { name, size: formatBytes(engineInfo(engine).bytes, locale) }) }}</span>
    <div class="vk-engine-bar" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100" :aria-label="t('vkParts.engine.progress')">
      <div :style="{ width: `${percent}%` }" />
    </div>
    <n-button size="small" data-test="engine-cancel" @click="controller?.abort()">{{ t('vkParts.engine.cancel') }}</n-button>
  </div>
  <WhyBox v-else-if="phase === 'failed'" :what="t('vkParts.engine.failWhat', { name })" :todo="t('vkParts.engine.failTodo')" role="alert" :details="reason" tone="warn">
    <n-button size="small" type="primary" data-test="engine-retry" @click="start">{{ t('vkParts.engine.retry') }}</n-button>
  </WhyBox>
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
