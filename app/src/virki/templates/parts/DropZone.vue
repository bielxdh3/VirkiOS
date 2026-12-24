<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import Clipboard from '~icons/tabler/clipboard';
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
const dropZone = ref<HTMLDivElement>();
const over = ref(false);
const added = ref('');
const clipboardSupported = ref(false);
const readingClipboard = ref(false);

const acceptAttr = computed(() => [...(props.accept?.ext ?? []).map((e) => (e.startsWith('.') ? e : `.${e}`)), ...(props.accept?.mime ?? [])].join(','));

const mimeExtensions: Record<string, string> = {
  'application/csv': '.csv',
  'application/json': '.json',
  'application/pdf': '.pdf',
  'application/xml': '.xml',
  'application/x-ndjson': '.jsonl',
  'application/x-yaml': '.yaml',
  'application/yaml': '.yaml',
  'audio/aac': '.aac',
  'audio/flac': '.flac',
  'audio/mp4': '.m4a',
  'audio/mpeg': '.mp3',
  'audio/ogg': '.ogg',
  'audio/opus': '.opus',
  'audio/wav': '.wav',
  'audio/webm': '.webm',
  'audio/x-wav': '.wav',
  'image/avif': '.avif',
  'image/bmp': '.bmp',
  'image/gif': '.gif',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/svg+xml': '.svg',
  'image/tiff': '.tif',
  'image/webp': '.webp',
  'text/csv': '.csv',
  'text/html': '.html',
  'text/markdown': '.md',
  'text/plain': '.txt',
  'text/xml': '.xml',
  'video/3gpp2': '.3g2',
  'video/3gpp': '.3gp',
  'video/mp4': '.mp4',
  'video/mpeg': '.mpg',
  'video/ogg': '.ogv',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
  'video/x-m4v': '.m4v',
  'video/x-matroska': '.mkv',
  'video/x-msvideo': '.avi',
  'video/x-ms-wmv': '.wmv',
};

function isTextMime(type: string) {
  return type.startsWith('text/') || ['application/json', 'application/csv', 'application/x-ndjson', 'application/x-yaml', 'application/yaml', 'application/xml'].includes(type);
}

const textExtensions = new Set(['.csv', '.json', '.jsonl', '.md', '.markdown', '.txt', '.xml', '.yaml', '.yml']);

function isTextExtension(extension: string) {
  const normalized = extension.toLowerCase();
  return textExtensions.has(normalized.startsWith('.') ? normalized : `.${normalized}`);
}

function acceptsPastedText() {
  const accept = props.accept;
  if (!accept) {
    return true;
  }
  if (accept.magic?.length) {
    return false;
  }
  const acceptsTextMime = accept.mime.length === 0 || accept.mime.some(isTextMime);
  const acceptsTextExtension = accept.ext.length === 0 || accept.ext.some(isTextExtension);
  return acceptsTextMime && acceptsTextExtension;
}

function makeTextFile(text: string) {
  const extensions = (props.accept?.ext ?? []).map((extension) => extension.startsWith('.') ? extension.toLowerCase() : `.${extension.toLowerCase()}`);
  const allowedTextMime = props.accept?.mime.find(isTextMime);
  const acceptedTextExtension = extensions.find(isTextExtension);
  const type = allowedTextMime && !allowedTextMime.endsWith('/*')
    ? allowedTextMime
    : acceptedTextExtension
      ? Object.entries(mimeExtensions).find(([mime, extension]) => isTextMime(mime) && extension === acceptedTextExtension)?.[0] ?? 'text/plain'
      : 'text/plain';
  const extension = extensions.find((value) => value === mimeExtensions[type]) ?? acceptedTextExtension ?? mimeExtensions[type] ?? '.txt';
  return new File([text], `pasted${extension}`, { type });
}

function makeClipboardFile(blob: Blob, type: string) {
  const acceptedExtension = props.accept?.ext[0];
  const extension = mimeExtensions[type] ?? (acceptedExtension ? acceptedExtension.startsWith('.') ? acceptedExtension : `.${acceptedExtension}` : '.bin');
  return new File([blob], `pasted${extension}`, { type });
}

async function take(list: FileList | File[] | null | undefined, fromClipboard = false) {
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
    const said = fromClipboard
      ? accepted.length === 1 ? t('vkParts.drop.pastedOne', { name: accepted[0].name }) : t('vkParts.drop.pastedMany', { n: accepted.length })
      : accepted.length === 1 ? t('vkParts.drop.addedOne', { name: accepted[0].name }) : t('vkParts.drop.addedMany', { n: accepted.length });
    if (fromClipboard) {
      notice({ text: said, tone: 'info' });
    }
    // The browser reports only what really changed, so clearing and refilling at once says nothing the second time:
    // a repeated message gets a no-break space, which is heard the same and counts as a change.
    if (!fromClipboard) {
      added.value = added.value === said ? `${said} ` : said;
    }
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

function openInput() {
  input.value?.click();
}

function onZoneKeydown(event: KeyboardEvent) {
  if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) {
    return;
  }
  event.preventDefault();
  openInput();
}

function isEditableTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest('input:not([type="file"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]'));
}

