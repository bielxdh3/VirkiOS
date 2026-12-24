<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import Download from '~icons/tabler/download';
import FileAlert from '~icons/tabler/file-alert';
import FileTypePdf from '~icons/tabler/file';
import Loader from '~icons/tabler/loader-2';
import Lock from '~icons/tabler/lock';
import X from '~icons/tabler/x';
import { useKeepFocus } from '../../kit/keep-focus';
import { formatBytes, percentSaved } from './format';
import type { VkFileItem } from './types';
import WhyBox from './WhyBox.vue';

const props = defineProps<{ item: VkFileItem }>();
const emit = defineEmits<{ (e: 'remove'): void; (e: 'download'): void; (e: 'unlock', password: string): void }>();

const { t, locale } = useI18n();
const password = ref('');
const empty = ref(false);
const uid = useId();
const root = ref<HTMLElement>();
useKeepFocus(root, '[data-test="download"]');
const whyId = `vk-why-${uid}`;

const running = computed(() => props.item.status === 'running');
const hasWhy = computed(() => ['same', 'error', 'locked'].includes(props.item.status));
const f = (n: number) => formatBytes(n, locale.value);
// "−40%" smaller, "+100%" bigger, nothing when the percentage rounds to zero.
const change = computed(() => {
  const { size, sizeAfter } = props.item;
  if (sizeAfter === undefined || size <= 0) {
    return '';
  }
  const grew = sizeAfter > size;
  const percent = grew ? Math.round((sizeAfter / size - 1) * 100) : percentSaved(size, sizeAfter);
  return percent ? `${grew ? '+' : '−'}${percent}%` : '';
});

const why = computed(() => {
  const { status, why: own, wrongPassword } = props.item;
  if (status === 'locked') {
    return wrongPassword
      ? { what: t('vkParts.locked.wrongWhat'), todo: t('vkParts.locked.wrongTodo'), role: 'alert' as const }
      : { what: t('vkParts.locked.what'), todo: t('vkParts.locked.todo'), role: 'status' as const };
  }
  if (status === 'same') {
    return { what: own?.what ?? t('vkParts.same.what'), todo: own?.todo ?? t('vkParts.same.todo'), role: 'status' as const };
  }
  return { what: own?.what ?? t('vkParts.error.what'), todo: own?.todo ?? t('vkParts.error.todo'), details: own?.details, role: 'status' as const };
});

function unlock() {
  if (!password.value) {
    empty.value = true;
    return;
  }
  empty.value = false;
  emit('unlock', password.value);
}
</script>

<template>
  <div
    ref="root"
    class="vk-file"
    :class="{ 'vk-file-why': hasWhy, 'vk-file-warn': item.status === 'error' || item.status === 'locked', 'vk-file-stale': item.stale }"
    :data-file-id="item.id"
    :data-status="item.status"
  >
    <Lock v-if="item.status === 'locked'" class="vk-file-icon vk-warn" aria-hidden="true" />
    <FileAlert v-else-if="item.status === 'error'" class="vk-file-icon vk-warn" aria-hidden="true" />
    <FileTypePdf v-else class="vk-file-icon" aria-hidden="true" />

    <span class="vk-file-name">
      <span class="vk-file-label" :title="item.name">{{ item.name }}</span>
      <span v-if="item.stale" class="vk-sr">{{ t('vkParts.file.stale') }}</span>
      <span v-if="item.status === 'locked'" class="vk-file-tag vk-warn">{{ item.wrongPassword ? t('vkParts.locked.wrong') : t('vkParts.locked.tag') }}</span>
    </span>

    <span v-if="item.status === 'locked'" class="vk-pw">
      <n-input
        v-model:value="password"
        type="password"
        size="small"
        :placeholder="t('vkParts.locked.placeholder')"
        :status="item.wrongPassword || empty ? 'warning' : undefined"
        :input-props="{ 'aria-label': t('vkParts.locked.label', { name: item.name }), 'aria-describedby': whyId, 'aria-invalid': item.wrongPassword || empty ? 'true' : undefined }"
        @keydown.enter="unlock"
      />
      <n-button size="small" type="primary" data-test="unlock" @click="unlock">{{ t('vkParts.locked.unlock') }}</n-button>
    </span>
    <span v-else-if="item.status === 'error'" class="vk-file-size vk-warn">{{ item.why?.tag ?? t('vkParts.error.tag') }}</span>
    <span v-else-if="item.status === 'same'" class="vk-file-size">{{ f(item.size) }} · {{ t('vkParts.same.tag') }}</span>
    <span v-else-if="item.status === 'done' && item.sizeAfter !== undefined" class="vk-file-size">
      {{ f(item.size) }} → <span class="vk-new">{{ f(item.sizeAfter) }}</span><span v-if="change" class="vk-pct">{{ change }}</span>
    </span>
    <span v-else class="vk-file-size">{{ f(item.size) }}</span>

    <span class="vk-file-acts">
      <span v-if="running" class="vk-icon-btn" role="status" :aria-label="t('vkParts.file.working')"><Loader class="vk-spin" aria-hidden="true" /></span>
      <template v-else>
        <button v-if="item.status === 'done' || item.status === 'same'" type="button" class="vk-icon-btn vk-dl" :title="t('vkParts.file.download')" :aria-label="t('vkParts.file.downloadNamed', { name: item.name })" data-test="download" @click="emit('download')">
          <Download aria-hidden="true" />
        </button>
        <button type="button" class="vk-icon-btn" :title="t('vkParts.file.remove')" :aria-label="t('vkParts.file.removeNamed', { name: item.name })" data-test="remove" @click="emit('remove')">
          <X aria-hidden="true" />
        </button>
      </template>
    </span>

    <div v-if="running" class="vk-prog" role="progressbar" :aria-valuenow="Math.round((item.progress ?? 0) * 100)" aria-valuemin="0" aria-valuemax="100" :aria-label="t('vkParts.file.working')">
      <div :style="{ width: `${Math.round((item.progress ?? 0) * 100)}%` }" />
    </div>

    <div v-if="hasWhy" :id="whyId" class="vk-file-whybox">
      <WhyBox :what="why.what" :todo="why.todo" :role="why.role" :details="'details' in why ? why.details : undefined" tone="warn">
        <slot name="why-actions" :item="item" />
      </WhyBox>
    </div>
  </div>
