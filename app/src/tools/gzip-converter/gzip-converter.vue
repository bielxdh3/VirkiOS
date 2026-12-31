<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import TextareaCopyable from '@/components/TextareaCopyable.vue';
import { compressText, decompressText } from './gzip-converter.service';

const { t } = useI18n();

const compressedInput = ref('');
const decompression = computed(() => {
  try {
    return { output: decompressText(compressedInput.value), error: '' };
  }
  catch (e: any) {
    return { output: '', error: e.message };
  }
});

const rawInput = ref('');
const compressedGzipOutput = computed(() =>
  rawInput.value ? compressText(rawInput.value, 'gzip') : '',
);
const compressedDeflateOutput = computed(() =>
  rawInput.value ? compressText(rawInput.value, 'deflate') : '',
);
const compressedZlibOutput = computed(() =>
  rawInput.value ? compressText(rawInput.value, 'zlib') : '',
);
</script>

<template>
  <div>
    <c-card :title="t('tools.gzip-converter.texts.title-compress-string')" mb-5>
      <c-input-text
        v-model:value="rawInput"
        multiline
        :placeholder="t('tools.gzip-converter.texts.placeholder-put-your-string-here')"
        rows="5"
        :label="t('tools.gzip-converter.texts.label-string-to-compress')"
        raw-text
        mb-5
      />

      <div>
        <h3>{{ t('tools.gzip-converter.texts.tag-gzip-compressed-string') }}</h3>
        <TextareaCopyable
          :value="compressedGzipOutput"
          :word-wrap="true"
          multiline
          :placeholder="
            t('tools.gzip-converter.texts.placeholder-the-gzip-compressed-version-of-your-string-will-be-here')
          "
          mb-5
        />
      </div>

      <div>
        <h3>{{ t('tools.gzip-converter.texts.tag-zlib-compressed-string') }}</h3>
        <TextareaCopyable
          :value="compressedZlibOutput"
          :word-wrap="true"
          multiline
          :placeholder="
            t('tools.gzip-converter.texts.placeholder-the-zlib-compressed-version-of-your-string-will-be-here')
          "
          mb-5
        />
      </div>

      <div>
        <h3>{{ t('tools.gzip-converter.texts.tag-deflate-compressed-string') }}</h3>
        <TextareaCopyable
          :value="compressedDeflateOutput"
          :word-wrap="true"
          multiline
          :placeholder="
            t('tools.gzip-converter.texts.placeholder-the-deflate-compressed-version-of-your-string-will-be-here')
          "
          mb-5
        />
      </div>
    </c-card>

    <c-card :title="t('tools.gzip-converter.texts.title-decompress-string')">
      <c-input-text
        v-model:value="compressedInput"
        multiline
        :placeholder="t('tools.gzip-converter.texts.placeholder-your-compressed-string')"
        rows="5"
        :label="t('tools.gzip-converter.texts.label-compressed-string-to-decompress')"
        mb-5
      />

      <n-alert v-if="decompression.error" type="error" mb-4>
        {{ decompression.error }}
      </n-alert>

      <div>
        <h3>{{ t('tools.gzip-converter.texts.tag-decompressed-string') }}</h3>
        <TextareaCopyable
          :value="decompression.output"
          :word-wrap="true"
          multiline
          :placeholder="t('tools.gzip-converter.texts.placeholder-the-decompressed-string-will-be-here')"
          mb-5
        />
      </div>
    </c-card>
  </div>
</template>