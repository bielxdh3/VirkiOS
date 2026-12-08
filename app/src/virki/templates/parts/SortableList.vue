<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import ArrowDown from '~icons/tabler/arrow-down';
import ArrowUp from '~icons/tabler/arrow-up';
import GripVertical from '~icons/tabler/grip-vertical';

interface SortItem { id: string; label: string; hint?: string }
const props = defineProps<{ items: SortItem[]; label?: string }>();
const emit = defineEmits<{ (e: 'update:items', items: SortItem[]): void }>();

const { t } = useI18n();
const root = ref<HTMLElement>();
const announcement = ref('');
const dragId = ref('');

async function move(from: number, to: number, focus?: 'handle' | 'up' | 'down') {
  if (from === to || to < 0 || to >= props.items.length) {
    return;
  }
  const next = [...props.items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  emit('update:items', next);
  announcement.value = t('vkParts.sortable.moved', { name: item.label, n: to + 1, total: next.length });
  if (focus) {
    await nextTick();
    // Moving with the keyboard keeps focus on the same control of the same item.
    const el = [...(root.value?.querySelectorAll<HTMLElement>('[data-item-id]') ?? [])].find((r) => r.dataset.itemId === item.id);
    const target = el?.querySelector<HTMLElement>(`[data-test="${focus}"]:not([disabled])`) ?? el?.querySelector<HTMLElement>('[data-test="handle"]');
    target?.focus();
  }
}

function onHandleKey(event: KeyboardEvent, index: number) {
  if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) {
    return;
  }
  event.preventDefault();
  move(index, index + (event.key === 'ArrowUp' ? -1 : 1), 'handle');
}

function onDrop(targetId: string) {
  const from = props.items.findIndex((i) => i.id === dragId.value);
  const to = props.items.findIndex((i) => i.id === targetId);
  dragId.value = '';
  // Something dragged in from outside (a file from the desktop) is not one of our rows: leave the order alone.
  if (from >= 0) {
    move(from, to);
  }
}
</script>

<template>
  <div ref="root" class="vk-sort">
    <ol class="vk-sort-list" :aria-label="label ?? t('vkParts.sortable.list')">
      <li
        v-for="(item, index) in items"
        :key="item.id"
        class="vk-sort-row"
        :class="{ 'vk-sort-dragging': dragId === item.id }"
        :data-item-id="item.id"
        draggable="true"
        @dragstart="(e: DragEvent) => { dragId = item.id; if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', item.id); } }"
        @dragover.prevent
        @drop.prevent="onDrop(item.id)"
        @dragend="dragId = ''"
      >
        <button
          type="button"
          class="vk-sort-btn vk-sort-handle"
          data-test="handle"
          :aria-label="t('vkParts.sortable.handle', { name: item.label, n: index + 1, total: items.length })"
          :title="t('vkParts.sortable.drag')"
          @keydown="onHandleKey($event, index)"
        >
          <GripVertical aria-hidden="true" />
        </button>
        <span class="vk-sort-n" aria-hidden="true">{{ index + 1 }}</span>
        <span class="vk-sort-label" :title="item.label">{{ item.label }}</span>
        <span v-if="item.hint" class="vk-sort-hint">{{ item.hint }}</span>
        <span class="vk-sort-acts">
          <button type="button" class="vk-sort-btn" data-test="up" :disabled="index === 0" :aria-label="t('vkParts.sortable.up', { name: item.label })" @click="move(index, index - 1, 'up')"><ArrowUp aria-hidden="true" /></button>
          <button type="button" class="vk-sort-btn" data-test="down" :disabled="index === items.length - 1" :aria-label="t('vkParts.sortable.down', { name: item.label })" @click="move(index, index + 1, 'down')"><ArrowDown aria-hidden="true" /></button>
          <slot name="actions" :item="item" :index="index" />
        </span>
      </li>
    </ol>
    <span class="vk-sr" aria-live="polite">{{ announcement }}</span>
  </div>
</template>

<style scoped>
.vk-sort-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.vk-sort-row {
  display: grid;
  grid-template-columns: auto 22px 1fr auto auto;
  gap: 10px;
  align-items: center;
  min-height: 48px;
  padding: 0 10px;
  font-size: 13.5px;
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius);
}

.vk-sort-dragging {
  opacity: 0.5;
}

.vk-sort-n {
  font-size: 12px;
  color: var(--vk-text-2);
  text-align: center;
}

.vk-sort-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vk-sort-hint {
  font-size: 12.5px;
  color: var(--vk-text-2);
}

.vk-sort-acts {
  display: flex;
  gap: 4px;
  align-items: center;
}

.vk-sort-btn {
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

.vk-sort-btn:hover:not(:disabled) {
  color: var(--vk-text);
  background: var(--vk-surface-active);
}

.vk-sort-btn:disabled {
  cursor: not-allowed;
  opacity: 0.35;
}

.vk-sort-btn:focus-visible {
  outline: 2px solid var(--vk-brand);
  outline-offset: 1px;
}

.vk-sort-handle {
  cursor: grab;
}

@media (max-width: 640px) {
  /* Three 44px buttons beside the name leave it a few letters: they go on a second line. */
  .vk-sort-row {
    grid-template-columns: auto minmax(0, 1fr);
    row-gap: 0;
    padding: 6px 10px;
  }

  .vk-sort-handle {
    grid-row: span 2;
  }

  .vk-sort-label {
    padding-top: 4px;
  }

  .vk-sort-acts {
    grid-column: 2;
    justify-content: flex-end;
  }

  .vk-sort-n,
  .vk-sort-hint {
    display: none;
  }

  .vk-sort-btn {
    width: 44px;
    height: 44px;
  }
}
</style>
