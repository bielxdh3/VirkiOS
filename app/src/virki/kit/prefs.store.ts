import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { FONTS, fontFamily, loadFont } from './fonts';

export { usePrefsStore, TEXT_SIZES, STORAGE_KEY };
export type { TextSize, Motion, AdvancedBehavior };

type TextSize = 'pequeno' | 'normal' | 'grande';
type Motion = 'completas' | 'reduzidas' | 'desligadas';
type AdvancedBehavior = 'rolar' | 'ficar';

const STORAGE_KEY = 'vkPrefs';
const TEXT_SIZES: Record<TextSize, string> = { pequeno: '13px', normal: '14px', grande: '15.5px' };
const MOTIONS: Motion[] = ['completas', 'reduzidas', 'desligadas'];
const ADVANCED: AdvancedBehavior[] = ['rolar', 'ficar'];

function prefersReducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (_) {
    return false;
  }
}

function osMotion(): Motion {
  return prefersReducedMotion() ? 'reduzidas' : 'completas';
}

function readSaved(): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch (_) {
    return {};
  }
}

const usePrefsStore = defineStore('virki-prefs', () => {
  const saved = readSaved();
  const font = ref(FONTS.some((f) => f.id === saved.font) ? String(saved.font) : 'sora');
  const textSize = ref<TextSize>(typeof saved.textSize === 'string' && saved.textSize in TEXT_SIZES ? (saved.textSize as TextSize) : 'normal');
  const motion = ref<Motion>(MOTIONS.includes(saved.motion as Motion) ? (saved.motion as Motion) : osMotion());
  const advanced = ref<AdvancedBehavior>(
    ADVANCED.includes(saved.advanced as AdvancedBehavior) ? (saved.advanced as AdvancedBehavior) : 'rolar',
  );

  function apply() {
    const root = document.documentElement;
    root.style.setProperty('--vk-font', fontFamily(font.value));
    root.style.setProperty('--vk-fs', TEXT_SIZES[textSize.value]);
    root.classList.remove('vk-motion-reduzidas', 'vk-motion-desligadas');
    if (motion.value !== 'completas') {
      root.classList.add(`vk-motion-${motion.value}`);
    }
  }

  function save() {
    try {
      // family and fs are derived, stored only so the inline script in index.html can paint
      // before the bundle (and the font map) exists.
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          font: font.value,
          textSize: textSize.value,
          motion: motion.value,
          advanced: advanced.value,
          family: fontFamily(font.value),
          fs: TEXT_SIZES[textSize.value],
        }),
      );
    } catch (_) {
      // Storage unavailable (private mode, quota): preferences just last for this visit.
    }
  }

  function load(id: string) {
    loadFont(id).catch((error) => console.error(`Could not load font ${id}`, error));
  }

  apply();
  if (typeof saved.family === 'string' && saved.family !== fontFamily(font.value)) {
    save(); // the family list changed in a newer release: refresh the stored copy used for first paint
  }
  if (font.value !== 'sora') {
    load(font.value);
  }

  watch(font, (id) => load(id), { flush: 'sync' });
  watch([font, textSize, motion, advanced], () => {
    apply();
    save();
  }, { flush: 'sync' });

  function reset() {
    font.value = 'sora';
    textSize.value = 'normal';
    motion.value = osMotion();
    advanced.value = 'rolar';
    apply();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {
      // see save()
    }
  }

  return { font, textSize, motion, advanced, reset };
});
