<script lang="ts" setup>
import * as _ from 'es-toolkit/compat';
import { useI18n } from 'vue-i18n';
import { useToasts } from '../../virki/kit/toasts';

const props = withDefaults(
  defineProps<{
    multiple?: boolean;
    accept?: string;
    title?: string;
    pasteImage?: boolean;
  }>(),
  {
    multiple: false,
    accept: undefined,
    pasteImage: false,
  },
);

const emit = defineEmits<{
  (event: 'filesUpload', files: File[]): void;
  (event: 'fileUpload', file: File): void;
}>();

const { multiple, pasteImage } = toRefs(props);
const { t } = useI18n();
const { notice } = useToasts();

const isOverDropZone = ref(false);
const clipboardSupported = ref(false);
const readingClipboard = ref(false);
const uploadZone = ref<HTMLDivElement | null>(null);

const mimeExtensions: Record<string, string> = {
  'application/json': '.json',
  'application/csv': '.csv',
  'application/pdf': '.pdf',
  'application/xml': '.xml',
  'application/yaml': '.yaml',
  'application/x-yaml': '.yaml',
  'audio/aac': '.aac',
  'audio/flac': '.flac',
  'audio/mp4': '.m4a',
  'audio/mpeg': '.mp3',
  'audio/ogg': '.ogg',
  'audio/opus': '.opus',
  'audio/wav': '.wav',
  'audio/webm': '.webm',
  'audio/x-wav': '.wav',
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
  'image/avif': '.avif',
  'image/bmp': '.bmp',
  'image/gif': '.gif',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/tiff': '.tif',
  'image/webp': '.webp',
  'text/csv': '.csv',
  'text/markdown': '.md',
  'text/plain': '.txt',
  'text/yaml': '.yaml',
};

const textExtensions = new Set(['.csv', '.json', '.jsonl', '.md', '.markdown', '.txt', '.xml', '.yaml', '.yml']);

function isTextMime(type: string) {
  return type.startsWith('text/') || ['application/json', 'application/csv', 'application/x-ndjson', 'application/x-yaml', 'application/yaml', 'application/xml'].includes(type);
}

function isTextExtension(filter: string) {
  return textExtensions.has(filter.toLowerCase());
}

function acceptsPastedText() {
  if (!props.accept || props.accept.split(',').some(filter => filter.trim() === '*/*')) {
    return true;
  }
  return props.accept.split(',').some((value) => {
    const filter = value.trim().toLowerCase();
    return isTextMime(filter) || isTextExtension(filter);
  });
}

function accepts(file: File) {
  if (!props.accept || props.accept.split(',').some(filter => filter.trim() === '*/*')) {
    return true;
  }
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return props.accept.split(',').some((value) => {
    const filter = value.trim().toLowerCase();
    if (filter.startsWith('.')) {
      return name.endsWith(filter);
    }
    if (filter.endsWith('/*')) {
      return type.startsWith(filter.slice(0, -1)) || (!type && Object.entries(mimeExtensions).some(([mime, extension]) => mime.startsWith(filter.slice(0, -1)) && name.endsWith(extension)));
    }
    return type === filter || (!type && name.endsWith(mimeExtensions[filter] ?? '\0'));
  });
}

function makeTextFile(text: string) {
  const filters = props.accept?.split(',').map((filter) => filter.trim().toLowerCase()) ?? [];
  const extension = filters.find(isTextExtension);
  const acceptedMime = filters.find(isTextMime);
  const type = acceptedMime && !acceptedMime.endsWith('/*')
    ? acceptedMime
    : Object.entries(mimeExtensions).find(([, ext]) => ext === extension)?.[0] ?? 'text/plain';
  return new File([text], `pasted${extension ?? mimeExtensions[type] ?? '.txt'}`, { type });
}

function makeClipboardFile(blob: Blob, type: string) {
  return new File([blob], `pasted${mimeExtensions[type] ?? '.bin'}`, { type });
}

function toBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result?.toString() ?? '');
    reader.onerror = (error) => reject(error);
  });
}

const fileInput = ref<HTMLInputElement | null>(null);
const imgPreview = ref<HTMLImageElement | null>(null);
function clearPreview() {
  if (imgPreview.value) {
    imgPreview.value.src = '';
  }
}
async function handlePreview(image: File) {
  if (imgPreview.value) {
    if (image.type?.includes('image/')) {
      imgPreview.value.src = await toBase64(image);
    } else {
      clearPreview();
    }
  }
}

function triggerFileInput() {
  fileInput.value?.click();
}

function handleFileInput(event: Event) {
  const files = (event.target as HTMLInputElement).files;

  handleUpload(files);
}

function handleDrop(event: DragEvent) {
  event.preventDefault();
  const files = event.dataTransfer?.files;

  handleUpload(files);
}

