<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import * as _ from 'es-toolkit/compat';
import {
  convertFlameToLux,
  convertFootCandlesToLux,
  convertLuxToFlame,
  convertLuxToFootCandles,
  convertLuxToNox,
  convertLuxToPhot,
  convertNoxToLux,
  convertPhotToLux,
} from './illuminance-converter.service';

const { t } = useI18n();

type IlluminanceScale = 'lux' | 'footcandles' | 'nox' | 'phot' | 'flame';

const invalidInput = ref(false);

const units = reactive<
  Record<
    string | IlluminanceScale,
    { title: string; unit: string; ref: number | null; toLux: (v: number) => number; fromLux: (v: number) => number }
  >
>({
  lux: {
    title: 'Lux',
    unit: 'lx',
    ref: 20000,
    toLux: _.identity,
    fromLux: _.identity,
  },
  footcandles: {
    title: 'Foot-Candles',
    unit: 'ft*c, fc',
    ref: 0,
    toLux: convertFootCandlesToLux,
    fromLux: convertLuxToFootCandles,
  },
  nox: {
    title: 'Nox',
    unit: 'nox',
    ref: 0,
    toLux: convertNoxToLux,
    fromLux: convertLuxToNox,
  },
  phot: {
    title: 'Phot',
    unit: 'ph',
    ref: 0,
    toLux: convertPhotToLux,
    fromLux: convertLuxToPhot,
  },
  flame: {
    title: 'Flame',
    unit: 'flame',
    ref: 0,
    toLux: convertFlameToLux,
    fromLux: convertLuxToFlame,
  },
});

function update(key: IlluminanceScale, value: number | null) {
  units[key].ref = value;
  if (value === null || !Number.isFinite(value) || value < 0) {
    invalidInput.value = true;
    Object.values(units).forEach((unit) => {
      unit.ref = null;
    });
    return;
  }

  invalidInput.value = false;
  const luxs = units[key].toLux(value) ?? 0;

  Object.entries(units)
    .filter(([unitKey]) => unitKey !== key)
    .forEach(([unitKey, { fromLux }]) => {
      units[unitKey].ref = Math.floor((fromLux(luxs) ?? 0) * 1000000) / 1000000;
    });
}

update('lux', units.lux.ref);
</script>

<template>
  <div>
    <n-alert v-if="invalidInput" type="error" role="alert" mb-3>
      {{ t('tools.illuminance-converter.texts.message-invalid-number') }}
    </n-alert>
    <n-input-group v-for="[key, { title, unit }] in Object.entries(units)" :key="key" mb-3 w-full>
      <n-input-group-label style="width: 100px">
        {{ title }}
      </n-input-group-label>

      <n-input-number
        :value="units[key].ref"
        style="flex: 1"
        @update:value="(value: number | null) => update(key as IlluminanceScale, value)"
      />

      <n-input-group-label style="width: 75px">
        {{ unit }}
      </n-input-group-label>
    </n-input-group>
  </div>
</template>
