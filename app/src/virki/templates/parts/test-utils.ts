import { vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { createPinia, setActivePinia } from 'pinia';
import pt from '../../../../locales/pt.yml';

export { setup, i18nPlugin };

const i18nPlugin = () => createI18n({ legacy: false, locale: 'pt', messages: { pt } } as never);

/** Fresh pinia, no saved prefs, motion "completas", requestAnimationFrame that never fires. */
function setup() {
  localStorage.clear();
  document.documentElement.removeAttribute('style');
  document.documentElement.className = '';
  document.body.innerHTML = '';
  setActivePinia(createPinia());
  // Animation frames never fire: nothing may depend on them.
  vi.stubGlobal('requestAnimationFrame', () => 0);
}
