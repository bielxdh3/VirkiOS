<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { ActivityLevel, Gender } from '@finegym/fitness-calc';
import {
  type FitnessFormula,
  type FitnessInputs,
  calculateFitness,
  convertMeasurement,
  convertWeight,
} from './fitness-computer.service';

const { t } = useI18n();

const unitSystem = ref<'metric' | 'us'>('metric');

const gender = ref<Gender>('male');
const age = ref<number | null>(30);

const heightInput = ref<number | null>(180);
const weightInput = ref<number | null>(75);
const neckInput = ref<number | null>(40);
const waistInput = ref<number | null>(80);
const hipInput = ref<number | null>(95);

watch(unitSystem, (newValue) => {
  const toUs = newValue === 'us';
  heightInput.value = convertMeasurement(heightInput.value, toUs);
  waistInput.value = convertMeasurement(waistInput.value, toUs);
  hipInput.value = convertMeasurement(hipInput.value, toUs);
  neckInput.value = convertMeasurement(neckInput.value, toUs);
  weightInput.value = convertWeight(weightInput.value, toUs);
});

const formula = ref<FitnessFormula>('bmr');

const formulaOptions = [
  { label: t('tools.fitness-computer.texts.label-bmr'), value: 'bmr' },
  { label: t('tools.fitness-computer.texts.label-tdee-calories'), value: 'tdee' },
  { label: t('tools.fitness-computer.texts.label-bmi'), value: 'bmi' },
  { label: t('tools.fitness-computer.texts.label-ideal-weight'), value: 'idealWeight' },
  { label: t('tools.fitness-computer.texts.label-body-fat-us-navy'), value: 'bodyFatUS' },
  { label: t('tools.fitness-computer.texts.label-body-fat-bmi'), value: 'bodyFatBMI' },
  { label: t('tools.fitness-computer.texts.label-max-heart-rate'), value: 'maxHR' },
];

const activity = ref<ActivityLevel>('moderate');

const inputs = computed<FitnessInputs>(() => ({
  unitSystem: unitSystem.value,
  formula: formula.value,
  gender: gender.value,
  activity: activity.value,
  age: age.value,
  height: heightInput.value,
  weight: weightInput.value,
  neck: neckInput.value,
  waist: waistInput.value,
  hip: hipInput.value,
}));

const computation = computed(() => calculateFitness(inputs.value));
const bmi = computed(() => computation.value.bmi);
const idealWeight = computed(() => computation.value.idealWeight);
const bodyFat = computed(() => computation.value.bodyFat);
const maxHR = computed(() => computation.value.maxHR);
</script>

