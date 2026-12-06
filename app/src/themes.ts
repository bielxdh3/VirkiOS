import type { GlobalThemeOverrides } from 'naive-ui';

// Colours must be real values (naive-ui parses and derives from them), so these mirror the --vk-* tokens
// of tokens.css for each theme.
interface Palette {
  brand: string;
  surface: string;
  menu: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  onBrand: string;
  rail: string;
  shadow: string;
}

const darkPalette: Palette = {
  brand: '#4FA8FF',
  surface: '#16181F',
  menu: '#1D2029',
  border: '#23262E',
  borderStrong: '#30343F',
  text: '#E8EAED',
  textSecondary: '#9AA0AA',
  onBrand: '#06121F',
  rail: '#1D2029',
  shadow: '0 12px 30px rgba(0, 0, 0, 0.45)',
};

const lightPalette: Palette = {
  brand: '#1F7ADB',
  surface: '#F8FAFC',
  menu: '#FFFFFF',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  text: '#1E293B',
  textSecondary: '#64748B',
  onBrand: '#FFFFFF',
  rail: '#E8EDF4',
  shadow: '0 12px 30px rgba(15, 23, 42, 0.14)',
};

// The --vk-ease token (soft overshoot). naive-ui enters with EaseOut and leaves with EaseIn/InOut, so only the
// enter gets the overshoot; exits and collapses keep a plain ease.
const EASE = 'cubic-bezier(0.22, 1.15, 0.36, 1)';

function controlOverrides(p: Palette): GlobalThemeOverrides {
  return {
    common: {
      cubicBezierEaseOut: EASE,
      borderRadius: '10px',
      borderRadiusSmall: '7px',
      boxShadow2: p.shadow,
    },
    Select: {
      peers: {
        InternalSelection: {
          heightMedium: '42px',
          borderRadius: '10px',
          color: p.surface,
          colorActive: p.surface,
          border: `1px solid ${p.border}`,
          borderHover: `1px solid ${p.borderStrong}`,
          borderActive: `1px solid ${p.brand}`,
          borderFocus: `1px solid ${p.brand}`,
          boxShadowActive: 'none',
          boxShadowFocus: 'none',
          textColor: p.text,
          arrowColor: p.textSecondary,
        },
        InternalSelectMenu: {
          color: p.menu,
          borderRadius: '10px',
          optionColorPending: 'rgba(127, 127, 127, 0.12)',
          optionColorActive: 'transparent',
          optionColorActivePending: 'rgba(127, 127, 127, 0.12)',
          optionTextColor: p.text,
          optionTextColorActive: p.brand,
          optionTextColorPressed: p.brand,
          optionCheckColor: p.brand,
          optionHeightMedium: '38px',
          optionFontSizeMedium: '13.5px',
          groupHeaderTextColor: p.textSecondary,
        },
      },
    },
    Checkbox: {
      sizeSmall: '18px',
      sizeMedium: '18px',
      sizeLarge: '18px',
      borderRadius: '5px',
      color: p.surface,
      colorChecked: p.brand,
      border: `1.5px solid ${p.borderStrong}`,
      borderChecked: `1.5px solid ${p.brand}`,
      borderFocus: `1.5px solid ${p.brand}`,
      boxShadowFocus: 'none',
      checkMarkColor: p.onBrand,
      textColor: p.text,
    },
    Slider: {
      railHeight: '6px',
      railColor: p.rail,
      railColorHover: p.rail,
      fillColor: p.brand,
      fillColorHover: p.brand,
      handleSize: '18px',
      handleColor: '#FFFFFF',
      handleBoxShadow: `inset 0 0 0 3px ${p.brand}`,
      handleBoxShadowHover: `inset 0 0 0 3px ${p.brand}`,
      handleBoxShadowActive: `inset 0 0 0 3px ${p.brand}`,
      handleBoxShadowFocus: `inset 0 0 0 3px ${p.brand}, 0 0 0 3px ${p.brand}59`,
    },
    Input: {
      heightMedium: '42px',
      borderRadius: '10px',
      color: p.surface,
      colorFocus: p.surface,
      border: `1px solid ${p.border}`,
      borderHover: `1px solid ${p.borderStrong}`,
      borderFocus: `1px solid ${p.brand}`,
      boxShadowFocus: 'none',
    },
    InputNumber: {
      peers: {
        Input: { heightMedium: '42px', borderRadius: '10px' },
      },
    },
    Button: {
      heightMedium: '44px',
      borderRadiusMedium: '10px',
      fontWeight: '600',
    },
    Drawer: {
      color: p.menu,
      boxShadow: p.shadow,
    },
    Tooltip: {
      peers: {
        Popover: {
          color: p.menu,
          textColor: p.text,
          borderRadius: '8px',
          boxShadow: p.shadow,
        },
      },
    },
    Popover: {
      color: p.menu,
      textColor: p.text,
      borderRadius: '10px',
      boxShadow: p.shadow,
    },
  };
}

const lightControls = controlOverrides(lightPalette);
const darkControls = controlOverrides(darkPalette);

export const lightThemeOverrides: GlobalThemeOverrides = {
  ...lightControls,
  common: {
    ...lightControls.common,
    // Keep <body> the same color as the Layout background: Safari 26+ ignores
    // theme-color and derives its browser chrome tint from the body background.
    primaryColor: '#1F7ADB',
    primaryColorHover: '#3D8FE8',
    primaryColorPressed: '#1865B8',
    primaryColorSuppl: '#3D8FE8',
    bodyColor: '#f1f5f9',
    fontFamily: 'var(--vk-font), system-ui, sans-serif',
    fontFamilyMono: "'JetBrains Mono', monospace",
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
  ...darkControls,
  common: {
    ...darkControls.common,
    primaryColor: '#4FA8FF',
    primaryColorHover: '#6EB6FF',
    primaryColorPressed: '#2F8BE6',
    primaryColorSuppl: '#6EB6FF',
    // Match the Layout background (see lightThemeOverrides.common.bodyColor)
    bodyColor: '#0E0F14',
    fontFamily: 'var(--vk-font), system-ui, sans-serif',
    fontFamilyMono: "'JetBrains Mono', monospace",
  },

  Notification: {
    color: '#1D2029',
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
    siderColor: '#121319',
    siderBorderColor: 'transparent',
  },

  Card: {
    color: '#16181F',
    borderColor: '#282828',
  },

  Table: {
    tdColor: '#232323',
    thColor: '#353535',
  },
};
