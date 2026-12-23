<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed, reactive, ref } from 'vue';
import { extractYoutubeId, getThumbnailUrls } from './youtube-thumbnail.service';

const { t } = useI18n();

const input = ref('');
const videoId = computed(() => extractYoutubeId(input.value));
const thumbnails = computed(() => (videoId.value ? getThumbnailUrls(videoId.value) : []));
// Not every video has every size (maxresdefault in particular); hide the ones that fail to load.
const failed = reactive<Record<string, boolean>>({});

function onError(url: string) {
  failed[url] = true;
}
</script>

<template>
  <div>
    <c-input-text
      v-model:value="input"
      :placeholder="t('tools.youtube-thumbnail.texts.placeholder-youtube-url-or-video-id')"
      :label="t('tools.youtube-thumbnail.texts.label-youtube-url-or-video-id')"
      label-position="top"
      clearable
      raw-text
      mb-4
    />

    <c-alert v-if="input.trim() && !videoId" type="warning">
      {{ t('tools.youtube-thumbnail.texts.tag-invalid-url') }}
    </c-alert>

    <div v-if="videoId" flex flex-col gap-3>
      <div>
        {{ t('tools.youtube-thumbnail.texts.tag-video-id') }} <code>{{ videoId }}</code>
      </div>
      <c-card v-for="{ quality, url } in thumbnails" :key="quality" :title="quality">
        <div v-if="failed[url]" op-70>{{ t('tools.youtube-thumbnail.texts.tag-not-available') }}</div>
        <template v-else>
          <img :src="url" :alt="quality" max-w-full rounded @error="onError(url)" />
          <div mt-2 flex flex-wrap gap-2>
            <c-button :href="url" target="_blank" rel="noopener noreferrer">
              {{ t('tools.youtube-thumbnail.texts.tag-open') }}
            </c-button>
            <c-button :href="url" :download="`${videoId}-${quality}.jpg`" target="_blank" rel="noopener noreferrer">
              {{ t('tools.youtube-thumbnail.texts.tag-download') }}
            </c-button>
          </div>
        </template>
      </c-card>
    </div>
  </div>
</template>
