<!--
  Security checklist: adaptado de MyIP (https://github.com/jason5ng32/MyIP,
  frontend/components/advanced-tools/SecurityChecklist.vue, commit bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf).
  Copyright (c) jason5ng32. Licenca AGPL-3.0 (https://www.gnu.org/licenses/agpl-3.0.html).
  Adaptacao: componentes shadcn/Tailwind do MyIP trocados por Naive UI, store/analytics/conta removidos,
  progresso salvo em localStorage; conteudo em data/*.json (en e pt-BR, do MyIP). Sem chamadas de rede.
-->
<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import {
  type ChecklistCategory,
  type Filter,
  FILTERS,
  PRIORITIES,
  type Priority,
  type Progress,
  countItems,
  dataLocaleFor,
  filterItems,
  markOf,
  toggleCheck,
  toggleIgnore,
} from './security-checklist.service';

const { t, locale } = useI18n();

const dataFiles = import.meta.glob<ChecklistCategory[]>('./data/*.json', { import: 'default' });

const categories = ref<ChecklistCategory[]>([]);
const loading = ref(true);
async function load() {
  loading.value = true;
  const loader = dataFiles[`./data/${dataLocaleFor(locale.value)}.json`] ?? dataFiles['./data/en.json'];
  categories.value = await loader();
  loading.value = false;
}
onMounted(load);
watch(locale, load);

const progress = useStorage<Progress>('security-checklist:progress', {});

const currentSlug = ref('authentication');
const current = computed(() => categories.value.find((c) => c.slug === currentSlug.value) ?? categories.value[0]);
const filter = ref<Filter>('all');
const openDetails = ref<Record<string, boolean>>({});

const visibleItems = computed(() => (current.value ? filterItems(current.value.checklist, progress.value, filter.value) : []));

const count = (action: 'total' | 'ignored' | 'checked' | 'percentage', category = 'all', priority?: Priority) =>
  countItems(categories.value, progress.value, { action, category, priority });

const totals = computed(() => {
  const total = count('total');
  const checked = count('checked');
  const ignored = count('ignored');
  return { total, checked, ignored, unchecked: total - checked - ignored };
});

const priorityTagType = { Basic: 'info', Essential: 'success', Optional: 'default', Advanced: 'warning' } as const;

function resetAll() {
  progress.value = {};
  filter.value = 'all';
}
</script>

<template>
  <div>
    <c-card mb-4>
      <p>{{ t('tools.security-checklist.note') }}</p>
      <p>{{ t('tools.security-checklist.note2') }}</p>
      <n-text depth="3" text-xs>{{ t('tools.security-checklist.credit') }}</n-text>
    </c-card>

    <n-spin v-if="loading" />

    <template v-else-if="current">
      <c-card mb-4 :title="t('tools.security-checklist.progress')">
        <n-space mb-4 align="center" justify="space-between">
          <n-space>
            <n-statistic :label="t('tools.security-checklist.total')" :value="totals.total" />
            <n-statistic :label="t('tools.security-checklist.checked')" :value="totals.checked" />
            <n-statistic :label="t('tools.security-checklist.ignored')" :value="totals.ignored" />
            <n-statistic :label="t('tools.security-checklist.unchecked')" :value="totals.unchecked" />
          </n-space>
          <n-popconfirm @positive-click="resetAll">
            <template #trigger>
              <n-button secondary type="error">{{ t('tools.security-checklist.reset') }}</n-button>
            </template>
            {{ t('tools.security-checklist.reset') }}?
          </n-popconfirm>
        </n-space>

        <n-space :wrap-item="false" justify="space-around" mb-4>
          <n-progress
            v-for="priority in PRIORITIES"
            :key="priority"
            type="circle"
            :percentage="count('percentage', 'all', priority)"
            :stroke-width="10"
            style="width: 90px"
          >
            <n-text text-xs>{{ t(`tools.security-checklist.${priority.toLowerCase()}`) }}</n-text>
          </n-progress>
        </n-space>

        <div v-for="category in categories" :key="category.slug" flex items-center gap-3 text-sm>
          <span class="min-w-40 shrink-0 truncate">{{ category.title }}</span>
          <n-progress
            type="line"
            :percentage="count('percentage', category.slug)"
            :height="8"
            :show-indicator="false"
            status="success"
            style="flex: 1"
          />
        </div>
      </c-card>

      <div class="checklist-grid">
        <n-space vertical :size="6">
          <n-button
            v-for="category in categories"
            :key="category.slug"
            block
            :secondary="category.slug === current.slug"
            :type="category.slug === current.slug ? 'success' : 'default'"
            class="category-button"
            @click="currentSlug = category.slug"
          >
            <span class="truncate">{{ category.title }}</span>
            <template #icon>
              <icon-mdi-check-circle v-if="count('percentage', category.slug) === 100" />
            </template>
            <span ml-2 text-xs op-70>
              {{ count('checked', category.slug) }}/{{ count('total', category.slug) - count('ignored', category.slug) }}
            </span>
          </n-button>
        </n-space>

        <c-card>
          <h2 m-0 mb-2>{{ current.title }}</h2>
          <p op-80>{{ current.description }}</p>
          <c-collapse v-if="current.intro" :title="t('tools.security-checklist.details')" mb-4>
            <c-markdown :markdown="current.intro" />
          </c-collapse>

          <n-radio-group v-model:value="filter" mb-4 size="small">
            <n-radio-button v-for="f in FILTERS" :key="f" :value="f">
              {{
                t(
                  `tools.security-checklist.${
                    { all: 'show-all', unchecked: 'show-unchecked', checked: 'show-checked', ignored: 'show-ignored' }[f]
                  }`,
                )
              }}
            </n-radio-button>
          </n-radio-group>

          <div v-for="item in visibleItems" :key="item.slug" class="checklist-item">
            <div flex items-start gap-3>
              <n-checkbox
                :checked="markOf(progress, item.slug) === 'checked'"
                :disabled="markOf(progress, item.slug) === 'ignored'"
                @update:checked="progress = toggleCheck(progress, item.slug)"
              />
              <div flex-1 :class="{ 'line-through op-50': markOf(progress, item.slug) === 'ignored' }">
                <span cursor-pointer @click="openDetails[item.slug] = !openDetails[item.slug]">{{ item.point }}</span>
              </div>
              <n-tag size="small" round :type="priorityTagType[item.priority]">
                {{ t(`tools.security-checklist.${item.priority.toLowerCase()}`) }}
              </n-tag>
              <n-switch
                size="small"
                :value="markOf(progress, item.slug) === 'ignored'"
                :aria-label="t('tools.security-checklist.ignore')"
                @update:value="progress = toggleIgnore(progress, item.slug)"
              >
                <template #checked>{{ t('tools.security-checklist.ignore') }}</template>
                <template #unchecked>{{ t('tools.security-checklist.ignore') }}</template>
              </n-switch>
            </div>
            <div v-show="openDetails[item.slug]" class="checklist-details" text-sm op-80>
              <c-markdown :markdown="item.details" />
            </div>
          </div>
        </c-card>
      </div>
    </template>
  </div>
</template>

<style scoped>
.checklist-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}
@media (min-width: 768px) {
  .checklist-grid {
    grid-template-columns: 1fr 2fr;
  }
}
.category-button :deep(.n-button__content) {
  justify-content: space-between;
  width: 100%;
}
.checklist-item {
  padding: 10px 0;
  border-bottom: 1px solid rgba(128, 128, 128, 0.2);
}
.checklist-details {
  padding: 8px 0 0 32px;
}
</style>
