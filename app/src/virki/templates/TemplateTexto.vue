<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import Bolt from '~icons/tabler/bolt';
import Copy from '~icons/tabler/copy';
import Download from '~icons/tabler/download';
import type { VkOption, VkToolConfig } from '../kit/define-vk-tool';
import type { VkItemResult } from '../kit/job-runner';
import { useToasts } from '../kit/toasts';
import { downloadBlob } from './download';
import OptionsForm from './parts/OptionsForm.vue';
import ToolPanel from './parts/ToolPanel.vue';
import WhyBox from './parts/WhyBox.vue';

const props = defineProps<{ config: VkToolConfig }>();
const { t, te } = useI18n();
const { notice } = useToasts();
const base = `tools.${props.config.id}`;

const LIVE_DELAY_MS = 250;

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

const text = ref('');
const result = ref<VkItemResult | null>(null);
const busy = ref(false);
const copied = ref(false);
let controller: AbortController | undefined;
let liveTimer: ReturnType<typeof setTimeout> | undefined;
let copiedTimer: ReturnType<typeof setTimeout> | undefined;
let runNumber = 0;

async function run() {
  controller?.abort();
  const mine = new AbortController();
  controller = mine;
  const number = ++runNumber;
  busy.value = true;
  try {
    const r = await props.config.run({ id: 'texto', text: text.value }, { ...values.value }, { signal: mine.signal, progress: () => {} });
    if (number === runNumber) {
      result.value = r;
    }
  }
  catch (error) {
    if (number === runNumber && !mine.signal.aborted) {
      result.value = { id: 'texto', status: 'error', error: { code: 'falha', details: error instanceof Error ? error.message : String(error) } };
    }
  }
  finally {
    if (number === runNumber) {
      busy.value = false;
    }
  }
}

// Live tools run 250 ms after the last change (typing or options); a timer, never an animation frame.
if (props.config.live) {
  watch([text, values], () => {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(run, LIVE_DELAY_MS);
  }, { deep: true });
}
onUnmounted(() => {
  clearTimeout(liveTimer);
  clearTimeout(copiedTimer);
  controller?.abort();
});

const output = computed(() => result.value?.text ?? '');
const failure = computed(() => {
  const r = result.value;
  if (!r || r.status !== 'error') {
    return null;
  }
  const code = r.error?.code ?? 'falha';
  const known = te(`${base}.errors.${code}.what`);
  return {
    what: known ? t(`${base}.errors.${code}.what`) : t('vkParts.error.what'),
    todo: known ? t(`${base}.errors.${code}.todo`) : t('vkParts.error.todo'),
    details: r.error?.details === undefined ? undefined : String(r.error.details),
  };
});

async function copy() {
  try {
    await navigator.clipboard.writeText(output.value);
    copied.value = true;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => (copied.value = false), 2000);
  }
  catch (_) {
    notice({ text: t('vkParts.text.copyFailed'), tone: 'warn' });
  }
}
const save = () => downloadBlob(new Blob([output.value], { type: 'text/plain;charset=utf-8' }), `${props.config.id}.txt`);
</script>

<template>
  <ToolPanel :title="t(`${base}.title`)" :description="t(`${base}.description`)" :icon="config.icon">
    <div v-if="!config.noInput" data-test="input" class="vk-text-box">
      <div class="vk-text-label">{{ t(`${base}.input.label`) }}</div>
      <n-input
        v-model:value="text"
        type="textarea"
        :autosize="{ minRows: 5, maxRows: 16 }"
        :placeholder="te(`${base}.input.placeholder`) ? t(`${base}.input.placeholder`) : ''"
        :input-props="{ 'aria-label': t(`${base}.input.label`) }"
      />
    </div>

    <OptionsForm v-if="config.options.length" :tool-id="config.id" :options="config.options" v-model="values" />

    <div v-if="!config.live" class="vk-text-actions">
      <n-button type="primary" data-test="run" :loading="busy" @click="run">
        <template #icon><Bolt /></template>
        {{ t(`${base}.action`) }}
      </n-button>
    </div>

    <WhyBox v-if="failure" :what="failure.what" :todo="failure.todo" :details="failure.details" role="alert" tone="warn" />

    <div v-if="result && result.status !== 'error'" data-test="output" class="vk-text-box">
      <div class="vk-text-label">{{ t(`${base}.output.label`) }}</div>
      <n-input type="textarea" readonly :value="output" :autosize="{ minRows: 5, maxRows: 16 }" :input-props="{ 'aria-label': t(`${base}.output.label`) }" />
      <div class="vk-text-actions">
        <n-button type="primary" data-test="copy" @click="copy">
          <template #icon><Copy /></template>
          {{ copied ? t('vkParts.text.copied') : t('vkParts.text.copy') }}
        </n-button>
        <n-button data-test="save" @click="save">
          <template #icon><Download /></template>
          {{ t('vkParts.text.save') }}
        </n-button>
        <span class="vk-sr" aria-live="polite">{{ copied ? t('vkParts.text.copied') : '' }}</span>
      </div>
    </div>
  </ToolPanel>
</template>

<style scoped>
.vk-text-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vk-text-label {
  font-size: 12.5px;
  color: var(--vk-text-2);
}

.vk-text-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.vk-text-actions :deep(.n-button) {
  min-height: 44px;
}

.vk-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
</style>
