<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import TextareaCopyable from '@/components/TextareaCopyable.vue';
import { useQueryParam } from '@/composable/queryParams';
import { decodeMimeWords, encodeMimeWord } from './mime-converter.service';

const { t } = useI18n();

const encodedInput = useQueryParam({ tool: 'mime-conv', name: 'decode', defaultValue: '' });
const decodeResult = computed(() => decodeMimeWords(encodedInput.value));
const decodedOutput = computed(() => decodeResult.value.value);
const decodeError = computed(() =>
  decodeResult.value.error ? t('tools.mime-converter.texts.error-invalid-encoded-word') : '',
);

const rawInput = useQueryParam({ tool: 'mime-conv', name: 'encode', defaultValue: '' });
const encodedQOutput = computed(() => encodeMimeWord(rawInput.value, 'Q'));
const encodedBOutput = computed(() => encodeMimeWord(rawInput.value, 'B'));
</script>

<template>
  <div>
    <c-card :title="t('tools.mime-converter.texts.title-encode-string-in-encoded-word-format')">
      <c-input-text
        v-model:value="rawInput"
        multiline
        :placeholder="t('tools.mime-converter.texts.placeholder-put-your-string-here')"
        rows="5"
        :label="t('tools.mime-converter.texts.label-string-to-encode')"
        raw-text
        mb-5
      />

      <div>
        <h3>{{ t('tools.mime-converter.texts.tag-quotted-printable-encoded-string') }}</h3>
        <TextareaCopyable
          :value="encodedQOutput"
          :placeholder="
            t(
              'tools.mime-converter.texts.placeholder-the-quotted-printable-encoded-version-of-your-string-will-be-here',
            )
          "
          mb-5
        />
      </div>

      <div>
        <h3>{{ t('tools.mime-converter.texts.tag-base64-encoded-string') }}</h3>
        <TextareaCopyable
          :value="encodedBOutput"
          :placeholder="
            t('tools.mime-converter.texts.placeholder-the-base64-encoded-version-of-your-string-will-be-here')
          "
          mb-5
        />
      </div>
    </c-card>

    <c-card :title="t('tools.mime-converter.texts.title-decode-string-in-encoded-word-format')">
      <c-input-text
        v-model:value="encodedInput"
        multiline
        :placeholder="t('tools.mime-converter.texts.placeholder-your-encoded-string')"
        rows="5"
        :label="t('tools.mime-converter.texts.label-encoded-string-to-decode')"
        mb-5
      />

      <div>
        <h3>{{ t('tools.mime-converter.texts.tag-decoded-string') }}</h3>
        <c-alert v-if="decodeError" type="error" mb-5>
          {{ decodeError }}
        </c-alert>
        <TextareaCopyable
          v-else
          :value="decodedOutput"
          :placeholder="t('tools.mime-converter.texts.placeholder-the-decoded-string-will-be-here')"
          mb-5
        />
      </div>
    </c-card>
  </div>
</template>
