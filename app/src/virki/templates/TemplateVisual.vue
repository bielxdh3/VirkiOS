<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import VkSegmented from '../kit/VkSegmented.vue';
import type { VkToolConfig } from '../kit/define-vk-tool';
import { useExplain } from './explain-error';
import { optionDefaults } from './option-defaults';
import { useCapabilities } from './use-capabilities';
import { useLiveRun } from './use-live-run';
import ActionRow from './parts/ActionRow.vue';
import CapabilityNotice from './parts/CapabilityNotice.vue';
import AdvancedPanel from './parts/AdvancedPanel.vue';
import CropBox from './parts/CropBox.vue';
import DropZone from './parts/DropZone.vue';
import EngineLoader from './parts/EngineLoader.vue';
import OptionsForm from './parts/OptionsForm.vue';
import ResultText from './parts/ResultText.vue';
import RunStatus from './parts/RunStatus.vue';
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
const { missing } = useCapabilities(props.config);
const video = props.config.visual?.media === 'video';
const pickKey = video ? undefined : props.config.visual?.pick;
// Set when the browser has opened the original; `size` stays empty for media without a picture.
const opened = ref(false);
const size = ref<{ w: number; h: number }>();
const picked = ref('');
const pickProblem = ref<'transparent' | 'failed' | null>(null);
const image = ref<HTMLImageElement>();
const original = ref<HTMLElement>();
const compare = ref<HTMLElement>();
// The browser could not play the video the tool gave back.
const unplayable = ref(false);
// Live tools: the user is working on the original (just opened it to crop or pick, or is moving the crop), so a new
// result must not take it off the screen.
let stayOnOriginal = false;
const engineOpen = ref(false);
// What the screen reader hears while the engine downloads.
const engineNote = ref('');
const engineKey = ref(0);

function onFiles(files: File[]) {
  if (beforeUrl.value) {
    URL.revokeObjectURL(beforeUrl.value);
  }
  file.value = files[0];
  onEngineCancel();
  unreadable.value = false;
  opened.value = false;
  size.value = undefined;
  picked.value = '';
  pickProblem.value = null;
  stayOnOriginal = Boolean(props.config.visual?.crop || pickKey);
  beforeUrl.value = URL.createObjectURL(files[0]);
  showing.value = 'before';
  crop.value = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
}

function onOpened(event: Event) {
  const el = event.target as HTMLImageElement & HTMLVideoElement;
  const w = video ? el.videoWidth : el.naturalWidth;
  const h = video ? el.videoHeight : el.naturalHeight;
  size.value = w && h ? { w, h } : undefined;
  opened.value = true;
}

