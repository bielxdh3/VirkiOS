// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import CButton from './c-button.vue';

describe('CButton', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('marks a disabled button with the native disabled attribute', () => {
    const wrapper = mount(CButton, { props: { disabled: true }, slots: { default: 'Save' } });
    const button = wrapper.get('button');
    expect(button.attributes('disabled')).toBeDefined();
    expect((button.element as HTMLButtonElement).disabled).toBe(true);
  });

  it('does not emit click while disabled', async () => {
    const wrapper = mount(CButton, { props: { disabled: true }, slots: { default: 'Save' } });
    await wrapper.get('button').trigger('click');
    expect(wrapper.emitted('click')).toBeUndefined();
  });

  it('keeps links clickable visually disabled without a native disabled attribute', () => {
    const anchor = mount(CButton, {
      props: { href: '/docs', disabled: true },
      slots: { default: 'Docs' },
    });
    expect(anchor.get('a').attributes('disabled')).toBeUndefined();
    expect(anchor.get('a').classes()).toContain('disabled');

    const routerLink = mount(CButton, {
      props: { to: '/docs', disabled: true },
      slots: { default: 'Docs' },
      global: {
        stubs: {
          'router-link': {
            props: ['to'],
            template: '<a :href="to"><slot /></a>',
          },
        },
      },
    });
    expect(routerLink.get('a').attributes('disabled')).toBeUndefined();
    expect(routerLink.get('a').classes()).toContain('disabled');
  });
});