<template>
  <div>
    <n-form label-width="140px" label-placement="left">
      <n-form-item :label="t('tools.fitness-computer.texts.label-units')">
        <n-radio-group v-model:value="unitSystem">
          <n-radio value="metric">
            {{ t('tools.fitness-computer.texts.tag-metric-kg-cm') }}
          </n-radio>
          <n-radio value="us">
            {{ t('tools.fitness-computer.texts.tag-us-lbs-inches') }}
          </n-radio>
        </n-radio-group>
      </n-form-item>

      <n-form-item :label="t('tools.fitness-computer.texts.label-formula')">
        <n-select v-model:value="formula" :options="formulaOptions" />
      </n-form-item>

      <n-form-item :label="t('tools.fitness-computer.texts.label-gender')">
        <n-radio-group v-model:value="gender">
          <n-radio value="male">
            {{ t('tools.fitness-computer.texts.tag-male') }}
          </n-radio>
          <n-radio value="female">
            {{ t('tools.fitness-computer.texts.tag-female') }}
          </n-radio>
        </n-radio-group>
      </n-form-item>

      <n-form-item :label="t('tools.fitness-computer.texts.label-age')">
        <n-input-number v-model:value="age" :min="1" />
      </n-form-item>

      <n-form-item :label="unitSystem === 'metric' ? 'Height (cm):' : 'Height (in):'">
        <n-input-number v-model:value="heightInput" :min="0" />
      </n-form-item>

      <n-form-item :label="unitSystem === 'metric' ? 'Weight (kg):' : 'Weight (lbs):'">
        <n-input-number v-model:value="weightInput" :min="0" />
      </n-form-item>

      <n-card
        v-if="formula === 'bodyFatUS' || formula === 'bodyFatBMI'"
        :title="t('tools.fitness-computer.texts.title-body-measurements')"
        mb-2
      >
        <n-form-item :label="unitSystem === 'metric' ? 'Neck (cm):' : 'Neck (in):'" label-width="110px">
          <n-input-number v-model:value="neckInput" :min="0" />
        </n-form-item>

        <n-form-item :label="unitSystem === 'metric' ? 'Waist (cm):' : 'Waist (in):'" label-width="110px">
          <n-input-number v-model:value="waistInput" :min="0" />
        </n-form-item>

        <n-form-item v-if="gender === 'female'" :label="unitSystem === 'metric' ? 'Hip (cm):' : 'Hip (in):'">
          <n-input-number v-model:value="hipInput" :min="0" />
        </n-form-item>
      </n-card>

      <template v-if="formula === 'tdee'">
        <n-form-item :label="t('tools.fitness-computer.texts.label-activity-level')">
          <n-select
            v-model:value="activity"
            :options="[
              { label: t('tools.fitness-computer.texts.label-sedentary-little-or-no-exercise'), value: 'sedentary' },
              { label: t('tools.fitness-computer.texts.label-light-exercise-1-3-times-week'), value: 'light' },
              { label: t('tools.fitness-computer.texts.label-moderate-exercise-4-5-times-week'), value: 'moderate' },
              {
                label: t('tools.fitness-computer.texts.label-active-daily-exercise-or-intense-exercise-3-4-times-week'),
                value: 'active',
              },
              {
                label: t('tools.fitness-computer.texts.label-very-active-intense-exercise-6-7-times-week'),
                value: 'very_active',
              },
              {
                label: t('tools.fitness-computer.texts.label-extra-active-very-intense-exercise-daily-or-physical-job'),
                value: 'extra_active',
              },
            ]"
          />
        </n-form-item>
      </template>
    </n-form>

    <n-alert v-if="computation.error" type="error" role="alert" mb-2>
      {{ computation.error }}
    </n-alert>

    <n-card :title="t('tools.fitness-computer.texts.title-results')">
      <template v-if="formula === 'bmr' && computation.bmr !== undefined">
        <input-copyable
          :value="computation.bmr"
          :label="t('tools.fitness-computer.texts.label-bmr-kcal-day')"
          label-position="left"
          mb-1
        />
      </template>

      <template v-if="formula === 'tdee' && computation.tdee !== undefined">
        <input-copyable
          :value="computation.tdee"
          :label="t('tools.fitness-computer.texts.label-tdee-calories-kcal-day')"
          label-position="left"
          mb-1
        />
      </template>

      <template v-if="formula === 'bmi' && bmi">
        <input-copyable
          :value="bmi.value.toFixed(2)"
          :label="t('tools.fitness-computer.texts.label-bmi')"
          label-position="left"
          label-width="150px"
          mb-1
        />
        <input-copyable
          :value="bmi.category"
          :label="t('tools.fitness-computer.texts.label-bmi-category')"
          label-position="left"
          label-width="150px"
          mb-1
        />
        <input-copyable
          :value="bmi.healthyMin"
          :label="t('tools.fitness-computer.texts.label-healthy-range-min')"
          label-position="left"
          label-width="150px"
          mb-1
        />
        <input-copyable
          :value="bmi.healthyMax"
          :label="t('tools.fitness-computer.texts.label-healthy-range-max')"
          label-position="left"
          label-width="150px"
          mb-1
        />
      </template>

      <template v-if="formula === 'idealWeight' && idealWeight">
        <input-copyable
          :value="idealWeight.average.toFixed(1)"
          :label="t('tools.fitness-computer.texts.label-ideal-weight')"
          label-position="left"
          label-width="140px"
          mb-1
        />
        <input-copyable
          :value="idealWeight.devine.toFixed(1)"
          :label="t('tools.fitness-computer.texts.label-devine-1974')"
          label-position="left"
          label-width="140px"
          mb-1
        />
        <input-copyable
          :value="idealWeight.hamwi.toFixed(1)"
          :label="t('tools.fitness-computer.texts.label-hamwi-1964')"
          label-position="left"
          label-width="140px"
          mb-1
        />
        <input-copyable
          :value="idealWeight.miller.toFixed(1)"
          :label="t('tools.fitness-computer.texts.label-miller-1983')"
          label-position="left"
          label-width="140px"
          mb-1
        />
        <input-copyable
          :value="idealWeight.robinson.toFixed(1)"
          :label="t('tools.fitness-computer.texts.label-robinson-1983')"
          label-position="left"
          label-width="140px"
          mb-1
        />
      </template>

      <template v-if="(formula === 'bodyFatUS' || formula === 'bodyFatBMI') && bodyFat">
        <input-copyable
          :value="bodyFat.percentage.toFixed(1)"
          :label="t('tools.fitness-computer.texts.label-body-fat')"
          label-position="left"
          label-width="120px"
          mb-1
        />
        <input-copyable
          :value="bodyFat.fatMass.toFixed(1)"
          :label="t('tools.fitness-computer.texts.label-fat-mass')"
          label-position="left"
          label-width="120px"
          mb-1
        />
        <input-copyable
          :value="bodyFat.leanMass.toFixed(1)"
          :label="t('tools.fitness-computer.texts.label-lean-mass')"
          label-position="left"
          label-width="120px"
          mb-1
        />
      </template>

      <template v-if="formula === 'maxHR' && maxHR">
        <input-copyable
          :value="maxHR.maxHeartRate"
          :label="t('tools.fitness-computer.texts.label-max-heart-rate-bpm')"
          label-position="left"
          label-width="160px"
          mb-1
        />
        <input-copyable
          v-for="(zone, index) in maxHR.zones"
          :key="index"
          :value="zone.text"
          :label="zone.name"
          label-position="left"
          label-width="160px"
          mb-1
        />
      </template>
    </n-card>
  </div>
</template>