/** Writes into the colour option the pixel at (fx, fy), given as fractions of the picture. */
function pickAt(fx: number, fy: number) {
  const img = image.value;
  if (!pickKey || !img) {
    return;
  }
  const at = (fraction: number, length: number) => Math.min(length - 1, Math.max(0, Math.floor(fraction * length)));
  let pixel: Uint8ClampedArray | undefined;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (context && img.naturalWidth && img.naturalHeight) {
      context.imageSmoothingEnabled = false;
      context.drawImage(img, at(fx, img.naturalWidth), at(fy, img.naturalHeight), 1, 1, 0, 0, 1, 1);
      pixel = context.getImageData(0, 0, 1, 1).data;
    }
  }
  catch (_) {
    pixel = undefined;
  }
  // A fully transparent pixel has no colour of its own (it would read as black).
  pickProblem.value = !pixel ? 'failed' : pixel[3] === 0 ? 'transparent' : null;
  if (!pixel || pickProblem.value) {
    return;
  }
  picked.value = `#${Array.from(pixel.slice(0, 3), (n) => n.toString(16).padStart(2, '0')).join('')}`;
  stayOnOriginal = false;
  const unticks = props.config.visual?.pickUnticks;
  values.value = { ...values.value, [pickKey]: picked.value, ...(unticks ? { [unticks]: false } : {}) };
}
function onPickClick(event: MouseEvent) {
  const rect = image.value?.getBoundingClientRect();
  // `detail` is 0 when the button was pressed with the keyboard: there is no pointer position, so take the centre.
  if (!event.detail || !rect?.width || !rect.height) {
    pickAt(0.5, 0.5);
    return;
  }
  pickAt((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
}

const signature = () => JSON.stringify([file.value?.name, file.value?.size, props.config.visual?.crop ? crop.value : null, Object.entries(values.value).map(([k, v]) => [k, v instanceof File ? v.name : v])]);
const job = useSingleJob({
  config: props.config,
  values,
  input: () => (file.value ? { id: 'visual', file: file.value, crop: props.config.visual?.crop ? { ...crop.value } : undefined, size: size.value && { ...size.value } } : null),
  signature,
});

// A tool with an engine shows the download first and runs when it is ready.
function start() {
  // A file with sound only has nothing to crop: the tool says so without the engine being downloaded first.
  const nothingToCrop = video && props.config.visual?.crop && !size.value;
  if (props.config.engine && !nothingToCrop) {
    // A new key restarts the loader, so pressing run again retries a failed download.
    engineKey.value++;
    engineOpen.value = true;
    return;
  }
  job.run();
}
function onEngineCancel() {
  engineOpen.value = false;
  engineNote.value = '';
}
function onEngineReady() {
  onEngineCancel();
  job.run();
}

// A run in progress is dropped first: `job.run` ignores calls while busy, and the newest change must win.
const live = useLiveRun(() => {
  job.cancel();
  job.run();
});
const ready = computed(() => Boolean(file.value) && opened.value && !unreadable.value && !missing.value.length);
// A new file: the previous file's run, result and error go with it.
watch(file, () => job.reset());
if (props.config.live) {
  watch([signature, ready], () => (ready.value ? live.schedule() : live.cancel()));
  // Only with a crop box: `onFiles` assigns `crop` for every tool, and the others must go on to the result.
  if (props.config.visual?.crop) {
    watch(crop, () => (stayOnOriginal = true));
  }
  watch(values, () => (stayOnOriginal = false));
}
const updating = computed(() => Boolean(props.config.live) && (live.waiting.value || job.busy.value));
function cancel() {
  live.cancel();
  job.cancel();
}

// Long runs (video) show how far they are, in steps of 10%.
const progress = computed(() => {
  const step = Math.floor(Math.min(1, job.progress.value) * 10) * 10;
  return step > 0 ? `${tool('running')} (${step}%)` : '';
});
const running = computed(() => progress.value || tool('running'));

// The eyedropper's message is about one click: any later change or result replaces it.
watch([values, () => job.result.value], () => (pickProblem.value = null));

// The "after" picture follows the result; when a new result arrives the view jumps to it.
watch(() => job.result.value, (r) => {
  if (afterUrl.value) {
    URL.revokeObjectURL(afterUrl.value);
  }
  afterUrl.value = r?.blob ? URL.createObjectURL(r.blob) : '';
  unplayable.value = false;
  if (afterUrl.value && !(props.config.live && stayOnOriginal)) {
    // The original leaves the screen: a focus inside it (the eyedropper) would fall to <body>.
    const hadFocus = original.value?.contains(document.activeElement);
    showing.value = 'after';
    if (hadFocus) {
      nextTick(() => compare.value?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true }));
    }
  }
});
// A video tool gives back a video or a picture (a frame, a GIF); the result's own type says which.
const afterIsVideo = computed(() => {
  const type = job.result.value?.blob?.type ?? '';
  return video ? !type.startsWith('image/') : type.startsWith('video/');
});
// A file that opened with sound only has no picture: no box to crop it with.
const croppable = computed(() => Boolean(props.config.visual?.crop) && !(opened.value && !size.value));
const aspect = computed(() => (size.value ? size.value.w / size.value.h : 16 / 9));
onUnmounted(() => {
  if (beforeUrl.value) {
    URL.revokeObjectURL(beforeUrl.value);
  }
  if (afterUrl.value) {
    URL.revokeObjectURL(afterUrl.value);
  }
});

