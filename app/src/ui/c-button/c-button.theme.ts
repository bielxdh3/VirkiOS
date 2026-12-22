import { darken, lighten } from '../color/color.models';
import { defineThemes } from '../theme/theme.models';
import { appThemes } from '../theme/themes';

function createState({
  textColor,
  backgroundColor,
  hoverBackground,
  hoveredTextColor = textColor,
  pressedBackground,
  pressedTextColor = textColor,
}: {
  textColor: string;
  backgroundColor: string;
  hoverBackground: string;
  hoveredTextColor?: string;
  pressedBackground: string;
  pressedTextColor?: string;
}) {
  return {
    textColor,
    backgroundColor,
    hover: { textColor: hoveredTextColor, backgroundColor: hoverBackground },
    pressed: { textColor: pressedTextColor, backgroundColor: pressedBackground },
  };
}

function createTheme({ style }: { style: 'light' | 'dark' }) {
  const theme = appThemes[style];
  const brand = style === 'dark' ? '#4FA8FF' : '#1F7ADB';
  const brandHover = style === 'dark' ? '#6EB6FF' : '#3D8FE8';
  const brandPressed = style === 'dark' ? '#2F8BE6' : '#1865B8';
  const onBrand = style === 'dark' ? '#0E0F14' : '#000000';

  return {
    size: {
      small: {
        height: '32px',
        fontSize: '12px',
      },
      medium: {
        height: '44px',
        fontSize: '14px',
      },
      large: {
        height: '48px',
        fontSize: '16px',
      },
    },

    basic: {
      default: createState({
        textColor: theme.text.baseColor,
        backgroundColor: theme.default.color,
        hoverBackground: theme.default.colorHover,
        pressedBackground: theme.default.colorPressed,
      }),
      primary: createState({
        textColor: onBrand,
        backgroundColor: brand,
        hoverBackground: brandHover,
        pressedBackground: brandPressed,
        pressedTextColor: style === 'light' ? '#FFFFFF' : undefined,
      }),
      warning: createState({
        textColor: theme.warning.color,
        backgroundColor: theme.warning.colorFaded,
        hoverBackground: lighten(theme.warning.colorFaded, 30),
        pressedBackground: darken(theme.warning.colorFaded, 30),
      }),
      error: createState({
        textColor: theme.error.color,
        backgroundColor: theme.error.colorFaded,
        hoverBackground: lighten(theme.error.colorFaded, 30),
        pressedBackground: darken(theme.error.colorFaded, 30),
      }),
    },
    text: {
      default: createState({
        textColor: theme.text.baseColor,
        backgroundColor: 'transparent',
        hoverBackground: theme.default.colorHover,
        pressedBackground: theme.default.colorPressed,
      }),
      primary: createState({
        // Brand blue is too light for a label on light surfaces, above all under the blue overlays.
        textColor: style === 'dark' ? brand : '#135696',
        backgroundColor: 'transparent',
        hoverBackground: style === 'dark' ? 'rgba(79, 168, 255, 0.16)' : 'rgba(31, 122, 219, 0.14)',
        pressedBackground: style === 'dark' ? 'rgba(79, 168, 255, 0.24)' : 'rgba(31, 122, 219, 0.22)',
      }),
      warning: createState({
        textColor: darken(theme.warning.color, 20),
        backgroundColor: 'transparent',
        hoverBackground: theme.warning.colorFaded,
        pressedBackground: darken(theme.warning.colorFaded, 30),
      }),
      error: createState({
        textColor: darken(theme.error.color, 20),
        backgroundColor: 'transparent',
        hoverBackground: theme.error.colorFaded,
        pressedBackground: darken(theme.error.colorFaded, 30),
      }),
    },
  };
}

export const { themes, useTheme } = defineThemes({
  dark: createTheme({ style: 'dark' }),
  light: createTheme({ style: 'light' }),
});
