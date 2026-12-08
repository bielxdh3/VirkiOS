<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import Bolt from '~icons/tabler/bolt';
import Download from '~icons/tabler/download';
import FileZip from '~icons/tabler/file-zip';
import Refresh from '~icons/tabler/refresh';
import PlayerStop from '~icons/tabler/player-stop';
import AlertCircle from '~icons/tabler/alert-circle';
import FileAlert from '~icons/tabler/file-alert';
import Lock from '~icons/tabler/lock';
import { useKeepFocus } from '../../kit/keep-focus';

const props = withDefaults(
  defineProps<{
    /** The verb on the main button, e.g. "Comprimir". */
    action: string;
    /** The same verb while it runs, e.g. "Comprimindo". */
    running?: string;
    /** What gets downloaded, e.g. "PDF" gives "Baixar PDF". */
    kind: string;
    /** Replaces "add a {kind}" when the tool takes something else than what it gives back. */
    addHint?: string;
    pending?: number;
    done?: number;
    failed?: number;
    locked?: number;
    /** Some finished results were made with other options. */
    stale?: boolean;
    busy?: boolean;
    /** Live tools: the result is behind the options. The download waits, and this text says why. */
    updating?: string;
    /** Which item is being processed (1-based) and how many in this run. */
    current?: number;
    total?: number;
    /** e.g. "8,1 MB → cerca de 2,4 MB" */
    estimate?: string;
    /** Total files in the list (locked ones included). */
    files?: number;
    /** The tool cannot run here (e.g. a missing browser capability): the run buttons stay disabled. */
    blocked?: boolean;
    /** What to say when files are there but nothing can run yet (default: unlock the file). */
    idleHint?: string;
    /** Replaces the "files could not be read" summary when the failure is not about the files. */
    failedText?: string;
  }>(),
  { pending: 0, done: 0, failed: 0, locked: 0, files: 0, blocked: false, idleHint: undefined, failedText: undefined, stale: false, busy: false, updating: undefined, current: 0, total: 0, running: undefined, estimate: undefined },
);
const emit = defineEmits<{ (e: 'run'): void; (e: 'cancel'): void; (e: 'download-all'): void; (e: 'download-zip'): void; (e: 'download-one'): void }>();

const { t, te } = useI18n();
const root = ref<HTMLElement>();
useKeepFocus(root, '[data-test^="download"]:not(:disabled)');
// What an empty list asks for. A tool may bring its own sentence; so may a kind, because one template cannot agree
// with every noun ("um PDF", "uma imagem").
const emptyHint = computed(() => {
  const own = `vkParts.action.addFileKind.${props.kind}`;
  return props.addHint ?? (te(own) ? t(own) : t('vkParts.action.addFile', { kind: props.kind }));
});
// Past this many files browsers block the separate downloads, so the .zip becomes the main button.
const ZIP_FIRST_ABOVE = 5;
const zipFirst = computed(() => props.done > ZIP_FIRST_ABOVE);
const usable = computed(() => props.pending + props.done + props.failed);
</script>