</template>

<style scoped>
.vk-file {
  position: relative;
  display: grid;
  grid-template-columns: 22px 1fr auto auto;
  gap: 12px;
  align-items: center;
  min-height: 48px;
  padding: 0 14px;
  overflow: hidden;
  font-size: 13.5px;
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius);
}

.vk-file-why {
  padding: 12px 14px;
  row-gap: 10px;
}

.vk-file-warn {
  border-color: color-mix(in srgb, var(--vk-warn) 45%, transparent);
}

.vk-file-icon {
  font-size: 20px;
  color: #ff6b6b;
}

.vk-warn {
  color: var(--vk-warn);
}

.vk-file-name {
  display: flex;
  gap: 6px;
  align-items: baseline;
  min-width: 0;
}

/* Only the name gives way (with an ellipsis); the tag next to it is never cut. */
.vk-file-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vk-file-tag {
  flex-shrink: 0;
  white-space: nowrap;
  font-size: 12.5px;
}

.vk-file-size {
  font-size: 12.5px;
  color: var(--vk-text-2);
  text-align: right;
}

.vk-new {
  font-weight: 500;
  color: var(--vk-ok);
}

.vk-pct {
  display: inline-block;
  padding: 1px 6px;
  margin-left: 6px;
  font-size: 11.5px;
  color: var(--vk-ok);
  background: color-mix(in srgb, var(--vk-ok) 12%, transparent);
  border-radius: 6px;
}

.vk-file-stale .vk-file-size,
.vk-file-stale .vk-dl {
  opacity: 0.45;
}

.vk-file-acts {
  display: flex;
  gap: 4px;
  align-items: center;
}

.vk-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  font-size: 17px;
  color: var(--vk-text-2);
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
}

.vk-icon-btn:hover {
  color: var(--vk-text);
  background: var(--vk-surface-active);
}

.vk-icon-btn:focus-visible {
  outline: 2px solid var(--vk-brand);
  outline-offset: 1px;
}

.vk-dl {
  color: var(--vk-brand-text);
  border-color: var(--vk-surface-2);
}

.vk-spin {
  animation: vk-spin 0.8s linear infinite;
  color: var(--vk-brand-text);
}

@keyframes vk-spin {
  to {
    transform: rotate(360deg);
  }
}

.vk-prog {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 2px;
}

.vk-prog div {
  height: 100%;
  background: var(--vk-brand);
  transition: width 0.25s linear;
}

.vk-pw {
  display: flex;
  gap: 6px;
  align-items: center;
}

.vk-file-whybox {
  grid-column: 2 / -1;
}

@media (max-width: 640px) {
  .vk-file {
    grid-template-columns: 22px 1fr auto;
    padding: 8px 12px;
  }

  .vk-file-size {
    grid-column: 2;
    text-align: left;
  }

  /* Narrow screens: the name gets the whole line and the tag drops below it,
     so neither one is squeezed down to a few letters. */
  .vk-file-name {
    flex-wrap: wrap;
    row-gap: 2px;
  }

  .vk-file-label {
    flex: 1 1 100%;
  }

  .vk-file-acts {
    grid-row: 1 / 3;
    grid-column: 3;
  }

  .vk-pw {
    flex-wrap: wrap;
    grid-column: 1 / -1;
  }

  .vk-file-whybox {
    grid-column: 1 / -1;
  }

  .vk-icon-btn {
    width: 44px;
    height: 44px;
  }

  .vk-pw :deep(.n-button),
  .vk-pw :deep(.n-input) {
    min-height: 44px;
  }
}
</style>