function onPaste(event: ClipboardEvent) {
  if (isEditableTarget(event.target) || !dropZone.value) {
    return;
  }
  const target = event.target instanceof Element ? event.target.closest('[data-clipboard-drop-zone]') : null;
  const zones = document.querySelectorAll('[data-clipboard-drop-zone]');
  if (target ? target !== dropZone.value : zones[0] !== dropZone.value) {
    return;
  }
  const data = event.clipboardData;
  if (!data) {
    return;
  }
  const files = [...data.files];
  for (const item of data.items) {
    if (item.kind !== 'file') {
      continue;
    }
    const file = item.getAsFile();
    if (file && !files.some((existing) => existing.name === file.name && existing.type === file.type && existing.size === file.size)) {
      files.push(file);
    }
  }
  const text = data.getData('text/plain');
  if (text && acceptsPastedText()) {
    files.push(makeTextFile(text));
  }
  if (!files.length) {
    return;
  }
  event.preventDefault();
  take(files, true);
}

async function pasteFromClipboard() {
  if (readingClipboard.value) {
    return;
  }
  readingClipboard.value = true;
  try {
    const clipboard = navigator.clipboard;
    const files: File[] = [];
    let text = '';
    let hasText = false;
    let readFailed = false;
    if (clipboard.read) {
      try {
        for (const item of await clipboard.read()) {
          let firstFile: File | undefined;
          let acceptedFile: File | undefined;
          for (const type of item.types.filter((value) => value !== 'text/plain' && value !== 'text/html' && value !== 'text/uri-list')) {
            try {
              const file = makeClipboardFile(await item.getType(type), type);
              firstFile ??= file;
              if (await checkFile(file, props.accept, props.limits) === 'ok') {
                acceptedFile = file;
                break;
              }
            }
            catch {
              // Some clipboard formats may be listed but not readable by this browser.
            }
          }
          if (acceptedFile) {
            files.push(acceptedFile);
            continue;
          }
          if (item.types.includes('text/plain')) {
            try {
              const itemText = await (await item.getType('text/plain')).text();
              hasText ||= Boolean(itemText);
              if (itemText && acceptsPastedText()) {
                files.push(makeTextFile(itemText));
                continue;
              }
            }
            catch {
              // Some clipboard formats may be listed but not readable by this browser.
            }
          }
          if (firstFile) {
            files.push(firstFile);
          }
        }
      }
      catch {
        readFailed = true;
      }
    }
    if (!files.length && !hasText && clipboard.readText) {
      text = await clipboard.readText();
    }
    else if (!files.length && !hasText && readFailed) {
      throw new Error('Clipboard read failed');
    }
    if (text && acceptsPastedText()) {
      files.push(makeTextFile(text));
    }
    if (files.length) {
      await take(files, true);
    }
    else {
      notice({ text: t('vkParts.drop.clipboardEmpty'), tone: 'warn' });
    }
  }
  catch {
    notice({ text: t('vkParts.drop.clipboardError'), tone: 'warn' });
  }
  finally {
    readingClipboard.value = false;
  }
}

// A file dropped beside the zone must not make the browser leave the page and open it.
// Only file drags are stopped: text dragged into a field elsewhere on the page keeps working.
const stop = (event: Event) => {
  if ((event as DragEvent).dataTransfer?.types?.includes('Files')) {
    event.preventDefault();
  }
};
onMounted(() => {
  clipboardSupported.value = Boolean(navigator.clipboard?.read || navigator.clipboard?.readText);
  window.addEventListener('paste', onPaste);
  window.addEventListener('dragover', stop);
  window.addEventListener('drop', stop);
});
onUnmounted(() => {
  window.removeEventListener('paste', onPaste);
  window.removeEventListener('dragover', stop);
  window.removeEventListener('drop', stop);
});
</script>

<template>
  <div>
    <div
      ref="dropZone"
      class="vk-drop"
      role="group"
      tabindex="0"
      :aria-label="t('vkParts.drop.zoneLabel')"
      :class="{ 'vk-drop-over': over, 'vk-drop-big': big }"
      data-vk-entrance
      data-clipboard-drop-zone
      @click="input?.click()"
      @keydown="onZoneKeydown"
      @dragenter.prevent="over = true"
      @dragover.prevent="over = true"
      @dragleave.prevent="over = false"
      @drop="onDrop"
    >
      <CloudUpload class="vk-drop-icon" aria-hidden="true" />
      <span>{{ t('vkParts.drop.prompt') }}</span>
      <span class="vk-drop-actions">
        <button type="button" class="vk-drop-action" @click.stop="openInput">{{ t('vkParts.drop.choose') }}</button>
        <span data-test="clipboard-paste-wrapper" @click.stop>
          <button v-if="clipboardSupported" type="button" class="vk-drop-action" data-test="clipboard-paste" :disabled="readingClipboard" :aria-busy="readingClipboard" @click.stop="pasteFromClipboard">
            <Clipboard aria-hidden="true" />
            {{ readingClipboard ? t('vkParts.drop.readingClipboard') : t('vkParts.drop.paste') }}
          </button>
        </span>
      </span>
    </div>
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
  color: var(--vk-brand-text);
}

.vk-drop-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: center;
}

.vk-drop-action {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 4px 8px;
  font: inherit;
  color: var(--vk-brand-text);
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 4px;
  text-decoration: underline;
  text-underline-offset: 3px;
  touch-action: manipulation;
}

.vk-drop-action:hover:not(:disabled) {
  background: color-mix(in srgb, var(--vk-brand) 8%, transparent);
}

.vk-drop-action:focus-visible,
.vk-drop:focus-visible {
  outline: 2px solid var(--vk-brand);
  outline-offset: 2px;
}

.vk-drop-action:disabled {
  cursor: wait;
  opacity: 0.6;
}

.vk-drop-action :deep(svg) {
  width: 1em;
  height: 1em;
}

.vk-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  opacity: 0;
}
</style>
