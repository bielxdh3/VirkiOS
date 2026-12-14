// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import { createMemoryHistory, createRouter } from 'vue-router';
import { defineComponent, h } from 'vue';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import LoginGate from './LoginGate.vue';

const baseUrl = vi.hoisted(() => ({ value: '/' }));
vi.mock('@/utils/base-url', () => ({ get appBaseUrl() { return baseUrl.value; } }));

let calls = 0;
const sessionAnswer = (status: number, body: unknown = { signedIn: false }) => {
  calls = 0;
  globalThis.fetch = vi.fn<typeof fetch>(async () => { calls += 1; return new Response(JSON.stringify(body), { status }); }) as never;
};

const Tool = defineComponent({ setup() { return () => h('div', { 'data-test': 'the-tool' }, 'tool is running'); } });

async function render(locale: 'pt' | 'en', path = '/ebook-converter') {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<div />' } }] });
  await router.push(path);
  const i18n = createI18n({ legacy: false, locale, messages: { pt: pt as never, en: en as never } });
  const wrapper = mount(LoginGate, { global: { plugins: [i18n, router] }, slots: { default: () => h(Tool) } });
  await flushPromises();
  return wrapper;
}

afterEach(() => {
  vi.restoreAllMocks();
  baseUrl.value = '/';
});

describe('LoginGate', () => {
  it.each([['pt', 'Entrar com Virki'], ['en', 'Sign in with Virki']] as const)('locks the tool for an anonymous visitor in %s and offers a sign-in form', async (locale, label) => {
    sessionAnswer(200, { signedIn: false });
    const wrapper = await render(locale);
    expect(wrapper.find('[data-test="the-tool"]').exists()).toBe(false);
    expect(wrapper.get('[data-test="sign-in"]').text()).toBe(label);
    const form = wrapper.get('form[data-test="login-form"]');
    expect(form.attributes('method')).toBe('post');
    expect(form.attributes('action')).toBe('/auth/login');
    expect((form.get('input[name="return_to"]').element as HTMLInputElement).value).toBe('/ebook-converter');
    expect(wrapper.text()).not.toContain('virkiAuth.');
  });

  it('returns to the tool under a non-root deployment base after sign-in', async () => {
    baseUrl.value = '/util/';
    sessionAnswer(200, { signedIn: false });
    const wrapper = await render('en');
    const form = wrapper.get('form[data-test="login-form"]');
    expect(form.attributes('action')).toBe('/util/auth/login');
    expect((form.get('input[name="return_to"]').element as HTMLInputElement).value).toBe('/util/ebook-converter');
  });

  it('shows the tool only for a signed-in visitor', async () => {
    sessionAnswer(200, { signedIn: true });
    const wrapper = await render('en');
    expect(wrapper.find('[data-test="the-tool"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="lock"]').exists()).toBe(false);
  });

  it('does not render the tool while it is still checking', async () => {
    globalThis.fetch = vi.fn<typeof fetch>(() => new Promise(() => {})) as never;
    const wrapper = await render('pt');
    expect(wrapper.find('[data-test="the-tool"]').exists()).toBe(false);
    expect(wrapper.get('[data-test="checking"]').text()).toBe('Verificando o seu acesso...');
  });

  it('stays locked, with a retry, when the sign-in service is unavailable', async () => {
    sessionAnswer(503, { error: { code: 'AUTH_UNAVAILABLE' } });
    const wrapper = await render('en');
    expect(wrapper.find('[data-test="the-tool"]').exists()).toBe(false);
    expect(wrapper.get('[data-test="unavailable"]').text()).toContain('unavailable');
    sessionAnswer(200, { signedIn: true });
    await wrapper.get('[data-test="retry"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="the-tool"]').exists()).toBe(true);
  });

  it('explains a refusal when the ADMIN has not granted the account access', async () => {
    sessionAnswer(200, { signedIn: false });
    const denied = await render('pt', '/ebook-converter?login=denied');
    expect(denied.get('[data-test="refusal"]').text()).toContain('administrador');
    const failed = await render('en', '/ebook-converter?login=failed');
    expect(failed.get('[data-test="refusal"]').text()).toContain('could not sign you in');
    const none = await render('en', '/ebook-converter?login=whatever');
    expect(none.find('[data-test="refusal"]').exists()).toBe(false);
  });

  it('makes exactly one request, to the sign-in service, and none for the tool itself', async () => {
    sessionAnswer(200, { signedIn: false });
    await render('en');
    expect(calls).toBe(1);
  });
});