const explain = useExplain(props.config.id);
const failure = computed(() => {
  const own = unreadable.value ? (video ? 'unreadableVideo' : 'unreadable') : pickProblem.value === 'transparent' ? 'pickTransparent' : pickProblem.value ? 'pickFailed' : unplayable.value ? 'resultUnplayable' : null;
  return own ? { what: t(`vkParts.visual.${own}What`), todo: t(`vkParts.visual.${own}Todo`), details: undefined } : explain(job.result.value);
});
const compareOptions = computed(() => [{ value: 'before', label: t('vkParts.visual.before') }, { value: 'after', label: t('vkParts.visual.after') }]);
</script>

<template>
  <ToolPanel :title="tool('title')" :description="tool('description')" :icon="config.icon">
    <DropZone :big="!file" :accept="config.accept" :limits="config.limits" :multiple="false" @files="onFiles" />

    <!-- A file the browser cannot open leaves only the explanation, never a broken picture or a dead player. -->
    <div v-if="file && !unreadable" class="vk-visual">
      <div class="vk-stage">
        <!-- Live tools keep the room from the start: the first result must not push the picture from under the pointer. -->
        <div v-if="afterUrl || config.live" ref="compare" class="vk-compare" :class="{ 'vk-compare-waiting': !afterUrl }" data-test="compare">
          <VkSegmented v-model="showing" :options="compareOptions" :label="t('vkParts.visual.compare')" />
        </div>
        <div v-if="showing === 'before' || !afterUrl" ref="original" class="vk-frame" data-test="before" :class="{ 'vk-frame-video-crop': video && config.visual?.crop }" :style="{ '--vk-ar': aspect }">
          <!-- With a crop box, the video gets a strip under the picture for its controls, so the box never covers them. -->
          <div v-if="video && config.visual?.crop" class="vk-video-crop">
            <video :src="beforeUrl" controls playsinline preload="metadata" :aria-label="t('vkParts.visual.videoLabel', { name: file.name })" @loadedmetadata="onOpened" @error="unreadable = true" />
            <div class="vk-video-picture">
              <CropBox v-if="croppable" v-model="crop" describedby="vk-crop-hint" />
            </div>
          </div>
          <video v-else-if="video" :src="beforeUrl" controls playsinline preload="metadata" :aria-label="t('vkParts.visual.videoLabel', { name: file.name })" @loadedmetadata="onOpened" @error="unreadable = true" />
          <template v-else>
            <img ref="image" :src="beforeUrl" :alt="t('vkParts.visual.beforeAlt', { name: file.name })" draggable="false" @load="onOpened" @error="unreadable = true">
            <button v-if="pickKey" type="button" class="vk-pick" data-test="pick" :aria-label="t('vkParts.visual.pickLabel')" @click="onPickClick" @keydown.enter.prevent="pickAt(0.5, 0.5)">
              <span class="vk-pick-aim" aria-hidden="true" />
            </button>
            <CropBox v-if="config.visual?.crop" v-model="crop" describedby="vk-crop-hint" />
          </template>
        </div>
        <div v-else class="vk-frame" data-test="after" :class="{ 'vk-frame-stale': job.stale.value && !updating, 'vk-frame-updating': updating }" :aria-busy="updating">
          <video v-if="afterIsVideo" :src="afterUrl" controls playsinline preload="metadata" :aria-label="t('vkParts.visual.afterAlt')" @error="unplayable = true" />
          <img v-else :src="afterUrl" :alt="t('vkParts.visual.afterAlt')" draggable="false">
          <span v-if="job.stale.value && !updating" class="vk-stale-note">{{ t('vkParts.preview.stale') }}</span>
        </div>
      </div>
      <aside class="vk-side">
        <OptionsForm v-if="config.options.length" v-model="values" :tool-id="config.id" :options="config.options" />
        <AdvancedPanel v-if="config.advanced?.length" v-model="values" :tool-id="config.id" :groups="config.advanced" />
        <p v-if="croppable" id="vk-crop-hint" class="vk-side-hint">{{ t('vkParts.visual.cropHint') }}</p>
        <template v-if="pickKey">
          <p class="vk-side-hint">{{ t('vkParts.visual.pickHint') }}</p>
          <!-- The live region is always there, so the first colour picked is announced too. -->
          <div class="vk-picked" aria-live="polite">
            <!-- Gone once the field holds another colour. -->
            <template v-if="picked && values[pickKey] === picked">
              <span :key="picked" class="vk-swatch" :style="{ background: picked }" aria-hidden="true" />
              {{ t('vkParts.visual.picked', { color: picked }) }}
            </template>
          </div>
        </template>
      </aside>
    </div>

    <ResultText v-if="job.result.value?.text" :text="job.result.value.text" :label="te(`${base}.output.label`) ? tool('output.label') : t('vkParts.text.output')" :stale="job.stale.value" />
    <CapabilityNotice :missing="missing" />
    <EngineLoader v-if="engineOpen && config.engine" :key="engineKey" :engine="config.engine" @download="engineNote = $event" @fail="engineNote = ''" @ready="onEngineReady" @cancel="onEngineCancel" />
    <WhyBox v-if="failure" :what="failure.what" :todo="failure.todo" :details="failure.details" tone="warn" />

    <ActionRow
      :action="tool('action')"
      :running="running"
      :kind="tool('kind')"
      :files="file ? 1 : 0"
      :pending="file && !job.ok.value ? 1 : 0"
      :done="job.ok.value ? 1 : 0"
      :failed="job.failed.value ? 1 : 0"
      :stale="job.stale.value"
      :updating="updating ? t('vkParts.visual.updating') : undefined"
      :blocked="missing.length > 0 || unreadable || (video && !opened)"
      :busy="job.busy.value"
      :current="1"
      :total="1"
      @run="start"
      @cancel="cancel"
      @download-one="job.save"
    />
    <RunStatus :busy="config.live ? updating : job.busy.value" :loading="engineNote" :progress="progress" :done="job.ok.value && !job.stale.value" :error="failure" :live="config.live" />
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

