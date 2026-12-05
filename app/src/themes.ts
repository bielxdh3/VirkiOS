import type { GlobalThemeOverrides } from 'naive-ui';

export const lightThemeOverrides: GlobalThemeOverrides = {
  common: {
    // Keep <body> the same color as the Layout background: Safari 26+ ignores
    // theme-color and derives its browser chrome tint from the body background.
    bodyColor: '#f1f5f9',
  },

  Menu: {
    itemHeight: '32px',
  },

  Layout: { color: '#f1f5f9' },

  AutoComplete: {
    peers: {
      InternalSelectMenu: { height: '500px' },
    },
  },
};

export const darkThemeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#4FA8FF',
    primaryColorHover: '#6EB6FF',
    primaryColorPressed: '#2F8BE6',
    primaryColorSuppl: '#6EB6FF',
    // Match the Layout background (see lightThemeOverrides.common.bodyColor)
    bodyColor: '#0E0F14',
    fontFamily: 'Inter, system-ui, sans-serif',
    fontFamilyMono: "'JetBrains Mono', monospace",
  },

  Notification: {
    color: '#333333',
  },

  AutoComplete: {
    peers: {
      InternalSelectMenu: { height: '500px', color: '#1e1e1e' },
    },
  },

  Menu: {
    itemHeight: '32px',
  },

  Layout: {
    color: '#0E0F14',
    siderColor: '#232323',
    siderBorderColor: 'transparent',
  },

  Card: {
    color: '#232323',
    borderColor: '#282828',
  },

  Table: {
    tdColor: '#232323',
    thColor: '#353535',
  },
};
