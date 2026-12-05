// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { ref } from 'vue';

const narrow = { value: true };

vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useMediaQuery: () => ref(narrow.value),
}));

import { useStyleStore } from './style.store';

describe('style store', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it('collapses the menu on narrow load even if saved as open', () => {
    narrow.value = true;
    localStorage.setItem('isMenuCollapsed', 'false');
    expect(useStyleStore().isMenuCollapsed).toBe(true);
  });

  it('keeps the saved open state on wide screens', () => {
    narrow.value = false;
    localStorage.setItem('isMenuCollapsed', 'false');
    expect(useStyleStore().isMenuCollapsed).toBe(false);
  });
});
