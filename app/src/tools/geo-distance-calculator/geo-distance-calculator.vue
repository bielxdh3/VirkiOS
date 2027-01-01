<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import SpanCopyable from '@/components/SpanCopyable.vue';
import { calculateGeoDistances } from './geo-distance-calculator.service';
import { useQueryParamOrStorage } from '@/composable/queryParams';

const { t } = useI18n();

const latitude1 = useQueryParamOrStorage({ name: 'lat1', storageName: 'geo-dist:lat1', defaultValue: 0 });
const longitude1 = useQueryParamOrStorage({ name: 'lng1', storageName: 'geo-dist:lng1', defaultValue: 0 });

const latitude2 = useQueryParamOrStorage({ name: 'lat2', storageName: 'geo-dist:lat2', defaultValue: 0 });
const longitude2 = useQueryParamOrStorage({ name: 'lng2', storageName: 'geo-dist:lng2', defaultValue: 0 });

const start = computed(() => ({ latitude: latitude1.value, longitude: longitude1.value }));
const end = computed(() => ({ latitude: latitude2.value, longitude: longitude2.value }));

function isValidCoordinate(value: unknown, limit: number) {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
}

const coordinatesValid = computed(
  () =>
    isValidCoordinate(latitude1.value, 90)
    && isValidCoordinate(longitude1.value, 180)
    && isValidCoordinate(latitude2.value, 90)
    && isValidCoordinate(longitude2.value, 180),
);

function formatCoordinate(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toString() : 'Unknown';
}

const { coords: userCoords } = useGeolocation();

const distances = computed(() => calculateGeoDistances(start.value, end.value));
const distanceValue = (key: 'km' | 'mile' | 'meter' | 'nmi') =>
  computed(() => (distances.value ? distances.value[key].toString() : ''));

const distanceKM = distanceValue('km');
const distanceMile = distanceValue('mile');
const distanceMeter = distanceValue('meter');
const distanceNMI = distanceValue('nmi');
</script>

<template>
  <div>
    <c-card :title="t('tools.geo-distance-calculator.texts.title-distance-computer')" mb-2>
      <n-alert v-if="!distances" type="error" mb-4>
        {{ t('tools.geo-distance-calculator.texts.invalid-coordinates') }}
      </n-alert>

      <n-form-item :label="t('tools.geo-distance-calculator.texts.label-geolocation-1-latitude-longitude')">
        <n-space justify="space-between">
          <n-input-number-i18n
            v-model:value="latitude1"
            :min="-90"
            :max="90"
            :placeholder="t('tools.geo-distance-calculator.texts.placeholder-latitude')"
          />
          <n-input-number-i18n
            v-model:value="longitude1"
            :min="-180"
            :max="180"
            :placeholder="t('tools.geo-distance-calculator.texts.placeholder-longitude')"
          />
        </n-space>
      </n-form-item>
      <n-form-item :label="t('tools.geo-distance-calculator.texts.label-geolocation-2-latitude-longitude')" gap-2>
        <n-space justify="space-between">
          <n-input-number-i18n
            v-model:value="latitude2"
            :min="-90"
            :max="90"
            :placeholder="t('tools.geo-distance-calculator.texts.placeholder-latitude')"
          />
          <n-input-number-i18n
            v-model:value="longitude2"
            :min="-180"
            :max="180"
            :placeholder="t('tools.geo-distance-calculator.texts.placeholder-longitude')"
          />
        </n-space>
      </n-form-item>

      <n-divider />

      <n-alert v-if="!coordinatesValid" type="error" role="alert" mb-3>
        {{ t('tools.geo-distance-calculator.texts.message-invalid-coordinates') }}
      </n-alert>
      <n-form-item
        v-if="coordinatesValid"
        :label="t('tools.geo-distance-calculator.texts.label-distance-km')"
        label-width="120px"
        label-placement="left"
      >
        <SpanCopyable :value="distanceKM" />
      </n-form-item>
      <n-form-item
        v-if="coordinatesValid"
        :label="t('tools.geo-distance-calculator.texts.label-distance-mile')"
        label-width="120px"
        label-placement="left"
      >
        <SpanCopyable :value="distanceMile" />
      </n-form-item>
      <n-form-item
        v-if="coordinatesValid"
        :label="t('tools.geo-distance-calculator.texts.label-distance-meter')"
        label-width="120px"
        label-placement="left"
      >
        <SpanCopyable :value="distanceMeter" />
      </n-form-item>
      <n-form-item
        v-if="coordinatesValid"
        :label="t('tools.geo-distance-calculator.texts.label-distance-nmi')"
        label-width="120px"
        label-placement="left"
      >
        <SpanCopyable :value="distanceNMI" />
      </n-form-item>
    </c-card>

    <c-card :title="t('tools.geo-distance-calculator.texts.title-your-position')">
      <n-space justify="center">
        <n-form-item :label="t('tools.geo-distance-calculator.texts.label-latitude')" label-placement="left">
          <SpanCopyable :value="formatCoordinate(userCoords?.latitude)" />
        </n-form-item>
        <n-form-item :label="t('tools.geo-distance-calculator.texts.label-longitude')" label-placement="left">
          <SpanCopyable :value="formatCoordinate(userCoords?.longitude)" />
        </n-form-item>
      </n-space>
      <n-space justify="center">
        <n-form-item :label="t('tools.geo-distance-calculator.texts.label-altitude')" label-placement="left">
          <SpanCopyable :value="formatCoordinate(userCoords?.altitude)" />
        </n-form-item>
        <n-form-item :label="t('tools.geo-distance-calculator.texts.label-heading')" label-placement="left">
          <SpanCopyable :value="formatCoordinate(userCoords?.heading)" />
        </n-form-item>
        <n-form-item :label="t('tools.geo-distance-calculator.texts.label-speed')" label-placement="left">
          <SpanCopyable :value="formatCoordinate(userCoords?.speed)" />
        </n-form-item>
        <n-form-item :label="t('tools.geo-distance-calculator.texts.label-accuracy')" label-placement="left">
          <SpanCopyable :value="formatCoordinate(userCoords?.accuracy)" />
        </n-form-item>
      </n-space>
    </c-card>
  </div>
</template>