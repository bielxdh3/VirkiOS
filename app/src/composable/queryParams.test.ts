// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { useQueryParamOrStorage } from './queryParams';

async function render(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { template: '<div />' } }],
  });
  await router.push(path);
  const wrapper = mount(
    {
      setup() {
        return {
          from: useQueryParamOrStorage({ name: 'from', storageName: 'prefix:from', defaultValue: 'q' }),
        };
      },
      template: '<div>{{ from }}</div>',
    },
    { global: { plugins: [router] } },
  );
  return wrapper.text();
}

describe('useQueryParamOrStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('uses an explicit query value equal to the default instead of the stored value', async () => {
    localStorage.setItem('prefix:from', 'r');
    expect(await render('/?from=q')).toBe('q');
  });

  it('falls back to the stored value when the query parameter is absent', async () => {
    localStorage.setItem('prefix:from', 'r');
    expect(await render('/')).toBe('r');
  });
});