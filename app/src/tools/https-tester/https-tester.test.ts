// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { defineComponent, h } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { postServerApi } from '../_server-api/server-api';
import HttpsTester from './https-tester.vue';

vi.mock('../_server-api/server-api', () => ({ postServerApi: vi.fn<typeof postServerApi>(), serverApiErrorMessage: () => 'API error' }));

const SlotStub = defineComponent({
  setup(_, { slots }) {
    return () => h('div', slots.default?.());
  },
});

const InputStub = defineComponent({
  props: { value: { type: String, default: '' } },
  emits: ['update:value'],
  setup(props, { emit }) {
    return () => h('input', {
      value: props.value,
      onInput: (event: Event) => emit('update:value', (event.target as HTMLInputElement).value),
    });
  },
});

const ButtonStub = defineComponent({
  inheritAttrs: false,
  emits: ['click'],
  setup(_, { attrs, emit, slots }) {
    return () => h('button', { ...attrs, onClick: () => emit('click') }, slots.default?.());
  },
});

const ValueStub = defineComponent({
  props: { label: { type: String, default: '' }, value: { type: [String, Number], default: '' } },
  setup(props) {
    return () => h('span', `${props.label} ${String(props.value)}`);
  },
});

const httpsTesterStubs = {
  Tabs: SlotStub,
  TabPane: SlotStub,
  NAlert: SlotStub,
  NButton: ButtonStub,
  NCard: SlotStub,
  NSpace: SlotStub,
  NTag: SlotStub,
  NForm: SlotStub,
  NCollapse: SlotStub,
  NCollapseItem: SlotStub,
  CInputText: InputStub,
  InputCopyable: ValueStub,
  TextareaCopyable: ValueStub,
  CAlert: SlotStub,
};

function mountHttpsTester(texts: Record<string, string>) {
  const i18n = createI18n({
    legacy: false,
    locale: 'en',
    messages: { en: { tools: { 'https-tester': { texts } } } },
    missingWarn: false,
    fallbackWarn: false,
  } as never);
  return mount(HttpsTester, { global: { plugins: [i18n], stubs: httpsTesterStubs } });
}

describe('https-tester HTTPS fallback', () => {
  afterEach(() => vi.clearAllMocks());

  it('warns that an HTTPS fallback does not confirm an HTTP-to-HTTPS redirect', async () => {
    vi.mocked(postServerApi).mockResolvedValueOnce({
      ok: true,
      http_url: 'http://public.example/',
      redirected: false,
      https_fallback: true,
      final_url: 'https://final.example/',
      status_code: 200,
      redirect_chain: [],
    });
    const i18n = createI18n({
      legacy: false,
      locale: 'en',
      messages: {
        en: {
          tools: {
            'https-tester': {
              texts: {
                'tag-check-redirect': 'Check Redirect',
                'warning-https-fallback': 'The HTTP request timed out. HTTPS was checked directly; this does not confirm a redirect.',
              },
            },
          },
        },
      },
      missingWarn: false,
      fallbackWarn: false,
    } as never);
    const wrapper = mount(HttpsTester, {
      global: {
        plugins: [i18n],
        stubs: {
          Tabs: SlotStub,
          TabPane: SlotStub,
          NAlert: SlotStub,
          NButton: ButtonStub,
          NCard: SlotStub,
          NSpace: SlotStub,
          NTag: SlotStub,
          NForm: SlotStub,
          NCollapse: SlotStub,
          NCollapseItem: SlotStub,
          CInputText: InputStub,
          InputCopyable: ValueStub,
          TextareaCopyable: ValueStub,
          CAlert: SlotStub,
        },
      },
    });

    const redirectButton = wrapper.findAll('button').find(button => button.text() === 'Check Redirect');
    expect(redirectButton).toBeDefined();
    await redirectButton!.trigger('click');
    await flushPromises();

    expect(postServerApi).toHaveBeenCalledWith('https/redirect', { domain: '' });
    expect(wrapper.text()).toContain('The HTTP request timed out. HTTPS was checked directly; this does not confirm a redirect.');
    wrapper.unmount();
  });
});

