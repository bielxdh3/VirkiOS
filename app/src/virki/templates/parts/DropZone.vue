<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import CloudUpload from '~icons/tabler/cloud-upload';
import { checkFile } from '../../kit/file-check';
import type { FileAccept, FileLimits } from '../../kit/file-check';
import { useToasts } from '../../kit/toasts';

const props = withDefaults(defineProps<{ accept?: FileAccept; limits?: FileLimits & { maxFiles?: number }; big?: boolean; multiple?: boolean }>(), {
  accept: undefined,
  limits: undefined,
  big: false,
  multiple: true,
});
const emit = defineEmits<{ (e: 'files', files: File[]): void }>();

const { t } = useI18n();
const { notice } = useToasts();
const input = ref<HTMLInputElement>();
const over = ref(false);
const added = ref('');

const acceptAttr = computed(() => [...(props.accept?.ext ?? []).map((e) => (e.startsWith('.') ? e : `.${e}`)), ...(props.accept?.mime ?? [])].join(','));

async function take(list: FileList | File[] | null | undefined) {
  const files = [...(list ?? [])];
  const good: File[] = [];
  const wrong: string[] = [];
  const big: string[] = [];
  for (const file of files) {
    const result = await checkFile(file, props.accept, props.limits);
    if (result === 'ok') {
      good.push(file);
    }
    else {
      (result === 'grande' ? big : wrong).push(file.name);
    }
  }
  if (wrong.length) {
    notice({ text: wrong.length === 1 ? t('vkParts.drop.wrongOne', { name: wrong[0] }) : t('vkParts.drop.wrongMany', { n: wrong.length }), tone: 'warn' });
  }
  if (big.length) {
    notice({ text: big.length === 1 ? t('vkParts.drop.bigOne', { name: big[0] }) : t('vkParts.drop.bigMany', { n: big.length }), tone: 'warn' });
  }
  const max = props.multiple ? props.limits?.maxFiles : 1;
  const accepted = max ? good.slice(0, max) : good;
  if (max && good.length > max && props.multiple) {
    notice({ text: t('vkParts.drop.tooMany', { max }), tone: 'warn' });
  }
  if (accepted.length) {
    emit('files', accepted);
    // The list changes away from the focused button: say what arrived.
    const said = accepted.length === 1 ? t('vkParts.drop.addedOne', { name: accepted[0].name }) : t('vkParts.drop.addedMany', { n: accepted.length });
    // The browser reports only what really changed, so clearing and refilling at once says nothing the second time:
    // a repeated message gets a no-break space, which is heard the same and counts as a change.
    added.value = added.value === said ? `${said} ` : said;
  }
}

function onChange(event: Event) {
  const el = event.target as HTMLInputElement;
  take(el.files);
  el.value = '';
}
function onDrop(event: DragEvent) {
  event.preventDefault();
  event.stopPropagation();
  over.value = false;
  take(event.dataTransfer?.files);
}

// A file dropped beside the zone must not make the browser leave the page and open it.
// Only file drags are stopped: text dragged into a field elsewhere on the page keeps working.
const stop = (event: Event) => {
  if ((event as DragEvent).dataTransfer?.types?.includes('Files')) {
    event.preventDefault();
  }
};
onMounted(() => {
  window.addEventListener('dragover', stop);
  window.addEventListener('drop', stop);
});
onUnmounted(() => {
  window.removeEventListener('dragover', stop);
  window.removeEventListener('drop', stop);
});
</script>

<template>
  <div>
    <button
      type="button"
      class="vk-drop"
      :class="{ 'vk-drop-over': over, 'vk-drop-big': big }"
      data-vk-entrance
      @click="input?.click()"
      @dragenter.prevent="over = true"
      @dragover.prevent="over = true"
      @dragleave.prevent="over = false"
      @drop="onDrop"
    >
      <CloudUpload class="vk-drop-icon" aria-hidden="true" />
      <span>{{ t('vkParts.drop.prompt') }} <b>{{ t('vkParts.drop.choose') }}</b></span>
    </button>
    <input ref="input" type="file" class="vk-hidden" :multiple="multiple" :accept="acceptAttr" tabindex="-1" aria-hidden="true" data-test="file-input" @change="onChange">
    <span class="vk-sr" aria-live="polite">{{ added }}</span>
  </div>
</template>

<style scoped>
.vk-drop {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 150px;
  padding: 0 16px;
  font: inherit;
  color: var(--vk-text-2);
  text-align: center;
  cursor: pointer;
  background: var(--vk-surface);
  border: 1.5px dashed var(--vk-surface-2);
  border-radius: var(--vk-radius);
  transition: border-color 0.2s, background 0.2s, transform 0.3s var(--vk-ease), height 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}

.vk-drop-big {
  height: 220px;
}

.vk-drop:hover,
.vk-drop-over {
  background: color-mix(in srgb, var(--vk-brand) 6%, transparent);
  border-color: var(--vk-brand);
}

.vk-drop-over {
  transform: scale(1.005);
}

.vk-drop:focus-visible {
  outline: 2px solid var(--vk-brand);
  outline-offset: 2px;
}

.vk-drop-icon {
  font-size: 30px;
  color: var(--vk-brand);
}

.vk-drop b {
  font-weight: 500;
  color: var(--vk-brand);
}

.vk-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  opacity: 0;
}
</style>
