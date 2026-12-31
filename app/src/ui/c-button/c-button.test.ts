// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import CButton from './c-button.vue';

describe('CButton', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('exposes the native disabled attribute on buttons and blocks clicks', async () => {
    const wrapper = mount(CButton, {
      props: { disabled: true },
      slots: { default: 'Save' },
    });
    const button = wrapper.get('button');

    expect((button.element as HTMLButtonElement).disabled).toBe(true);
    expect(button.attributes('disabled')).toBeDefined();

    await button.trigger('click');
    expect(wrapper.emitted('click')).toBeUndefined();
  });

  it('keeps enabled buttons clickable', async () => {
    const wrapper = mount(CButton, { slots: { default: 'Save' } });
    const button = wrapper.get('button');

    expect((button.element as HTMLButtonElement).disabled).toBe(false);
    await button.trigger('click');
    expect(wrapper.emitted('click')).toHaveLength(1);
  });

  it('marks disabled links as aria-disabled and cancels navigation', () => {
    const wrapper = mount(CButton, {
      props: { disabled: true, href: '/target' },
      slots: { default: 'Link' },
    });
    const link = wrapper.get('a');

    expect(link.attributes('disabled')).toBeUndefined();
    expect(link.attributes('aria-disabled')).toBe('true');

    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.element.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(wrapper.emitted('click')).toBeUndefined();
  });

  it('does not pass a native disabled attribute to disabled links', () => {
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