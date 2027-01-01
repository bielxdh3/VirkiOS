<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import {
  HTACCESS_DURATION_MULTIPLIERS,
  generateHtaccess,
  getHtaccessValidationErrors,
  type HtaccessFormData,
} from './htaccess-generator.service';

const { t } = useI18n();
const formData = ref<HtaccessFormData>({
  domainName: '',
  redirects: [],
  cacheExtensions: '',
  cacheDuration: 60,
  cacheDurationMultiple: HTACCESS_DURATION_MULTIPLIERS.minutes,
  cacheType: 'public',
  mustRevalidate: false,
  protectedFile: '',
  htpasswdPath: '',
  referrer: '',
  hotlinkExtensions: '',
  nohotlinkImageHref: '',
  errorPages: [],
  ipRules: [],
  blockBots: false,
  defaultPage: '',
  preventDirectoryListing: false,
  preventViewingHtaccess: true,
});

const validationErrors = computed(() => getHtaccessValidationErrors(formData.value));
const validationMessages = computed(() =>
  validationErrors.value.map((error) => t(`tools.htaccess-generator.texts.error-${error}`)),
);
const htaccessContent = computed(() =>
  validationMessages.value.length > 0 ? '' : generateHtaccess(formData.value),
);

const cacheDurationOptions = computed(() => [
  { label: t('tools.htaccess-generator.texts.label-seconds'), value: HTACCESS_DURATION_MULTIPLIERS.seconds },
  { label: t('tools.htaccess-generator.texts.label-minutes'), value: HTACCESS_DURATION_MULTIPLIERS.minutes },
  { label: t('tools.htaccess-generator.texts.label-hours'), value: HTACCESS_DURATION_MULTIPLIERS.hours },
  { label: t('tools.htaccess-generator.texts.label-days'), value: HTACCESS_DURATION_MULTIPLIERS.days },
  { label: t('tools.htaccess-generator.texts.label-weeks'), value: HTACCESS_DURATION_MULTIPLIERS.weeks },
  { label: t('tools.htaccess-generator.texts.label-months'), value: HTACCESS_DURATION_MULTIPLIERS.months },
]);

function onCreateIpRule() {
  return {
    key: 'Allow',
    value: '',
  };
}
</script>