async function handleUpload(files: FileList | File[] | null | undefined, fromClipboard = false) {
  if (_.isNil(files) || _.isEmpty(files)) {
    return;
  }

  const acceptedFiles: File[] = [];
  const rejectedFiles: File[] = [];
  for (const file of Array.from(files)) {
    (accepts(file) ? acceptedFiles : rejectedFiles).push(file);
  }
  if (rejectedFiles.length) {
    const message = rejectedFiles.length === 1
      ? t('vkParts.drop.wrongOne', { name: rejectedFiles[0].name })
      : t('vkParts.drop.wrongMany', { n: rejectedFiles.length });
    notice({ text: message, tone: 'warn' });
  }
  if (!acceptedFiles.length) {
    return;
  }

  clearPreview();

  if (multiple.value) {
    emit('filesUpload', acceptedFiles);
    if (fromClipboard) {
      const message = t('vkParts.drop.pastedMany', { n: acceptedFiles.length });
      notice({ text: message, tone: 'info' });
    }
    return;
  }

  if (acceptedFiles.length > 1) {
    notice({ text: t('vkParts.drop.tooMany', { max: 1 }), tone: 'warn' });
  }
  const file = acceptedFiles[0];
  await handlePreview(file);
  emit('fileUpload', file);
  if (fromClipboard) {
    const message = t('vkParts.drop.pastedOne', { name: file.name });
    notice({ text: message, tone: 'info' });
  }
}

function isEditableTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest('input:not([type="file"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]'));
}

function onPaste(event: ClipboardEvent) {
  if (isEditableTarget(event.target) || !uploadZone.value) {
    return;
  }
  const target = event.target instanceof Element ? event.target.closest('[data-clipboard-drop-zone]') : null;
  const zones = document.querySelectorAll('[data-clipboard-drop-zone]');
  if (target ? target !== uploadZone.value : zones[0] !== uploadZone.value) {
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
  void handleUpload(files, true);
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
              if (accepts(file)) {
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
      await handleUpload(files, true);
    }
    else {
      const message = t('vkParts.drop.clipboardEmpty');
      notice({ text: message, tone: 'warn' });
    }
  }
  catch {
    const message = t('vkParts.drop.clipboardError');
    notice({ text: message, tone: 'warn' });
  }
  finally {
    readingClipboard.value = false;
  }
}

function onZoneKeydown(event: KeyboardEvent) {
  if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) {
    return;
  }
  event.preventDefault();
  triggerFileInput();
}

onMounted(() => {
  clipboardSupported.value = Boolean(navigator.clipboard?.read || navigator.clipboard?.readText);
  window.addEventListener('paste', onPaste);
});
onUnmounted(() => window.removeEventListener('paste', onPaste));
</script>

<template>
  <div
    ref="uploadZone"
    class="flex flex-col cursor-pointer items-center justify-center border-2px border-gray-300 border-opacity-50 rounded-lg border-dashed p-8 transition-colors"
    role="group"
    tabindex="0"
    :aria-label="title || t('vkParts.fileUpload.title')"
    data-test="file-upload"
    data-file-upload-zone
    data-clipboard-drop-zone
    :class="{
      'border-primary border-opacity-100': isOverDropZone,
    }"
    @click="triggerFileInput"
    @keydown="onZoneKeydown"
    @drop.prevent="handleDrop"
    @dragover.prevent
    @dragenter="isOverDropZone = true"
    @dragleave="isOverDropZone = false"
  >
    <input ref="fileInput" type="file" class="hidden" :multiple="multiple" :accept="accept" @change="handleFileInput" />

    <slot>
      <span op-70>
        {{ title || t('vkParts.fileUpload.title') }}
      </span>

      <!-- separator -->
      <div my-4 w-full flex items-center justify-center op-70>
        <div class="h-1px max-w-100px flex-1 bg-gray-300 op-50" />
        <div class="mx-2 text-gray-400">{{ t('vkParts.fileUpload.separator') }}</div>
        <div class="h-1px max-w-100px flex-1 bg-gray-300 op-50" />
      </div>

      <div flex flex-wrap items-center justify-center gap-2>
        <c-button>{{ t('vkParts.fileUpload.browse') }}</c-button>
        <span data-test="clipboard-paste-wrapper" @click.stop>
          <c-button v-if="clipboardSupported" data-test="clipboard-paste" :disabled="readingClipboard" :aria-busy="readingClipboard" @click.stop="pasteFromClipboard">
            {{ readingClipboard ? t('vkParts.drop.readingClipboard') : t('vkParts.drop.paste') }}
          </c-button>
        </span>
      </div>

      <div v-if="pasteImage">
        <!-- separator -->
        <div my-4 w-full flex items-center justify-center op-70>
          <div class="h-1px max-w-100px flex-1 bg-gray-300 op-50" />
          <div class="mx-2 text-gray-400">{{ t('vkParts.fileUpload.separator') }}</div>
          <div class="h-1px max-w-100px flex-1 bg-gray-300 op-50" />
        </div>

        <p>{{ t('vkParts.fileUpload.pasteImage') }}</p>
      </div>
    </slot>
    <div mt-2>
      <img ref="imgPreview" width="150" />
    </div>
  </div>
</template>
