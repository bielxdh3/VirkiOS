<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import Copy from '~icons/tabler/copy';
import { useToasts } from '../../kit/toasts';

const props = defineProps<{ what: string; todo: string; role?: 'status' | 'alert'; details?: string; tone?: 'warn' | 'neutral' }>();

const { t } = useI18n();
const { notice } = useToasts();
const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

async function copyDetails() {
  const text = props.details ?? '';
  try {
    await navigator.clipboard.writeText(text);
    copied.value = true;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => (copied.value = false), 2000);
  }
  catch (_) {
    // No clipboard access: show the text so it can be selected by hand.
    notice({ text: t('vkParts.why.copyFailed', { text }), tone: 'warn' });
  }
}
onUnmounted(() => clearTimeout(copiedTimer));
</script>

<template>
  <div class="vk-why-wrap">
    <div class="vk-why" :class="{ 'vk-why-warn': tone === 'warn' }" :role="role">
      <span><b>{{ t('vkParts.why.what') }}</b> {{ what }}</span>
      <span><b>{{ t('vkParts.why.todo') }}</b> {{ todo }}</span>
    </div>
    <span class="vk-sr" aria-live="polite">{{ copied ? t('vkParts.why.copied') : '' }}</span>
    <div v-if="details || $slots.default" class="vk-why-actions">
      <slot />
      <n-button v-if="details" size="small" data-test="copy-details" @click="copyDetails">
        <template #icon><Copy /></template>
        {{ copied ? t('vkParts.why.copied') : t('vkParts.why.copy') }}
      </n-button>
    </div>
  </div>
</template>

<style scoped>
.vk-why-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vk-why {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--vk-text-2);
  background: var(--vk-sidebar);
  border: 1px solid var(--vk-border);
  border-radius: 8px;
}

.vk-why-warn {
  border-color: color-mix(in srgb, var(--vk-warn) 30%, transparent);
}

.vk-why b {
  font-weight: 600;
  color: var(--vk-text);
}

.vk-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.vk-why-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

@media (max-width: 640px) {
  .vk-why-actions :deep(.n-button) {
    min-height: 44px;
  }
}
</style>
