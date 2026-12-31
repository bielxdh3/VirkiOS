import { type Schema, Validator } from 'jsonschema';
import { computed, isRef, onBeforeMount, ref, watch } from 'vue';
import { type MaybeRef, get } from '@vueuse/core';
import { type SchemaStore, fetchSchemaCatalog, resolveSchemaCatalogUrl } from './schema-catalog';
import { toolsSettings } from '@/tools-settings';

export function useJsonSchemaValidation({
  json,
  schemaUrl,
  schemaData,
}: {
  json: MaybeRef<string>;
  schemaUrl: MaybeRef<string>;
  schemaData: MaybeRef<string>;
}) {
  const schemas = ref<SchemaStore[]>([]);
  const schema = ref<Schema | null>(null);
  const schemaErrors = ref<string[]>([]);
  const validationErrors = ref<string[]>([]);
  const errors = computed(() => [...schemaErrors.value, ...validationErrors.value]);

  // Offline without a configured catalog mirror there is no catalog to pick from: only custom or user-entered schemas
  const catalogUrl = resolveSchemaCatalogUrl(toolsSettings);
  const catalogAvailable = catalogUrl !== '';

  onBeforeMount(async () => {
    schemas.value = await fetchSchemaCatalog(catalogUrl);
  });

  watch(
    [schemaUrl, schemaData].filter(isRef),
    async () => {
      schemaErrors.value = [];
      schema.value = null;
      if (get(schemaUrl) === '') {
        validationErrors.value = [];
        return;
      }
      if (get(schemaUrl) === 'custom') {
        try {
          schema.value = JSON.parse(get(schemaData)) as Schema;
        } catch (e: any) {
          schemaErrors.value = [`Schema parsing error:${e.toString()}`];
        }
        return;
      }
      if (get(schemaUrl)) {
        try {
          const response = await fetch(get(schemaUrl));
          schema.value = (await response.json()) as Schema;
        } catch (e: any) {
          schemaErrors.value = [`Schema fetching error:${e.toString()}`];
        }
      }
    },
    { immediate: true },
  );

  watch(
    [json, schema].filter(isRef),
    () => {
      const schemaValue = get(schema);
      const jsonValue = get(json);
      if (!schemaValue || !jsonValue) {
        validationErrors.value = [];
        return;
      }
      try {
        const validator = new Validator();
        const validationResult = validator.validate(JSON.parseBigNum(jsonValue), schemaValue);
        validationErrors.value = validationResult.errors.map((error) => error.stack ?? '');
      } catch (e: any) {
        validationErrors.value = [`JSON validation error:${e.toString()}`];
      }
    },
    { immediate: true },
  );

  return { schemas, errors, catalogAvailable };
}
