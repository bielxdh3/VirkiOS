<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { ref } from 'vue';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { gifDuration } from './gif-duration';

import ffmpegClassWorkerUrl from '@ffmpeg/ffmpeg/worker?worker&url';
// Shipped with the app (single-threaded ESM build). The worker above is a module worker, so it `import()`s the core.
import ffmpegCoreUrl from '@ffmpeg/core?url';
import ffmpegWasmUrl from '@ffmpeg/core/wasm?url';

const { t } = useI18n();

const logs = ref<string[]>([]);

const ffmpeg = new FFmpeg();
ffmpeg.on('log', ({ message }) => {
  logs.value.push(message);
});

const loading = ref(false);
const error = ref('');
const loop = ref(5);

async function loadFFmpeg() {
  if (!ffmpeg.loaded) {
    await ffmpeg.load({
      coreURL: ffmpegCoreUrl,
      wasmURL: ffmpegWasmUrl,
      classWorkerURL: ffmpegClassWorkerUrl,
    });
  }
}

async function onFileUploaded(gifFile: File) {
  loading.value = true;
  error.value = '';

  try {
    await loadFFmpeg();

    const inputName = 'input.gif';
    const outputName = 'output.mp4';

    const buffer = new Uint8Array(await gifFile.arrayBuffer());
    if (!buffer) {
      return;
    }
    // -stream_loop loses the last frame's delay, so the repeats are listed with the real duration.
    const entry = `file ${inputName}\nduration ${gifDuration(buffer)}\n`;
    await ffmpeg.writeFile('list.txt', entry.repeat(loop.value + 1));
    // Writing transfers the bytes to the worker, so this comes after reading them.
    await ffmpeg.writeFile(inputName, buffer);
    // A failed run must not hand out the previous video.
    await ffmpeg.deleteFile(outputName).catch(() => {});

    const code = await ffmpeg.exec([
      '-f',
      'concat',
      '-i',
      'list.txt',
      '-movflags',
      'faststart',
      '-pix_fmt',
      'yuv420p',
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      outputName,
    ]);
    if (code !== 0) {
      throw new Error(`FFmpeg exited with code ${code}`);
    }

    const data = await ffmpeg.readFile(outputName);
    const blob = new Blob([data as BlobPart], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `${gifFile.name.replace(/\.gif$/, '')}.mp4`;
    a.click();

    URL.revokeObjectURL(url);
  } catch (err: any) {
    error.value = `${t('tools.gif-to-mp4.texts.tag-cannot-convert')} (${err})`;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div>
    <n-space justify="center" mb-1>
      <n-form-item :label="t('tools.gif-to-mp4.texts.label-stream-loop')" label-placement="left">
        <n-input-number-i18n v-model:value="loop" :min="1" />
      </n-form-item>
    </n-space>

    <div style="flex: 0 0 100%">
      <div mx-auto max-w-600px>
        <c-file-upload
          :title="t('tools.gif-to-mp4.texts.title-drag-and-drop-gif-here-or-click-to-select-a-file')"
          accept=".gif"
          @file-upload="onFileUploaded"
        />
      </div>
    </div>

    <div mt-3 flex justify-center>
      <c-alert v-if="error" type="error">
        {{ error }}
      </c-alert>
      <n-spin v-if="loading" size="small" />
    </div>

    <c-card :title="t('tools.gif-to-mp4.texts.title-logs')">
      <pre>{{ logs.join('\n') }}</pre>
    </c-card>
  </div>
</template>