<template>
  <NCard :title="t('tools.htaccess-generator.texts.title-htaccess-generator')">
    <NForm :model="formData" label-placement="left">
      <c-card :title="t('tools.htaccess-generator.texts.title-rewrite-to-www')" mb-1>
        <NFormItem :label="t('tools.htaccess-generator.texts.label-domain-name')">
          <NInput
            v-model:value="formData.domainName"
            :placeholder="t('tools.htaccess-generator.texts.placeholder-example-com')"
          />
        </NFormItem>
      </c-card>

      <c-card :title="t('tools.htaccess-generator.texts.title-301-redirect-file-or-directory')" mb-1>
        <NDynamicInput
          v-model:value="formData.redirects"
          preset="pair"
          :key-placeholder="t('tools.htaccess-generator.texts.placeholder-old-path')"
          :value-placeholder="t('tools.htaccess-generator.texts.placeholder-new-path')"
        />
      </c-card>

      <c-card :title="t('tools.htaccess-generator.texts.title-cache-settings')" mb-1>
        <NFormItem :label="t('tools.htaccess-generator.texts.label-cache-extensions')">
          <NInput
            v-model:value="formData.cacheExtensions"
            :placeholder="t('tools.htaccess-generator.texts.placeholder-js-css-png')"
          />
        </NFormItem>
        <NFormItem :label="t('tools.htaccess-generator.texts.label-cache-duration')">
          <n-input-number-i18n v-model:value="formData.cacheDuration" mr-1 />
          <NSelect
            v-model:value="formData.cacheDurationMultiple"
            :options="cacheDurationOptions"
          />
        </NFormItem>
        <NFormItem :label="t('tools.htaccess-generator.texts.label-cache-type')">
          <NSelect
            v-model:value="formData.cacheType"
            :options="[
              { label: t('tools.htaccess-generator.texts.label-public'), value: 'public' },
              { label: t('tools.htaccess-generator.texts.label-private'), value: 'private' },
            ]"
          />
        </NFormItem>
        <NFormItem :label="t('tools.htaccess-generator.texts.label-must-revalidate')">
          <NSwitch v-model:value="formData.mustRevalidate" />
        </NFormItem>
      </c-card>

      <c-card :title="t('tools.htaccess-generator.texts.title-password-protection')" mb-1>
        <NFormItem :label="t('tools.htaccess-generator.texts.label-path-to-protect')">
          <NInput
            v-model:value="formData.protectedFile"
            label-position="left"
            :placeholder="t('tools.htaccess-generator.texts.placeholder-path-to-protect')"
          />
        </NFormItem>
        <NFormItem :label="t('tools.htaccess-generator.texts.label-htpasswd-file-path')">
          <NInput
            v-model:value="formData.htpasswdPath"
            label-position="left"
            :placeholder="t('tools.htaccess-generator.texts.placeholder-htpasswd-file-path')"
          />
        </NFormItem>
      </c-card>

      <c-card :title="t('tools.htaccess-generator.texts.title-prevent-hotlinking')" mb-1>
        <NFormItem :label="t('tools.htaccess-generator.texts.label-referring-url')">
          <NInput
            v-model:value="formData.referrer"
            :placeholder="t('tools.htaccess-generator.texts.placeholder-the-domain-that-is-hotlinking-to-you')"
          />
        </NFormItem>
        <NFormItem :label="t('tools.htaccess-generator.texts.label-file-extension')">
          <NInput
            v-model:value="formData.hotlinkExtensions"
            :placeholder="t('tools.htaccess-generator.texts.placeholder-extensions')"
          />
        </NFormItem>
        <NFormItem :label="t('tools.htaccess-generator.texts.label-no-hotlinking-image')">
          <NInput
            v-model:value="formData.nohotlinkImageHref"
            :placeholder="t('tools.htaccess-generator.texts.placeholder-href')"
          />
        </NFormItem>
      </c-card>

      <c-card :title="t('tools.htaccess-generator.texts.title-custom-error-pages')" mb-1>
        <NDynamicInput
          v-model:value="formData.errorPages"
          preset="pair"
          :key-placeholder="t('tools.htaccess-generator.texts.placeholder-error-code')"
          :value-placeholder="t('tools.htaccess-generator.texts.placeholder-file-path')"
        />
      </c-card>

      <c-card :title="t('tools.htaccess-generator.texts.title-block-or-allow-ip-addresses')" mb-1>
        <NDynamicInput v-model:value="formData.ipRules" preset="pair" :on-create="onCreateIpRule">
          <template #default="{ value }">
            <div style="display: flex; align-items: center; width: 100%">
              <n-select
                v-model:value="value.key"
                :options="[
                  { label: t('tools.htaccess-generator.texts.label-allow'), value: 'Allow' },
                  { label: t('tools.htaccess-generator.texts.label-block'), value: 'Block' },
                ]"
                :placeholder="t('tools.htaccess-generator.texts.placeholder-select-authorization')"
                style="width: 150px"
                mr-2
              />
              <n-input
                v-model:value="value.value"
                :placeholder="t('tools.htaccess-generator.texts.placeholder-ip-address')"
              />
            </div>
          </template>
        </NDynamicInput>
      </c-card>

      <c-card :title="t('tools.htaccess-generator.texts.title-directory-settings')">
        <NFormItem :label="t('tools.htaccess-generator.texts.label-default-directory-page')">
          <NInput
            v-model:value="formData.defaultPage"
            :placeholder="t('tools.htaccess-generator.texts.placeholder-default-directory-page')"
          />
        </NFormItem>
        <NFormItem :label="t('tools.htaccess-generator.texts.label-prevent-directory-listing')">
          <NSwitch v-model:value="formData.preventDirectoryListing" />
        </NFormItem>
      </c-card>

      <c-card :title="t('tools.htaccess-generator.texts.title-other-settings')">
        <NFormItem :label="t('tools.htaccess-generator.texts.label-block-bots')">
          <NSwitch v-model:value="formData.blockBots" />
        </NFormItem>

        <NFormItem :label="t('tools.htaccess-generator.texts.label-prevent-viewing-of-htaccess-file')">
          <NSwitch v-model:value="formData.preventViewingHtaccess" />
        </NFormItem>
      </c-card>
    </NForm>

    <c-alert v-if="validationMessages.length > 0" type="error" mt-2>
      <div v-for="message of validationMessages" :key="message">
        {{ message }}
      </div>
    </c-alert>

    <c-card
      v-if="validationMessages.length === 0"
      :title="t('tools.htaccess-generator.texts.title-generated-htaccess-file')"
      mt-2
    >
      <textarea-copyable :value="htaccessContent" download-file-name=".htaccess" />
    </c-card>
  </NCard>
</template>