<template>
  <div ref="root" class="vk-act">
    <!-- The download button stays where it was, so a quick update does not shuffle the row. -->
    <template v-if="updating">
      <n-button type="primary" disabled data-test="download-one"><template #icon><Download aria-hidden="true" /></template>{{ t('vkParts.action.downloadOne', { kind }) }}</n-button>
      <n-button data-test="cancel" @click="emit('cancel')">
        <template #icon><PlayerStop aria-hidden="true" /></template>
        {{ t('vkParts.action.cancel') }}
      </n-button>
      <span class="vk-est vk-muted">{{ updating }}</span>
    </template>

    <template v-else-if="busy">
      <n-button data-test="cancel" @click="emit('cancel')">
        <template #icon><PlayerStop aria-hidden="true" /></template>
        {{ t('vkParts.action.cancel') }}
      </n-button>
      <span class="vk-est vk-muted">{{ t('vkParts.action.running', { action: running ?? action, n: Math.min(current, total), total }) }}</span>
    </template>

    <template v-else-if="files === 0">
      <n-button type="primary" disabled data-test="run"><template #icon><Bolt aria-hidden="true" /></template>{{ action }}</n-button>
      <span class="vk-est vk-muted">{{ emptyHint }}</span>
    </template>

    <template v-else-if="usable === 0">
      <n-button type="primary" disabled data-test="run"><template #icon><Bolt aria-hidden="true" /></template>{{ action }}</n-button>
      <span v-if="locked" class="vk-est vk-warn"><Lock aria-hidden="true" /> {{ t('vkParts.action.needPassword', locked) }}</span>
      <span v-else class="vk-est vk-muted">{{ idleHint ?? t('vkParts.action.unlock') }}</span>
    </template>

    <template v-else-if="stale">
      <n-button type="primary" :disabled="blocked" data-test="rerun" @click="emit('run')">
        <template #icon><Refresh aria-hidden="true" /></template>
        {{ t('vkParts.action.again', { action }) }}
      </n-button>
      <span class="vk-est vk-warn" data-test="stale"><AlertCircle aria-hidden="true" /> {{ t('vkParts.action.optionsChanged') }}</span>
    </template>

    <template v-else>
      <template v-if="done === 1">
        <n-button type="primary" data-test="download-one" @click="emit('download-one')"><template #icon><Download aria-hidden="true" /></template>{{ t('vkParts.action.downloadOne', { kind }) }}</n-button>
      </template>
      <template v-else-if="done > 1 && !zipFirst">
        <n-button type="primary" data-test="download-all" @click="emit('download-all')"><template #icon><Download aria-hidden="true" /></template>{{ t('vkParts.action.downloadAll') }}</n-button>
        <n-button data-test="download-zip" @click="emit('download-zip')"><template #icon><FileZip aria-hidden="true" /></template>{{ t('vkParts.action.downloadZip') }}</n-button>
      </template>
      <template v-else-if="zipFirst">
        <n-button type="primary" data-test="download-zip" @click="emit('download-zip')"><template #icon><FileZip aria-hidden="true" /></template>{{ t('vkParts.action.downloadZip') }}</n-button>
        <n-button data-test="download-all" @click="emit('download-all')"><template #icon><Download aria-hidden="true" /></template>{{ t('vkParts.action.downloadAll') }}</n-button>
      </template>
      <n-button v-if="pending" :type="done ? 'default' : 'primary'" :disabled="blocked" data-test="run" @click="emit('run')">
        <template #icon><Bolt aria-hidden="true" /></template>
        {{ done ? t('vkParts.action.newOnes', { action }) : action }}
      </n-button>
      <span v-if="pending && estimate" class="vk-est" data-test="estimate">{{ estimate }}</span>
      <n-button v-if="!done && !pending" type="primary" disabled data-test="run"><template #icon><Bolt aria-hidden="true" /></template>{{ action }}</n-button>
    </template>

    <span v-if="failed && !busy && !updating && files" class="vk-est vk-warn vk-inline" data-test="failed"><FileAlert aria-hidden="true" /> {{ failedText ?? t('vkParts.action.failed', failed) }}</span>
    <span v-if="locked && !busy && usable > 0" class="vk-est vk-warn vk-inline" data-test="locked"><Lock aria-hidden="true" /> {{ t('vkParts.action.needPassword', locked) }}</span>
  </div>
</template>

<style scoped>
.vk-act {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.vk-est {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  margin-left: auto;
  font-size: 13px;
  color: var(--vk-text-2);
}

.vk-inline {
  width: auto;
  margin-left: 0;
}

.vk-muted {
  color: var(--vk-text-2);
}

.vk-warn {
  color: var(--vk-warn);
}

.vk-act :deep(.n-button) {
  min-height: 44px;
}

@media (max-width: 640px) {
  .vk-est {
    width: 100%;
    margin-left: 0;
  }
}
</style>
