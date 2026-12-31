<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { SwaggerUIBundle } from 'swagger-ui-dist';
import 'swagger-ui-dist/swagger-ui.css';
import yaml from 'yaml';
import json5 from 'json5';

const { t } = useI18n();

const errorMessage = ref('');
const manifestText = ref('');
const swaggerContainer = ref<HTMLElement | null>(null);

function parseManifest(text: string) {
  if (!text.trim()) {
    throw new Error('Manifest is empty.');
  }

  let parsed: unknown;
  try {
    parsed = json5.parse(text);
  } catch {
    parsed = yaml.parse(text);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Manifest must be a JSON or YAML object.');
  }

  const manifest = parsed as Record<string, unknown>;
  if (typeof manifest.openapi !== 'string' && typeof manifest.swagger !== 'string') {
    throw new Error('Manifest must include an openapi or swagger version.');
  }

  return manifest;
}

function renderSwagger() {
  errorMessage.value = '';
  const host = swaggerContainer.value;
  if (host) {
    host.replaceChildren();
  }
  try {
    const parsed = parseManifest(manifestText.value);
    if (!host) {
      throw new Error('Swagger UI container is not available.');
    }
    const root = document.createElement('div');
    host.appendChild(root);
    SwaggerUIBundle({
      spec: parsed,
      domNode: root,
    });
  } catch (e: any) {
    errorMessage.value = e.toString();
  }
}
</script>

<template>
  <n-space vertical>
    <details>
      <summary>{{ t('tools.swagger-ui-tester.texts.tag-swagger-manifest') }}</summary>
      <c-input-text
        v-model:value="manifestText"
        :placeholder="t('tools.swagger-ui-tester.texts.placeholder-paste-your-swagger-openapi-json-manifest-here')"
        multiline
        rows="10"
      />
    </details>
    <n-space justify="center">
      <n-button type="primary" @click="renderSwagger">
        {{ t('tools.swagger-ui-tester.texts.tag-render-swagger-ui') }}
      </n-button>
    </n-space>

    <c-alert v-if="errorMessage" type="error">
      {{ errorMessage }}
    </c-alert>

    <c-card :title="t('tools.swagger-ui-tester.texts.title-swagger-ui')" style="background-color: #fff">
      <div ref="swaggerContainer" class="swagger-ui" />
    </c-card>
  </n-space>
</template>