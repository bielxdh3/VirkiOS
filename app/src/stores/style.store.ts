import { useColorMode, useMediaQuery, usePreferredDark } from '@vueuse/core';
import { defineStore } from 'pinia';
import { type Ref, computed, ref, watch } from 'vue';
import { useITStorage } from '@/composable/queryParams';
import { darkThemeOverrides, lightThemeOverrides } from '@/themes';

export const useStyleStore = defineStore('style', {
  state: () => {
    // Same storage key + values ('auto' | 'light' | 'dark') as VueUse useDark,
    // which the pre-paint script in index.html reads before Vue mounts.
    const themeMode = useColorMode({ emitAuto: true, initialValue: 'dark' });
    const prefersDark = usePreferredDark();
    const isDarkTheme = computed(() => (themeMode.value === 'auto' ? prefersDark.value : themeMode.value === 'dark'));
    const toggleDark = () => {
      themeMode.value = isDarkTheme.value ? 'light' : 'dark';
    };
    const isSmallScreen = useMediaQuery('(max-width: 700px)');
    // Drawer layout (sidebar becomes a drawer) below 900px; tools keep using isSmallScreen (700px)
    const isNarrowLayout = useMediaQuery('(max-width: 900px)');
    // Tool pages swap the side rail for a bottom bar on phones
    const isPhone = useMediaQuery('(max-width: 640px)');
    // One preferences drawer for the whole app (rendered by base.layout); sidebars and the bottom bar open it
    const isPrefsOpen = ref(false);
    const isMenuCollapsed = useITStorage('isMenuCollapsed', isNarrowLayout.value) as Ref<boolean>;
    // A saved "open" state must never cover the content on load in the drawer layout
    if (isNarrowLayout.value) {
      isMenuCollapsed.value = true;
    }

    watch(isNarrowLayout, (v) => (isMenuCollapsed.value = v));

    // Keep browser UI (iOS Safari chrome, PWA title bar) matching the app background
    watch(
      isDarkTheme,
      (isDark) => {
        // Cast: naive-ui's Layout override type resolves to '{}' under
        // tsconfig.vitest.json, even though the value is a plain color string
        const themeColor = (isDark ? darkThemeOverrides.Layout?.color : lightThemeOverrides.Layout?.color) as
          | string
          | undefined;
        document
          .querySelector('meta[name="theme-color"]')
          ?.setAttribute('content', themeColor ?? (isDark ? '#0E0F14' : '#f1f5f9'));
      },
      { immediate: true },
    );

    return {
      themeMode,
      isDarkTheme,
      toggleDark,
      isMenuCollapsed,
      isSmallScreen,
      isNarrowLayout,
      isPhone,
      isPrefsOpen,
    };
  },
});
