<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useQueryParamOrStorage } from '@/composable/queryParams';
import type { UseValidationRule } from '@/composable/validation';
import { ObjGen2Json } from '@/utils/objgen';

const { t } = useI18n();

const defaultValue = `// Model & generate Live JSON data values
// interactively using a simple syntax.
// String is the default value type
product = Live JSON generator

// Number, Date & Boolean are also supported
// Specify types after property names
version n = 3.1
releaseDate d = 2014-06-25
demo b = true

// Tabs or spaces define complex values
person
  id number = 12345
  name = John Doe
  phones
    home = 800-123-4567
    mobile = 877-123-1234

  // Use [] to define simple type arrays
  email[] s = jd@example.com, jd@example.org
  dateOfBirth d = 1980-01-02
  registered b = true

  // Use [] or [n] to define object arrays
  emergencyContacts[]
    name s = Jane Doe
    phone s = 888-555-1212
    relationship = spouse
  emergencyContacts[]
    name s = Justin Doe
    phone s = 877-123-1212
    relationship = parent
`;

const indentSize = useQueryParamOrStorage({ name: 'indent', storageName: 'objgen-json:i', defaultValue: 2 });

function transformer(value: string) {
  if (value.trim() === '') {
    return '';
  }

  try {
    return ObjGen2Json(value, { numSpaces: indentSize.value });
  } catch {
    return '';
  }
}

const rules: UseValidationRule<string>[] = [
  {
    validator: (value: string) => {
      if (value.trim() === '') {
        return true;
      }
      try {
        ObjGen2Json(value, { numSpaces: indentSize.value });
        return true;
      } catch {
        return false;
      }
    },
    message: t('tools.objgen-json.texts.message-provided-objgen-definition-is-not-valid'),
  },
];
</script>

<template>
  <div>
    <n-form-item :label="t('tools.objgen-json.texts.label-indent-size')" label-placement="left">
      <n-input-number-i18n v-model:value="indentSize" :min="0" :max="10" />
    </n-form-item>

    <details mb-1>
      <summary>{{ t('tools.objgen-json.texts.tag-documentation') }}</summary>
      <textarea-copyable :value="defaultValue" language="toml" />
    </details>

    <format-transformer
      :input-label="t('tools.objgen-json.texts.input-label-objgen-json-definition')"
      :input-default="defaultValue"
      :input-placeholder="t('tools.objgen-json.texts.input-placeholder-put-your-objgen-json-definition-here')"
      :input-validation-rules="rules"
      :output-label="t('tools.objgen-json.texts.output-label-generated-json')"
      output-language="json"
      :transformer="transformer"
      download-file-name="output.json"
    />
  </div>
</template>
