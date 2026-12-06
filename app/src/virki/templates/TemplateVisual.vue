<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import VkSegmented from '../kit/VkSegmented.vue';
import type { VkToolConfig } from '../kit/define-vk-tool';
import { missingCapabilities } from '../kit/engines';
import { optionDefaults } from './option-defaults';
import ActionRow from './parts/ActionRow.vue';
import AdvancedPanel from './parts/AdvancedPanel.vue';
import CropBox from './parts/CropBox.vue';
import DropZone from './parts/DropZone.vue';
import OptionsForm from './parts/OptionsForm.vue';
import ToolPanel from './parts/ToolPanel.vue';
import WhyBox from './parts/WhyBox.vue';
import { useSingleJob } from './use-single-job';

const props = defineProps<{ config: VkToolConfig }>();
const { t, te } = useI18n();
const base = `tools.${props.config.id}`;
const tool = (key: string) => t(`${base}.${key}`);

const values = ref<Record<string, unknown>>(optionDefaults(props.config));
const file = ref<File | null>(null);
const beforeUrl = ref('');
const afterUrl = ref('');
const showing = ref<'before' | 'after'>('before');
const crop = ref({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
const unreadable = ref(false);
const missing = computed(() => missingCapabilities(props.config.capabilities ?? []));

function onFiles(files: File[]) {
  if (beforeUrl.value) {
    URL.revokeObjectURL(beforeUrl.value);
  }
  file.value = files[0];
  unreadable.value = false;
  beforeUrl.value = URL.createObjectURL(files[0]);
  showing.value = 'before';
  crop.value = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
}

const signature = () => JSON.stringify([file.value?.name, file.value?.size, props.config.visual?.crop ? crop.value : null, Object.entries(values.value).map(([k, v]) => [k, v instanceof File ? v.name : v])]);
const job = useSingleJob({
  config: props.config,
  values,
  input: () => (file.value ? { id: 'visual', file: file.value, crop: props.config.visual?.crop ? { ...crop.value } : undefined } : null),
  signature,
});

// The "after" picture follows the result; when a new result arrives the view jumps to it.
watch(() => job.result.value, (r) => {
  if (afterUrl.value) {
    URL.revokeObjectURL(afterUrl.value);
  }
  afterUrl.value = r?.blob ? URL.createObjectURL(r.blob) : '';
  if (afterUrl.value) {
    showing.value = 'after';
  }
});
onUnmounted(() => {
  if (beforeUrl.value) {
    URL.revokeObjectURL(beforeUrl.value);
  }
  if (afterUrl.value) {
    URL.revokeObjectURL(afterUrl.value);
  }
});

const failure = computed(() => {
  if (unreadable.value) {
    return { what: t('vkParts.visual.unreadableWhat'), todo: t('vkParts.visual.unreadableTodo'), details: undefined };
  }
  const r = job.result.value;
  if (r?.status !== 'error') {
    return null;
  }
  const code = r.error?.code ?? 'falha';
  const known = te(`${base}.errors.${code}.what`);
  return { what: known ? tool(`errors.${code}.what`) : t('vkParts.error.what'), todo: known ? tool(`errors.${code}.todo`) : t('vkParts.error.todo'), details: r.error?.details === undefined ? code : String(r.error.details) };
});
const compareOptions = computed(() => [{ value: 'before', label: t('vkParts.visual.before') }, { value: 'after', label: t('vkParts.visual.after') }]);
</script>

<template>
  <ToolPanel :title="tool('title')" :description="tool('description')" :icon="config.icon">
    <DropZone :big="!file" :accept="config.accept" :limits="config.limits" :multiple="false" @files="onFiles" />

    <div v-if="file" class="vk-visual">
      <div class="vk-stage">
        <div v-if="afterUrl" class="vk-compare" data-test="compare">
          <VkSegmented v-model="showing" :options="compareOptions" :label="t('vkParts.visual.compare')" />
        </div>
        <div v-if="showing === 'before' || !afterUrl" class="vk-frame" data-test="before">
          <img :src="beforeUrl" :alt="t('vkParts.visual.beforeAlt', { name: file.name })" draggable="false" @error="unreadable = true">
          <CropBox v-if="config.visual?.crop" v-model="crop" describedby="vk-crop-hint" />
        </div>
        <div v-else class="vk-frame" data-test="after" :class="{ 'vk-frame-stale': job.stale.value }">
          <img :src="afterUrl" :alt="t('vkParts.visual.afterAlt')" draggable="false">
          <span v-if="job.stale.value" class="vk-stale-note">{{ t('vkParts.preview.stale') }}</span>
        </div>
      </div>
      <aside class="vk-side">
        <OptionsForm v-if="config.options.length" v-model="values" :tool-id="config.id" :options="config.options" />
        <AdvancedPanel v-if="config.advanced?.length" v-model="values" :tool-id="config.id" :groups="config.advanced" />
        <p v-if="config.visual?.crop" id="vk-crop-hint" class="vk-crop-hint">{{ t('vkParts.visual.cropHint') }}</p>
      </aside>
    </div>

    <WhyBox v-if="missing.length" :what="t('vkParts.capability.what', { list: missing.join(', ') })" :todo="t('vkParts.capability.todo')" role="alert" tone="warn" />
    <WhyBox v-if="failure" :what="failure.what" :todo="failure.todo" :details="failure.details" role="alert" tone="warn" />

    <ActionRow
      :action="tool('action')"
      :running="tool('running')"
      :kind="tool('kind')"
      :files="file ? 1 : 0"
      :pending="file && !job.ok.value ? 1 : 0"
      :done="job.ok.value ? 1 : 0"
      :failed="job.failed.value ? 1 : 0"
      :stale="job.stale.value"
      :blocked="missing.length > 0 || unreadable"
      :busy="job.busy.value"
      :current="1"
      :total="1"
      @run="job.run"
      @cancel="job.cancel"
      @download-one="job.save"
    />
  </ToolPanel>
</template>

<style scoped>
.vk-visual {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(220px, 1fr);
  gap: 20px;
  align-items: start;
}

.vk-stage {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.vk-frame {
  position: relative;
  display: inline-block;
  align-self: center;
  max-width: 100%;
  line-height: 0;
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius);
}

.vk-frame img {
  display: block;
  max-width: 100%;
  max-height: 60vh;
  user-select: none;
}

.vk-frame-stale img {
  opacity: 0.45;
}

.vk-stale-note {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 2px 8px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--vk-warn);
  background: var(--vk-sidebar);
  border-radius: 6px;
}

.vk-compare {
  max-width: 280px;
}

.vk-side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.vk-crop-hint {
  margin: 0;
  font-size: 12px;
  color: var(--vk-text-2);
}

@media (max-width: 760px) {
  .vk-visual {
    grid-template-columns: 1fr;
  }
}
</style>
