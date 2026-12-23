import { defineThemes } from '../theme/theme.models';

const sizes = {
  small: {
    height: '32px',
    fontSize: '12px',
  },
  medium: {
    height: '42px',
    fontSize: '14px',
  },
  large: {
    height: '48px',
    fontSize: '16px',
  },
};

export const { themes, useTheme } = defineThemes({
  dark: {
    sizes,

    backgroundColor: 'var(--vk-surface)',
    borderColor: 'var(--vk-control-border)',
    dropdownShadow: '0 12px 30px rgba(0, 0, 0, 0.45)',

    option: {
      hover: {
        backgroundColor: 'var(--vk-surface-active)',
      },
      active: {
        textColor: 'var(--vk-brand-text)',
      },
    },

    focus: {
      backgroundColor: 'var(--vk-surface-active)',
    },
  },
  light: {
    sizes,

    backgroundColor: 'var(--vk-surface)',
    borderColor: 'var(--vk-control-border)',
    dropdownShadow: '0 12px 30px rgba(15, 23, 42, 0.14)',

    option: {
      hover: {
        backgroundColor: 'var(--vk-surface-active)',
      },
      active: {
        textColor: 'var(--vk-brand-text)',
      },
    },

    focus: {
      backgroundColor: 'var(--vk-surface-active)',
    },
  },
});
