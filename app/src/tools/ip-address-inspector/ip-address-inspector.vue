<!--
  IP address inspector: adaptado da calculadora de IP do MyIP (https://github.com/jason5ng32/MyIP,
  common/ip-math.js e frontend/utils/features/ip-calc.js, commit bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf).
  Copyright (c) jason5ng32. Licenca AGPL-3.0 (https://www.gnu.org/licenses/agpl-3.0.html).
  Adaptacao: componentes shadcn/Tailwind do MyIP trocados por Naive UI; so a logica local, sem chamadas de rede.
-->
<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { inspect, toRows } from './ip-address-inspector.service';
import { useQueryParamOrStorage } from '@/composable/queryParams';

const { t } = useI18n();
const base = 'tools.ip-address-inspector';

const query = useQueryParamOrStorage({ name: 'q', storageName: 'ip-address-inspector:q', defaultValue: '192.168.1.0/24' });

const result = computed(() => inspect(query.value));
const rows = computed(() =>
  toRows(result.value).map((row) => ({
    label: t(`${base}.rows.${row.key}`),
    value: row.localize ? t(`${base}.${row.localize}.${row.value}`) : row.value,
    key: row.key,
  })),
);
const validationRules = [{ message: t(`${base}.invalid`), validator: (value: string) => value.trim() === '' || inspect(value).kind !== 'invalid' }];
</script>

<template>
  <div>
    <c-card mb-4>
      <p>{{ t(`${base}.note`) }}</p>
      <n-text depth="3" text-xs>{{ t(`${base}.credit`) }}</n-text>
    </c-card>

    <c-input-text
      v-model:value="query"
      :label="t(`${base}.input-label`)"
      :placeholder="t(`${base}.input-placeholder`)"
      :validation-rules="validationRules"
      raw-text
      clearable
      mb-4
    />

    <n-divider v-if="rows.length" />

    <input-copyable
      v-for="row in rows"
      :key="row.key"
      :label="row.label"
      label-position="left"
      label-width="160px"
      label-align="right"
      :value="row.value"
      mb-2
    />
  </div>
</template>
