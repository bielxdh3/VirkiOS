<script setup lang="ts">
import convert, { type Unit } from 'convert';
import * as unitsconverter from 'units-converter';

const props = withDefaults(
  defineProps<{
    supportedUnits: { [key: string]: { value: string; label: string } };
    defaultUnit: string;
    labelWidth?: string;
    unitMinWidth?: string;
    converterType?: 'convert' | 'frequency' | 'volumeFlowRate' | 'speed' | 'acceleration';
  }>(),
  {
    labelWidth: '150px',
    unitMinWidth: '50px',
    converterType: 'convert',
  },
);
const { supportedUnits, defaultUnit, labelWidth, unitMinWidth, converterType } = toRefs(props);

const SI_PREFIX_NAMES = [
  'quetta',
  'ronna',
  'yotta',
  'zetta',
  'exa',
  'peta',
  'tera',
  'giga',
  'mega',
  'kilo',
  'hecto',
  'deca',
  'deci',
  'centi',
  'milli',
  'micro',
  'nano',
  'pico',
  'femto',
  'atto',
  'zepto',
  'yocto',
  'ronto',
  'quecto',
] as const;

const SI_PREFIX_NAMES_REGEX = new RegExp(`^((square|cubic) )?(${SI_PREFIX_NAMES.join('|')})`);

// Units the `convert` library cannot parse, rounds (MTON, US dry bbl) or gets wrong (dm² as 0.1 m²),
// written as an exact multiple of a unit it gets right.
const LIBRARY_UNITS: Record<string, [string, number]> = {
  'metric tf': ['tf', 1],
  'dm²': ['cm²', 100],
  MTON: ['ft³', 40],
  'US dry bbl': ['in³', 7056],
};

const units = reactive<Record<string, { local_title: string; eng_title: string; unit: string; ref: number | null }>>(
  Object.entries(supportedUnits.value)
    .map(([key, { label, value }]) => ({
      eng_title: value,
      local_title: label,
      unit: key,
      ref: 1,
    }))
    .reduce(
      (prev, current) => ({
        ...prev,
        [current.unit]: current,
      }),
      {},
    ),
);

const excludeSIPrefixes = ref(true);
const invalidInput = ref(false);
const filteredUnits = computed(() => {
  if (!excludeSIPrefixes.value) {
    return Object.entries(units);
  }

  return Object.entries(units).filter(([_, { eng_title }]) => !SI_PREFIX_NAMES_REGEX.test(eng_title));
});

function update(key: string) {
  if (!units[key]) {
    return;
  }
  const value = units[key].ref;
  if (value === null || !Number.isFinite(value)) {
    invalidInput.value = true;
    Object.values(units).forEach((unit) => {
      unit.ref = null;
    });
    return;
  }

  invalidInput.value = false;

  if (converterType.value === 'convert') {
    const [fromUnit, fromFactor] = LIBRARY_UNITS[key] ?? [key, 1];
    const converter = convert(value * fromFactor, fromUnit as Unit);

    Object.entries(units)
      .filter(([unitKey]) => unitKey !== key)
      .forEach(([, { unit }]) => {
        try {
          const [toUnit, toFactor] = LIBRARY_UNITS[unit] ?? [unit, 1];
          units[unit].ref = converter.to(toUnit as Unit) / toFactor;
        } catch (e: any) {
          units[unit].ref = 0;
        }
      });
  } else {
    const mapUnit = (unit: string) => {
      // npm units-converter uses wrong symbol for miles per hour, so we need to fix it
      if (converterType.value === 'speed' && unit === 'mi/h') {
        return 'm/h';
      }
      return unit;
    };
    const converter = unitsconverter[converterType.value](value).from(mapUnit(key));

    Object.entries(units)
      .filter(([unitKey]) => unitKey !== mapUnit(key))
      .forEach(([, { unit }]) => {
        try {
          units[unit].ref = converter.to(mapUnit(unit)).value;
        } catch (e: any) {
          units[unit].ref = 0;
        }
      });
  }
}

update(defaultUnit.value);
</script>

<template>
  <div>
    <n-space justify="center" mb-3>
      <n-checkbox v-model:checked="excludeSIPrefixes">
        {{ $t('tools.UnitsConverter.texts.exclude-si-prefixes') }}
      </n-checkbox>
      <c-link target="_blank" to="/si-prefixes-converter">
        {{ $t('tools.UnitsConverter.text.si-converter') }}
      </c-link>
    </n-space>
    <n-alert v-if="invalidInput" type="error" role="alert" mb-3>
      {{ $t('tools.UnitsConverter.texts.message-invalid-number') }}
    </n-alert>
    <n-input-group v-for="[key, { local_title, unit }] in filteredUnits" :key="key" mb-3 w-full>
      <n-input-group-label :style="{ minWidth: labelWidth }">
        {{ local_title }}
      </n-input-group-label>

      <n-input-number v-model:value="units[key].ref" style="flex: 1" @update:value="() => update(key)" />

      <n-input-group-label :style="{ minWidth: unitMinWidth }">
        {{ unit }}
      </n-input-group-label>
    </n-input-group>
  </div>
</template>
