<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { onBeforeUnmount, ref } from 'vue';
import JSZip from 'jszip';
import { computeTimestamps, formatTimestamp, frameFileName } from './video-frame-extractor.service';

type Frame = { time: number; url: string; blob: Blob; name: string };

const { t } = useI18n();

const videoRef = ref<HTMLVideoElement>();
const videoUrl = ref('');
const videoName = ref('');
const format = ref<'png' | 'jpg'>('png');
const interval = ref(5);
const maxFrames = ref(100);
const frames = ref<Frame[]>([]);
const busy = ref(false);
const error = ref('');

function revokeFrames() {
  frames.value.forEach((f) => URL.revokeObjectURL(f.url));
  frames.value = [];
}

function onFileUploaded(file: File) {
  if (videoUrl.value) {
    URL.revokeObjectURL(videoUrl.value);
  }
  revokeFrames();
  error.value = '';
  videoName.value = file.name;
  videoUrl.value = URL.createObjectURL(file);
}

onBeforeUnmount(() => {
  revokeFrames();
  if (videoUrl.value) {
    URL.revokeObjectURL(videoUrl.value);
  }
});

function captureCurrent(video: HTMLVideoElement): Promise<Frame> {
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return Promise.reject(new Error('Canvas not supported'));
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const time = video.currentTime;
  const mime = format.value === 'png' ? 'image/png' : 'image/jpeg';
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not encode frame'));
          return;
        }
        resolve({
          time,
          blob,
          url: URL.createObjectURL(blob),
          name: frameFileName(videoName.value, time, format.value),
        });
      },
      mime,
      0.92,
    );
  });
}

function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    // One controller removes both listeners, whichever event fires first.
    const listeners = new AbortController();
    video.addEventListener('seeked', () => {
      listeners.abort();
      resolve();
    }, { signal: listeners.signal });
    video.addEventListener('error', () => {
      listeners.abort();
      reject(new Error('Seek failed'));
    }, { signal: listeners.signal });
    video.currentTime = time;
  });
}

async function run(task: (video: HTMLVideoElement) => Promise<void>) {
  const video = videoRef.value;
  if (!video || !video.videoWidth) {
    return;
  }
  busy.value = true;
  error.value = '';
  try {
    video.pause();
    await task(video);
  } catch (err: any) {
    error.value = String(err?.message ?? err);
  } finally {
    busy.value = false;
  }
}

const extractCurrent = () =>
  run(async (video) => {
    frames.value.push(await captureCurrent(video));
  });

const extractInterval = () =>
  run(async (video) => {
    const original = video.currentTime;
    const timestamps = computeTimestamps({
      duration: video.duration,
      interval: interval.value,
      maxFrames: maxFrames.value,
    });
    for (const time of timestamps) {
      await seekTo(video, time);
      frames.value.push(await captureCurrent(video));
    }
    await seekTo(video, original);
  });

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

async function downloadZip() {
  const zip = new JSZip();
  frames.value.forEach((f) => zip.file(f.name, f.blob));
  const base = videoName.value.replace(/\.[^./\\]+$/, '') || 'video';
  downloadBlob(await zip.generateAsync({ type: 'blob' }), `${base}_frames.zip`);
}

function removeFrame(frame: Frame) {
  URL.revokeObjectURL(frame.url);
  frames.value = frames.value.filter((f) => f !== frame);
}
</script>

<template>
  <div>
    <div mx-auto max-w-600px>
      <c-file-upload
        :title="t('tools.video-frame-extractor.texts.title-drag-and-drop-a-video-here-or-click-to-select-a-file')"
        accept="video/*"
        @file-upload="onFileUploaded"
      />
    </div>

    <div v-if="videoUrl" mt-4>
      <video ref="videoRef" :src="videoUrl" controls max-h-400px w-full @error="error = t('tools.video-frame-extractor.texts.tag-cannot-read')" />

      <div mt-3 flex flex-wrap items-center justify-center gap-3>
        <n-radio-group v-model:value="format">
          <n-radio value="png">PNG</n-radio>
          <n-radio value="jpg">JPG</n-radio>
        </n-radio-group>
        <c-button :disabled="busy" @click="extractCurrent">
          {{ t('tools.video-frame-extractor.texts.tag-extract-current-frame') }}
        </c-button>
      </div>

      <div mt-3 flex flex-wrap items-center justify-center gap-3>
        <n-form-item :label="t('tools.video-frame-extractor.texts.label-every-seconds')" label-placement="left" :show-feedback="false">
          <n-input-number-i18n v-model:value="interval" :min="0.1" :step="1" />
        </n-form-item>
        <n-form-item :label="t('tools.video-frame-extractor.texts.label-max-frames')" label-placement="left" :show-feedback="false">
          <n-input-number-i18n v-model:value="maxFrames" :min="1" :max="1000" />
        </n-form-item>
        <c-button :disabled="busy" @click="extractInterval">
          {{ t('tools.video-frame-extractor.texts.tag-extract-frames-at-interval') }}
        </c-button>
        <n-spin v-if="busy" size="small" />
      </div>
    </div>

    <c-alert v-if="error" type="error" mt-3>{{ error }}</c-alert>

    <div v-if="frames.length" mt-4>
      <div mb-2 flex items-center justify-between>
        <span>{{ t('tools.video-frame-extractor.texts.tag-frames', { count: frames.length }) }}</span>
        <div flex flex-wrap gap-2>
          <c-button @click="downloadZip">{{ t('tools.video-frame-extractor.texts.tag-download-zip') }}</c-button>
          <c-button @click="revokeFrames">{{ t('tools.video-frame-extractor.texts.tag-clear') }}</c-button>
        </div>
      </div>
      <div grid gap-3 style="grid-template-columns: repeat(auto-fill, minmax(200px, 1fr))">
        <c-card v-for="frame in frames" :key="frame.url">
          <img :src="frame.url" :alt="frame.name" w-full rounded />
          <div mt-1 text-center text-sm>{{ formatTimestamp(frame.time) }}</div>
          <div mt-2 flex flex-wrap justify-center gap-2>
            <c-button size="small" @click="downloadBlob(frame.blob, frame.name)">
              {{ t('tools.video-frame-extractor.texts.tag-download') }}
            </c-button>
            <c-button size="small" @click="removeFrame(frame)">{{ t('tools.video-frame-extractor.texts.tag-remove') }}</c-button>
          </div>
        </c-card>
      </div>
    </div>
  </div>
</template>
