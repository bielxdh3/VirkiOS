import { type Schema } from 'jsonschema';
import { isRef, onBeforeMount, ref, watch } from 'vue';
import { type MaybeRef, get } from '@vueuse/core';
import YAML from 'yaml';
import Ajv from 'ajv';
import AjvErrors from 'ajv-errors';
import { yamlParse } from 'composeverter';
import { type SchemaStore, fetchSchemaCatalog, resolveSchemaCatalogUrl } from '../json-viewer/schema-catalog';
import { toolsSettings } from '@/tools-settings';

interface NodeWithRange {
  range?: number[];
}

export function useYamlSchemaValidation({
  yaml,
  schemaUrl,
  schemaData,
}: {
  yaml: MaybeRef<string>;
  schemaUrl: MaybeRef<string>;
  schemaData: MaybeRef<string>;
}) {
  const schemas = ref<SchemaStore[]>([]);
  const schema = ref<Schema | null>(null);
  const errors = ref<string[]>([]);

  // Offline without a configured catalog mirror there is no catalog to pick from: only custom or user-entered schemas
  const catalogUrl = resolveSchemaCatalogUrl(toolsSettings);
  const catalogAvailable = catalogUrl !== '';

  onBeforeMount(async () => {
    schemas.value = await fetchSchemaCatalog(catalogUrl);
  });

  watch(
    [schemaUrl, schemaData].filter(isRef),
    async () => {
      const url = get(schemaUrl);
      if (url === 'custom') {
        try {
          schema.value = JSON.parse(get(schemaData)) as Schema;
          errors.value = [];
        } catch (e: any) {
          schema.value = null;
          errors.value = [`Schema parsing error:${e.toString()}`];
        }
        return;
      }
      if (url) {
        try {
          const response = await fetch(url);
          const schemaJson = await response.json();
          schema.value = schemaJson;
          errors.value = [];
        } catch (e: any) {
          schema.value = null;
          errors.value = [`Schema fetching error:${e.toString()}`];
        }
      } else {
        schema.value = null;
        errors.value = [];
      }
    },
    { immediate: true },
  );

  watch(
    [yaml, schema].filter(isRef),
    () => {
      const schemaValue = get(schema);
      const yamlValue = get(yaml);
      if (!schemaValue) {
        return;
      }
      if (!yamlValue) {
        errors.value = [];
        return;
      }
      const parsedYaml = yamlParse(yamlValue);
      const ajv = new Ajv({ allErrors: true, strict: false });
      AjvErrors(ajv);
      const validate = ajv.compile(schemaValue);
      const valid = validate(parsedYaml);
      if (valid || validate.errors === null) {
        errors.value = [];
      } else {
        const yamlDoc = YAML.parseDocument(yamlValue, { prettyErrors: true });
        errors.value = validate.errors!.map((err) => {
          let { instancePath } = err;
          if (err.keyword === 'additionalProperties') {
            instancePath += `/${err.params.additionalProperty}`;
          }
          const parsedPath = instancePath.split('/').slice(1);
          let node = yamlDoc.getIn(parsedPath, true);
          if (node === null) {
            node = yamlDoc.getIn(parsedPath.slice(0, -1), true);
          }
          const nodeWithRange = node as NodeWithRange;
          const pos = nodeWithRange?.range ? nodeWithRange.range[0] + 1 : 0;
          const line = (yamlValue.substring(0, pos).match(/\n/g) || []).length + 1;
          let message;
          if (err.keyword === 'additionalProperties') {
            message = `Line ${line}(${instancePath}): '${err.params.additionalProperty}' is unknown for '${instancePath}'`;
          } else if (err.keyword === 'format') {
            message = `Line ${line}(${instancePath}): must have a valid syntax for '${err.params.format}'`;
          } else if (err.keyword === 'oneOf') {
            message = `Line ${line}(${instancePath}): must be either a Short Syntax (string(s)) or a Long Syntax (object(s))`;
          } else {
            message = `Line ${line}(${instancePath}): ${err.message} (${err.keyword}: ${JSON.stringify(err.params)})`;
          }
          return message;
        });
      }
    },
    { immediate: true },
  );

  return { schemas, errors, catalogAvailable };
}
