<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import Bolt from '~icons/tabler/bolt';
import Copy from '~icons/tabler/copy';
import Download from '~icons/tabler/download';
import type { VkToolConfig } from '../kit/define-vk-tool';
import type { VkItemResult } from '../kit/job-runner';
import { useToasts } from '../kit/toasts';
import { downloadBlob } from './download';
import { useExplain } from './explain-error';
import { optionDefaults } from './option-defaults';
import { useLiveRun } from './use-live-run';
import OptionsForm from './parts/OptionsForm.vue';
import RunStatus from './parts/RunStatus.vue';
import ToolPanel from './parts/ToolPanel.vue';
import WhyBox from './parts/WhyBox.vue';

const props = defineProps<{ config: VkToolConfig }>();
const { t, te } = useI18n();
const { notice } = useToasts();
const base = `tools.${props.config.id}`;

const values = ref<Record<string, unknown>>(optionDefaults(props.config));

const text = ref('');
const result = ref<VkItemResult | null>(null);
// What the shown result was made from; when text or options differ, the result is out of date.
const currentSignature = computed(() => JSON.stringify([text.value, Object.entries(values.value).map(([k, v]) => [k, v instanceof File ? `${v.name}:${v.size}` : v])]));
const ranWith = ref('');
const stale = computed(() => result.value !== null && !props.config.live && ranWith.value !== currentSignature.value);
const busy = ref(false);
const copied = ref(false);
let controller: AbortController | undefined;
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
    }
  }
}

// Live tools run after the last change (typing or options).
const live = useLiveRun(run);
if (props.config.live) {
  watch([text, values], live.schedule, { deep: true });
}
// Live tools: the old output is shown as updating from the first keystroke until the new one arrives.
const updating = computed(() => Boolean(props.config.live) && (live.waiting.value || busy.value));
// A live tool with no input has nothing to wait for: it shows its result at once.
onMounted(() => {
  if (props.config.live && props.config.noInput) {
    run();
  }
});
onUnmounted(() => {
  clearTimeout(copiedTimer);
  controller?.abort();
});

const output = computed(() => result.value?.text ?? '');
// A tool may give a picture instead of text (a chart): it is shown and saved like the text would be.
const imageUrl = ref('');
watch(() => result.value?.blob, (blob) => {
  if (imageUrl.value) {
    URL.revokeObjectURL(imageUrl.value);
  }
  imageUrl.value = blob && blob.type.startsWith('image/') ? URL.createObjectURL(blob) : '';
});
onUnmounted(() => imageUrl.value && URL.revokeObjectURL(imageUrl.value));
const explain = useExplain(props.config.id);
const failure = computed(() => explain(result.value));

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
const save = () => (result.value?.blob ? downloadBlob(result.value.blob, result.value.name ?? props.config.id) : downloadBlob(new Blob([output.value], { type: 'text/plain;charset=utf-8' }), `${props.config.id}.txt`));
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
        <template #icon><Bolt aria-hidden="true" /></template>
        {{ stale ? t('vkParts.action.again', { action: t(`${base}.action`) }) : t(`${base}.action`) }}
      </n-button>
      <span v-if="stale" class="vk-text-stale" data-test="stale">{{ t('vkParts.text.changed') }}</span>
    </div>

    <WhyBox v-if="failure" :what="failure.what" :todo="failure.todo" :details="failure.details" tone="warn" />

    <div v-if="result && result.status !== 'error'" data-test="output" class="vk-text-box" :class="{ 'vk-text-old': stale || updating }" :aria-busy="updating">
      <div class="vk-text-label">{{ t(`${base}.output.label`) }}</div>
      <img v-if="imageUrl" :src="imageUrl" :alt="t(`${base}.output.label`)" class="vk-text-image" data-test="output-image">
      <n-input v-if="!imageUrl" type="textarea" readonly :value="output" :autosize="{ minRows: 5, maxRows: 16 }" :input-props="{ 'aria-label': t(`${base}.output.label`) }" />
      <div class="vk-text-actions">
        <n-button v-if="!imageUrl" type="primary" data-test="copy" @click="copy">
          <template #icon><Copy aria-hidden="true" /></template>
          {{ copied ? t('vkParts.text.copied') : t('vkParts.text.copy') }}
        </n-button>
        <n-button :type="imageUrl ? 'primary' : 'default'" data-test="save" @click="save">
          <template #icon><Download aria-hidden="true" /></template>
          {{ imageUrl ? t('vkParts.text.saveImage') : t('vkParts.text.save') }}
        </n-button>
        <span class="vk-sr" aria-live="polite">{{ copied ? t('vkParts.text.copied') : '' }}</span>
      </div>
    </div>
    <RunStatus :busy="config.live ? updating : busy" :done="result !== null && result.status !== 'error' && !stale" :error="failure" :live="config.live" />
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

.vk-text-image {
  align-self: flex-start;
  max-width: 100%;
  max-height: 520px;
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius);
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

</style>
