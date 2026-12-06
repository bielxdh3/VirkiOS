<script setup lang="ts">
import { useLatest } from '../../kit/use-latest';
import { NInput } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { h } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{ columns: string[]; rows: string[][] }>();
const emit = defineEmits<{ (e: 'update:rows', rows: string[][]): void }>();
const latest = useLatest(() => props.rows);

const { t } = useI18n();
const editing = ref<{ r: number; c: number } | null>(null);
const draft = ref('');
// The newest rows are kept locally so edits made in the same tick build on each other.

function begin(r: number, c: number) {
  editing.value = { r, c };
  draft.value = latest.value[r]?.[c] ?? '';
}
function commit() {
  const e = editing.value;
  editing.value = null;
  if (!e || (latest.value[e.r]?.[e.c] ?? '') === draft.value) {
    return;
  }
  latest.value = latest.value.map((row, i) => (i === e.r ? row.map((cell, j) => (j === e.c ? draft.value : cell)) : row));
  emit('update:rows', latest.value);
}
const cancel = () => (editing.value = null);

const data = computed(() => props.rows.map((row, i) => ({ __i: i, ...Object.fromEntries(row.map((cell, j) => [`c${j}`, cell])) })));
const tableColumns = computed<DataTableColumns<Record<string, unknown>>>(() =>
  props.columns.map((name, c) => ({
    key: `c${c}`,
    title: name,
    minWidth: 120,
    ellipsis: { tooltip: true },
    render: (row) => {
      const r = row.__i as number;
      const value = String(row[`c${c}`] ?? '');
      if (editing.value?.r === r && editing.value.c === c) {
        return h('div', { 'data-editing': '' }, h(NInput, {
          value: draft.value,
          size: 'small',
          autofocus: true,
          inputProps: { 'aria-label': t('vkParts.data.edit', { column: name, row: r + 1, value }) },
          'onUpdate:value': (v: string) => (draft.value = v),
          onBlur: commit,
          onKeydown: (event: KeyboardEvent) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commit();
            }
            else if (event.key === 'Escape') {
              event.preventDefault();
              cancel();
            }
          },
        }));
      }
      return h('button', {
        type: 'button',
        class: 'vk-cell',
        'data-cell': `${r}-${c}`,
        'aria-label': t('vkParts.data.edit', { column: name, row: r + 1, value: value || t('vkParts.data.empty') }),
        onClick: () => begin(r, c),
      }, value || ' ');
    },
  })),
);
</script>

<template>
  <n-data-table
    class="vk-data"
    size="small"
    :columns="tableColumns"
    :data="data"
    :row-key="(row: Record<string, unknown>) => row.__i as number"
    :pagination="{ pageSize: 50 }"
    :max-height="520"
    :scroll-x="Math.max(480, columns.length * 140)"
    :aria-label="t('vkParts.data.table')"
  />
</template>

<style scoped>
.vk-data :deep(.vk-cell) {
  display: block;
  width: 100%;
  min-height: 28px;
  padding: 2px 4px;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: text;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
}

.vk-data :deep(.vk-cell:hover) {
  border-color: var(--vk-surface-2);
}

.vk-data :deep(.vk-cell:focus-visible) {
  outline: 2px solid var(--vk-brand);
  outline-offset: 1px;
}

@media (max-width: 640px) {
  .vk-data :deep(.vk-cell) {
    min-height: 44px;
  }
}
</style>
