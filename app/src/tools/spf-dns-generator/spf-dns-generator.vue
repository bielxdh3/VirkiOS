<script setup lang="ts">
/* NO EXTRACT SCRIPT */
const allowedDomains = ref<string[]>([]);
const allowedIPv4s = ref<string[]>([]);
const allowedIPv6s = ref<string[]>([]);
const includeDomains = ref<string[]>([]);
const mechanisms = ref<string[]>([]);
const existsDomainSpec = ref<string>('');
const redirectDomain = ref<string>('');
const policy = ref<string>('~all');
const redirectConfigured = computed(
  () => mechanisms.value.includes('redirect') && redirectDomain.value.trim() !== '',
);
const spfRecord = computed(() => {
  let record = 'v=spf1';
  const existsSpec = existsDomainSpec.value.trim();
  const redirectTarget = redirectDomain.value.trim();

  allowedDomains.value.forEach((domain) => (record += ` a:${domain}`));
  allowedIPv4s.value.forEach((ip) => (record += ` ip4:${ip}`));
  allowedIPv6s.value.forEach((ip) => (record += ` ip6:${ip}`));
  includeDomains.value.forEach((domain) => (record += ` include:${domain}`));
  mechanisms.value.forEach((mech) => {
    if (mech === 'exists') {
      if (existsSpec) {
        record += ` exists:${existsSpec}`;
      }
    } else if (mech !== 'redirect') {
      record += ` ${mech}`;
    }
  });

  if (redirectConfigured.value) {
    record += ` redirect=${redirectTarget}`;
  } else {
    record += ` ${policy.value}`;
  }
  return record;
});
</script>

<template>
  <n-card :title="$t('tools.spf-dns-generator.texts.title-spf-record-generator')">
    <n-form>
      <n-form-item :label="$t('tools.spf-dns-generator.texts.label-allowed-domains')" label-placement="left">
        <n-dynamic-tags v-model:value="allowedDomains" />
      </n-form-item>
      <n-form-item :label="$t('tools.spf-dns-generator.texts.label-allowed-ipv4s')" label-placement="left">
        <n-dynamic-tags v-model:value="allowedIPv4s" />
      </n-form-item>
      <n-form-item :label="$t('tools.spf-dns-generator.texts.label-allowed-ipv6s')" label-placement="left">
        <n-dynamic-tags v-model:value="allowedIPv6s" />
      </n-form-item>
      <n-form-item :label="$t('tools.spf-dns-generator.texts.label-include-domains')" label-placement="left">
        <n-dynamic-tags v-model:value="includeDomains" />
      </n-form-item>
      <n-form-item :label="$t('tools.spf-dns-generator.text.mechanisms')" label-placement="left">
        <n-checkbox-group v-model:value="mechanisms">
          <n-space>
            <n-checkbox value="a"> A </n-checkbox>
            <n-checkbox value="mx"> MX </n-checkbox>
            <n-checkbox value="ptr"> PTR </n-checkbox>
            <n-checkbox value="exists">
              {{ $t('tools.spf-dns-generator.texts.tag-exists') }}
            </n-checkbox>
            <n-checkbox value="redirect">
              {{ $t('tools.spf-dns-generator.texts.tag-redirect') }}
            </n-checkbox>
          </n-space>
        </n-checkbox-group>
      </n-form-item>
      <n-form-item
        v-if="mechanisms.includes('exists')"
        :label="$t('tools.spf-dns-generator.texts.label-exists-domain-spec')"
        label-placement="left"
      >
        <n-input
          v-model:value="existsDomainSpec"
          :input-props="{ 'aria-label': $t('tools.spf-dns-generator.texts.label-exists-domain-spec') }"
        />
      </n-form-item>
      <n-form-item
        v-if="mechanisms.includes('redirect')"
        :label="$t('tools.spf-dns-generator.texts.label-redirect-domain')"
        label-placement="left"
      >
        <n-input
          v-model:value="redirectDomain"
          :input-props="{ 'aria-label': $t('tools.spf-dns-generator.texts.label-redirect-domain') }"
        />
      </n-form-item>
      <n-form-item
        v-if="!redirectConfigured"
        :label="$t('tools.spf-dns-generator.text.policy')"
        label-placement="left"
      >
        <n-radio-group v-model:value="policy">
          <n-space>
            <n-radio value="+all">
              {{ $t('tools.spf-dns-generator.texts.tag-pass-all') }}
            </n-radio>
            <n-radio value="-all">
              {{ $t('tools.spf-dns-generator.texts.tag-fail-all') }}
            </n-radio>
            <n-radio value="~all">
              {{ $t('tools.spf-dns-generator.texts.tag-softfail-all') }}
            </n-radio>
            <n-radio value="?all">
              {{ $t('tools.spf-dns-generator.texts.tag-neutral-all') }}
            </n-radio>
          </n-space>
        </n-radio-group>
      </n-form-item>
    </n-form>

    <c-card :title="$t('tools.spf-dns-generator.texts.title-generated-spf-record')">
      <textarea-copyable :value="spfRecord" />
    </c-card>
  </n-card>
</template>
