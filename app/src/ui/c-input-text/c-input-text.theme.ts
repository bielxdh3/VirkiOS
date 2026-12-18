import { defineThemes } from '../theme/theme.models';

export const { useTheme } = defineThemes({
  dark: {
    backgroundColor: 'var(--vk-surface)',
    borderColor: 'var(--vk-border)',

    focus: {
      backgroundColor: 'var(--vk-surface-active)',
    },
  },
  light: {
    backgroundColor: 'var(--vk-surface)',
    borderColor: 'var(--vk-border)',

    focus: {
      backgroundColor: 'var(--vk-surface-active)',
    },
  },
});
