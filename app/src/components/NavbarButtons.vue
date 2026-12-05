<script setup lang="ts">
import type { Component } from 'vue';
import { NIcon, useThemeVars } from 'naive-ui';
import IconBrandGithub from '~icons/tabler/brand-github';
import IconCheck from '~icons/tabler/check';
import IconInfoCircle from '~icons/tabler/info-circle';
import IconLanguage from '~icons/tabler/language';
import { appLocales } from '@/plugins/i18n.plugin';
import { useStyleStore } from '@/stores/style.store';

const styleStore = useStyleStore();
const themeVars = useThemeVars();

const { locale, t } = useI18n();

const localesLong: Record<string, string> = {
  en: 'English',
  de: 'Deutsch',
  da: 'Dansk',
  es: 'Español',
  fr: 'Français',
  ga: 'Gaeilge',
  it: 'Italiano',
  nl: 'Nederlands',
  no: 'Norwegian',
  pl: 'Polski',
  pt: 'Português',
  ru: 'Русский',
  tr: 'Türkçe',
  el: 'ελληνικά',
  uk: 'Українська',
  ko: '한국인',
  zh: '中文',
  'zh-TW': '繁體中文',
  vi: 'Tiếng Việt',
  ar: 'عربي',
  hi: 'हिन्दी',
  id: 'Bahasa Indonesia',
};

function renderIcon(icon: Component) {
  return () => h(NIcon, null, { default: () => h(icon) });
}

function optionLabel(text: string, isActive: boolean) {
  return () => h('span', { style: isActive ? { color: themeVars.value.primaryColor } : {} }, text);
}

const languageOptions = computed(() =>
  appLocales.map((availableLocale) => ({
    key: availableLocale,
    label: optionLabel(localesLong[availableLocale] ?? availableLocale, availableLocale === locale.value),
    icon: availableLocale === locale.value ? renderIcon(IconCheck) : undefined,
  })),
);

function onLanguageSelect(key: string) {
  locale.value = key;
}

// Keep wheel gestures inside the menu even in engines without overscroll-behavior.
function containLanguageMenuScroll(event: WheelEvent) {
  if (event.ctrlKey) {
    return;
  }
  const scroller = (event.currentTarget as HTMLElement).querySelector('.n-scrollbar-container');
  if (!scroller) {
    return;
  }
  if (
    (event.deltaY < 0 && scroller.scrollTop <= 0) ||
    (event.deltaY > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1)
  ) {
    event.preventDefault();
  }
}

// The mobile menu closes on navigation (MenuLayout watches the route), but
// clicking About while already on /about doesn't navigate — close explicitly.
function closeMenuOnSmallScreen() {
  if (styleStore.isNarrowLayout) {
    styleStore.isMenuCollapsed = true;
  }
}
</script>

<template>
  <c-tooltip :tooltip="$t('home.nav.about')" position="bottom">
    <c-button circle variant="text" to="/about" :aria-label="$t('home.nav.aboutLabel')" @click="closeMenuOnSmallScreen">
      <n-icon size="25" :component="IconInfoCircle" />
    </c-button>
  </c-tooltip>

  <n-dropdown
    class="language-dropdown"
    :options="languageOptions"
    trigger="click"
    scrollable
    @select="onLanguageSelect"
    @wheel="containLanguageMenuScroll"
  >
    <c-button circle variant="text" :aria-label="t('home.nav.language', 'Language')">
      <n-icon size="25" :component="IconLanguage" />
    </c-button>
  </n-dropdown>

  <c-tooltip tooltip="Código no GitHub" position="bottom">
    <c-button
      circle
      variant="text"
      href="https://github.com/bielxdh3/VirkiOS"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Código do Virki OS no GitHub"
    >
      <n-icon size="25" :component="IconBrandGithub" />
    </c-button>
  </c-tooltip>
</template>

<style lang="less">
// The menu is teleported outside this component. Keep it within the viewport,
// with room for its trigger whether the popover opens above or below it.
.language-dropdown {
  max-height: min(400px, calc(50vh - 24px));
  max-height: min(400px, calc(50dvh - 24px));

  .n-scrollbar-container {
    overscroll-behavior-y: contain;
  }
}
</style>

<style lang="less" scoped>
.n-button {
  &:not(:last-child) {
    margin-right: 5px;
  }
}
</style>
