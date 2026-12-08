<script setup lang="ts">
import { useLatest } from '../../kit/use-latest';
import { useI18n } from 'vue-i18n';
import { dust } from '../../kit/dust';
import { focusAfterRemoval } from '../../kit/keep-focus';
import { usePrefsStore } from '../../kit/prefs.store';
import { useToasts } from '../../kit/toasts';
import FileRow from './FileRow.vue';
import type { VkFileItem } from './types';

const props = defineProps<{ items: VkFileItem[] }>();
const emit = defineEmits<{
  (e: 'update:items', items: VkFileItem[]): void;
  (e: 'download', id: string): void;
  (e: 'unlock', payload: { id: string; password: string }): void;
  /** How many removed rows are still leaving; the drop zone grows only when it is 0 and the list is empty. */
  (e: 'ghosts', count: number): void;
  /** The undo toast of a removed file has really gone: nothing can bring it back any more. */
  (e: 'forgotten', id: string): void;
}>();
const latest = useLatest(() => props.items);

const { t } = useI18n();
const prefs = usePrefsStore();
const { undoToast } = useToasts();
const root = ref<HTMLElement>();
// The newest list, kept locally: two undos in one tick must not overwrite each other before the parent re-renders.

interface Ghost { id: string; index: number; height: number; collapsing: boolean }
const ghosts = ref<Ghost[]>([]);
const timers = new Map<string, ReturnType<typeof setTimeout>[]>();

// Timers only: removal never waits for an animation to end.
const LIFETIME = { completas: 1040, reduzidas: 210, desligadas: 30 } as const;

function dropGhost(id: string) {
  timers.get(id)?.forEach(clearTimeout);
  timers.delete(id);
  ghosts.value = ghosts.value.filter((g) => g.id !== id);
  emit('ghosts', ghosts.value.length);
}

// Undo strategy for lists whose order is the order of adding: put the row back by its `seq`, with a ghost slot and the
// particle effect on removal (kept in sync with the parent, which keeps the removed file's result until `forgotten`).
// Lists the user can reorder (TemplateJuntar, PageGrid) keep the removed entry hidden in its slot instead.
const generation = new Map<string, number>();
function remove(item: VkFileItem) {
  if (item.status === 'running') {
    return;
  }
  const index = props.items.findIndex((i) => i.id === item.id);
  if (index < 0) {
    return;
  }
  const row = [...(root.value?.querySelectorAll<HTMLElement>('[data-file-id]') ?? [])].find((el) => el.dataset.fileId === item.id);
  const height = row?.offsetHeight ?? 0;
  if (row) {
    dust(row);
  }
  latest.value = latest.value.filter((i) => i.id !== item.id);
  emit('update:items', latest.value);
  focusAfterRemoval(root.value, '[data-test="remove"]', index);
  ghosts.value.push({ id: item.id, index, height, collapsing: false });
  emit('ghosts', ghosts.value.length);
  const collapse = setTimeout(() => {
    const g = ghosts.value.find((x) => x.id === item.id);
    if (g) {
      g.collapsing = true;
    }
  }, 20);
  timers.set(item.id, [collapse, setTimeout(() => dropGhost(item.id), LIFETIME[prefs.motion])]);

  // Each removal has its own number, so the end of an older toast cannot declare a row forgotten that was removed again.
  const gen = (generation.get(item.id) ?? 0) + 1;
  generation.set(item.id, gen);
  undoToast({
    label: t('vkParts.file.removed', { name: item.name }),
    onClose: () => {
      if (generation.get(item.id) === gen && !latest.value.some((i) => i.id === item.id)) {
        emit('forgotten', item.id);
      }
    },
    onUndo: () => {
      if (latest.value.some((i) => i.id === item.id)) {
        return;
      }
      dropGhost(item.id);
      const next = [...latest.value];
      const at = next.findIndex((i) => i.seq > item.seq);
      next.splice(at < 0 ? next.length : at, 0, item);
      latest.value = next;
      emit('update:items', next);
    },
  });
}

// Removed rows keep their slot (as an empty ghost that shrinks) so the list does not jump.
const rows = computed(() => {
  const list: ({ kind: 'item'; item: VkFileItem } | { kind: 'ghost'; ghost: Ghost })[] = props.items.map((item) => ({ kind: 'item', item }));
  [...ghosts.value].sort((a, b) => a.index - b.index).forEach((ghost) => list.splice(Math.min(ghost.index, list.length), 0, { kind: 'ghost', ghost }));
  return list;
});

onUnmounted(() => timers.forEach((list) => list.forEach(clearTimeout)));
</script>

<template>
  <div v-if="rows.length" ref="root" class="vk-files" role="list" :aria-label="t('vkParts.file.list')">
    <template v-for="row in rows" :key="row.kind === 'item' ? row.item.id : `g-${row.ghost.id}`">
      <div v-if="row.kind === 'ghost'" class="vk-ghost" :class="{ 'vk-ghost-collapse': row.ghost.collapsing }" :style="{ height: `${row.ghost.collapsing ? 0 : row.ghost.height}px` }" aria-hidden="true" />
      <FileRow
        v-else
        role="listitem"
        :item="row.item"
        @remove="remove(row.item)"
        @download="emit('download', row.item.id)"
        @unlock="emit('unlock', { id: row.item.id, password: $event })"
      >
        <template #why-actions="slotProps"><slot name="why-actions" v-bind="slotProps" /></template>
      </FileRow>
    </template>
  </div>
</template>

<style scoped>
.vk-files {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vk-ghost {
  margin-bottom: -8px;
  overflow: hidden;
  transition: height 0.36s cubic-bezier(0.22, 1.1, 0.36, 1) 0.65s;
}
</style>