describe('https-tester HSTS status labels and announcements', () => {
  afterEach(() => vi.clearAllMocks());

  it.each([
    {
      locale: 'pt',
      check: 'Verificar HSTS',
      active: 'HSTS ativo',
      inactive: 'HSTS inativo',
      revoked: 'Política HSTS revogada',
    },
    {
      locale: 'en',
      check: 'Check HSTS',
      active: 'HSTS active',
      inactive: 'HSTS inactive',
      revoked: 'HSTS policy revoked',
    },
  ])('shows localized active, inactive and revoked states in $locale', async ({ locale, check, active, inactive, revoked }) => {
    const policy = {
      ok: true,
      url: 'https://example.com/',
      hsts_present: true,
      hsts_active: true,
      max_age: 31536000,
      include_subdomains: false,
      preload: false,
      raw_header: 'max-age=31536000',
    };
    vi.mocked(postServerApi)
      .mockResolvedValueOnce(policy)
      .mockResolvedValueOnce({
        ...policy,
        hsts_active: false,
        max_age: 0,
        raw_header: 'max-age=0',
      })
      .mockResolvedValueOnce({
        ...policy,
        hsts_present: false,
        hsts_active: false,
        max_age: null,
        raw_header: null,
      });

    const i18n = createI18n({
      legacy: false,
      locale,
      messages: {
        [locale]: {
          tools: {
            'https-tester': {
              texts: {
                'tag-check-hsts': check,
                'label-url': 'URL',
                'title-result': 'Result',
                'label-hsts-present': 'HSTS status',
                'label-hsts-active': active,
                'label-hsts-absent': inactive,
                'label-hsts-revoked': revoked,
              },
            },
          },
        },
      },
      missingWarn: false,
      fallbackWarn: false,
    } as never);
    const wrapper = mount(HttpsTester, {
      global: {
        plugins: [i18n],
        stubs: {
          Tabs: SlotStub,
          TabPane: SlotStub,
          NAlert: SlotStub,
          NButton: ButtonStub,
          NCard: SlotStub,
          NSpace: SlotStub,
          NTag: SlotStub,
          NForm: SlotStub,
          NCollapse: SlotStub,
          NCollapseItem: SlotStub,
          CInputText: InputStub,
          InputCopyable: ValueStub,
          TextareaCopyable: ValueStub,
          CAlert: SlotStub,
        },
      },
    });

    const hstsButton = wrapper.findAll('button').find(button => button.text() === check);
    expect(hstsButton).toBeDefined();
    const announcement = wrapper.get('[role="status"]');
    expect(announcement.attributes('aria-live')).toBe('polite');
    expect(announcement.attributes('aria-atomic')).toBe('true');
    expect(announcement.text()).toBe('');

    await hstsButton!.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain(`HSTS status ${active}`);
    expect(announcement.text()).toBe(active);

    await hstsButton!.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain(`HSTS status ${revoked}`);
    expect(announcement.text()).toBe(revoked);

    await hstsButton!.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain(`HSTS status ${inactive}`);
    expect(announcement.text()).toBe(inactive);
    wrapper.unmount();
  });
});

describe('https-tester result announcements', () => {
  afterEach(() => vi.clearAllMocks());

  const messages = {
    'tag-check-certificate': 'Check Certificate',
    'tag-check-hsts': 'Check HSTS',
    'tag-check-redirect': 'Check Redirect',
    'announcement-certificate-ok': 'Certificate check succeeded.',
    'announcement-certificate-failed': 'Certificate check failed.',
    'announcement-redirect-detected': 'An HTTP-to-HTTPS redirect was detected.',
    'announcement-no-redirect': 'No HTTP-to-HTTPS redirect was detected.',
    'label-hsts-active': 'HSTS active',
    'label-hsts-absent': 'HSTS inactive',
    'label-hsts-revoked': 'HSTS policy revoked',
    'warning-https-fallback': 'HTTPS was checked directly; this does not confirm a redirect.',
  };

  it.each([
    {
      name: 'certificate status',
      button: 'Check Certificate',
      result: { ok: true, hostname: 'example.com', port: 443 },
      expected: 'Certificate check succeeded.',
    },
    {
      name: 'redirect result',
      button: 'Check Redirect',
      result: {
        ok: true,
        http_url: 'http://example.com/',
        redirected: true,
        final_url: 'https://example.com/',
        status_code: 301,
        redirect_chain: [],
      },
      expected: 'An HTTP-to-HTTPS redirect was detected.',
    },
  ])('announces the $name in a polite live region', async ({ button, result, expected }) => {
    vi.mocked(postServerApi).mockResolvedValueOnce(result as never);
    const wrapper = mountHttpsTester(messages);
    const announcement = wrapper.get('[role="status"]');
    expect(announcement.attributes('aria-live')).toBe('polite');
    expect(announcement.text()).toBe('');

    const checkButton = wrapper.findAll('button').find(candidate => candidate.text() === button);
    expect(checkButton).toBeDefined();
    await checkButton!.trigger('click');
    await flushPromises();

    expect(announcement.text()).toBe(expected);
    wrapper.unmount();
  });

  it('announces request errors in the polite live region', async () => {
    vi.mocked(postServerApi).mockRejectedValueOnce(new Error('request failed'));
    const wrapper = mountHttpsTester(messages);
    const announcement = wrapper.get('[role="status"]');
    const checkButton = wrapper.findAll('button').find(candidate => candidate.text() === 'Check HSTS');
    expect(checkButton).toBeDefined();

    await checkButton!.trigger('click');
    await flushPromises();

    expect(announcement.text()).toBe('API error');
    wrapper.unmount();
  });
});
