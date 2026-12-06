<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import Bolt from '~icons/tabler/bolt';
import Copy from '~icons/tabler/copy';
import Download from '~icons/tabler/download';
import type { VkToolConfig } from '../kit/define-vk-tool';
import type { VkItemResult } from '../kit/job-runner';
import { useToasts } from '../kit/toasts';
import { downloadBlob } from './download';
import { optionDefaults } from './option-defaults';
import OptionsForm from './parts/OptionsForm.vue';
import ToolPanel from './parts/ToolPanel.vue';
import WhyBox from './parts/WhyBox.vue';

const props = defineProps<{ config: VkToolConfig }>();
const { t, te } = useI18n();
const { notice } = useToasts();
const base = `tools.${props.config.id}`;

const LIVE_DELAY_MS = 250;

const values = ref<Record<string, unknown>>(optionDefaults(props.config));

const text = ref('');
const result = ref<VkItemResult | null>(null);
// What the shown result was made from; when text or options differ, the result is out of date.
const currentSignature = computed(() => JSON.stringify([text.value, Object.entries(values.value).map(([k, v]) => [k, v instanceof File ? `${v.name}:${v.size}` : v])]));
const ranWith = ref('');
const stale = computed(() => result.value !== null && !props.config.live && ranWith.value !== currentSignature.value);
// Live tools: the old output is shown as updating from the first keystroke until the new one arrives.
const updating = ref(false);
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
  const signature = currentSignature.value;
  try {
    const r = await props.config.run({ id: 'texto', text: text.value }, { ...values.value }, { signal: mine.signal, progress: () => {} });
    if (number === runNumber) {
      result.value = r;
      ranWith.value = signature;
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
      updating.value = false;
    }
  }
}

// Live tools run 250 ms after the last change (typing or options); a timer, never an animation frame.
if (props.config.live) {
  watch([text, values], () => {
    updating.value = true;
    clearTimeout(liveTimer);
    liveTimer = setTimeout(run, LIVE_DELAY_MS);
  }, { deep: true });
}
// A live tool with no input has nothing to wait for: it shows its result at once.
onMounted(() => {
  if (props.config.live && props.config.noInput) {
    run();
  }
});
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
        {{ stale ? t('vkParts.action.again', { action: t(`${base}.action`) }) : t(`${base}.action`) }}
      </n-button>
      <span v-if="stale" class="vk-text-stale" data-test="stale">{{ t('vkParts.text.changed') }}</span>
    </div>

    <WhyBox v-if="failure" :what="failure.what" :todo="failure.todo" :details="failure.details" role="alert" tone="warn" />

    <div v-if="result && result.status !== 'error'" data-test="output" class="vk-text-box" :class="{ 'vk-text-old': stale || updating }" :aria-busy="updating">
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

.vk-text-old {
  opacity: 0.55;
  transition: opacity 0.2s;
}

.vk-text-stale {
  align-self: center;
  font-size: 13px;
  color: var(--vk-warn);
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