.vk-frame img,
.vk-frame video {
  display: block;
  max-width: 100%;
  max-height: 60vh;
  user-select: none;
}

.vk-frame img,
.vk-frame video {
  transition: opacity 0.2s;
}

.vk-frame-stale img,
.vk-frame-stale video {
  opacity: 0.45;
}

.vk-frame-updating img,
.vk-frame-updating video {
  opacity: 0.7;
}

/* The picture's box has the video's own shape (at most 60vh tall); the controls live in the strip below it. */
.vk-frame-video-crop {
  width: min(100%, calc(60vh * var(--vk-ar)));
}

.vk-video-crop {
  --vk-controls: 72px;

  position: relative;
  padding-bottom: var(--vk-controls);
}

.vk-video-crop video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  max-height: none;
  object-fit: contain;
  object-position: top;
}

.vk-video-picture {
  position: relative;
  aspect-ratio: var(--vk-ar);
  pointer-events: none;
}

.vk-pick {
  position: absolute;
  inset: 0;
  padding: 0;
  cursor: crosshair;
  background: none;
  border: 0;
  border-radius: inherit;
}

.vk-pick:focus-visible {
  outline: 2px solid var(--vk-brand);
  outline-offset: 2px;
}

/* Shows the keyboard user which point Enter takes. */
.vk-pick-aim {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 18px;
  height: 18px;
  margin: -9px 0 0 -9px;
  border: 2px solid #fff;
  border-radius: 50%;
  box-shadow: 0 0 0 2px rgb(0 0 0 / 60%);
  opacity: 0;
  transition: opacity 0.2s;
}

.vk-pick:focus-visible .vk-pick-aim {
  opacity: 1;
}

.vk-picked {
  display: flex;
  gap: 8px;
  align-items: center;
  min-height: 20px;
  font-size: 13px;
}

@keyframes vk-swatch-in {
  from {
    opacity: 0;
    transform: scale(0.6);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.vk-swatch {
  width: 20px;
  height: 20px;
  border: 1px solid var(--vk-border);
  border-radius: 6px;
  animation: vk-swatch-in 0.25s var(--vk-ease);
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

.vk-compare-waiting {
  visibility: hidden;
}

.vk-side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.vk-side-hint {
  margin: 0;
  font-size: 12px;
  color: var(--vk-text-2);
}

@media (max-width: 760px) {
  .vk-visual {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
