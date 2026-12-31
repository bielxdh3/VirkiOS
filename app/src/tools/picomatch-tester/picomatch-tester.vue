<script setup lang="ts">
import { useI18n } from 'vue-i18n';
const { t } = useI18n();
import { useITStorage, useQueryParamOrStorage } from '@/composable/queryParams';
import picomatch from 'picomatch';

const pattern = useQueryParamOrStorage({ name: 'pattern', storageName: 'pico:p', defaultValue: '*.js' });
const batchInput = useITStorage(
  'pico:sample',
  `index.js
foo.txt
src/app.js
README.md`,
);

const options = useITStorage('pico:opts', {
  nocase: false,
  dot: false,
  noext: false,
  noglobstar: false,
  contains: false,
  strictSlashes: false,
});

const patternResult = computed(() => {
  try {
    return { regex: picomatch.makeRe(pattern.value, options.value), error: '' };
  } catch (e: any) {
    return { regex: null, error: e?.message ?? String(e) };
  }
});

const regex = computed(() => patternResult.value.regex);
const patternError = computed(() => patternResult.value.error);

const matcher = computed(() => {
  try {
    return picomatch(pattern.value, options.value);
  } catch {
    return null;
  }
});

const batchLines = computed(() => batchInput.value.split(/\r?\n/).filter((l) => l.trim().length > 0));

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function highlightDiff(line: string) {
  if (!matcher.value) {
    return escapeHtml(line);
  }
  const re = regex.value;
  if (!re) {
    return escapeHtml(line);
  }

  const m = line.match(re);
  if (!m) {
    return `<span class="no-match">${escapeHtml(line)}</span>`;
  }

  const match = m[0];
  const idx = line.indexOf(match);
  if (idx === -1) {
    return escapeHtml(line);
  }

  return (
    `<span class="pre">${escapeHtml(line.slice(0, idx))}</span>` +
    `<span class="hit">${escapeHtml(match)}</span>` +
    `<span class="post">${escapeHtml(line.slice(idx + match.length))}</span>`
  );
}

const batchResults = computed(() =>
  batchLines.value.map((line) => ({
    line,
    isMatch: matcher.value ? matcher.value(line) : false,
    html: highlightDiff(line),
  })),
);
</script>

<template>
  <div>
    <NForm label-placement="left">
      <NFormItem :label="t('tools.picomatch-tester.texts.label-pattern')">
        <NInput
          v-model:value="pattern"
          :placeholder="t('tools.picomatch-tester.texts.placeholder-enter-a-glob-pattern-like-js')"
        />
      </NFormItem>

      <NAlert v-if="patternError" type="error" :bordered="false" mb-2>
        Invalid pattern: {{ patternError }}
      </NAlert>

      <NFormItem :label="t('tools.picomatch-tester.texts.label-options')">
        <n-space justify="center">
          <NCheckbox v-model:checked="options.nocase">{{
            t('tools.picomatch-tester.texts.tag-case-insensitive')
          }}</NCheckbox>
          <NCheckbox v-model:checked="options.dot">{{
            t('tools.picomatch-tester.texts.tag-match-dotfiles')
          }}</NCheckbox>
          <NCheckbox v-model:checked="options.noext"> No Extglob (like +(a|b)) </NCheckbox>
          <NCheckbox v-model:checked="options.noglobstar">{{
            t('tools.picomatch-tester.texts.tag-no-nested-directories-with-globstars')
          }}</NCheckbox>
          <NCheckbox v-model:checked="options.contains">{{
            t('tools.picomatch-tester.texts.tag-allows-glob-to-match-any-part-of-the-given-string-s')
          }}</NCheckbox>
          <NCheckbox v-model:checked="options.strictSlashes">{{
            t('tools.picomatch-tester.texts.tag-don-t-match-trailing-slashes-with-single-stars')
          }}</NCheckbox>
        </n-space>
      </NFormItem>

      <NFormItem :label="t('tools.picomatch-tester.texts.label-generated-regex')">
        <input-copyable :value="regex ? regex.toString() : 'Invalid pattern'" />
      </NFormItem>

      <NFormItem :label="t('tools.picomatch-tester.texts.label-test-lines-one-per-line')" label-placement="top">
        <NInput
          v-model:value="batchInput"
          type="textarea"
          :placeholder="t('tools.picomatch-tester.texts.placeholder-enter-one-string-per-line')"
          :autosize="{ minRows: 6 }"
        />
      </NFormItem>

      <div v-if="!patternError" class="pico-batch-results">
        <div v-for="(r, i) in batchResults" :key="i" class="batch-line">
          <NAlert :type="r.isMatch ? 'success' : 'error'" :bordered="false">
            <div class="diff-line" v-html="r.html" />
          </NAlert>
        </div>
      </div>
    </NForm>
  </div>
</template>

<style lang="less">
.pico-batch-results {
  margin-top: 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;

  .diff-line {
    font-family: monospace;
    white-space: pre-wrap;

    .pre {
      opacity: 0.6;
    }

    .post {
      opacity: 0.6;
    }

    .hit {
      background: #7d7b72;
      padding: 0 2px;
      border-radius: 2px;
      color: white;
    }

    .no-match {
      opacity: 0.5;
    }
  }
}
</style>
