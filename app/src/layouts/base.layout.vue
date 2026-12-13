<script lang="ts" setup>
import Home2 from '~icons/tabler/home-2';
import Menu2 from '~icons/tabler/menu-2';
import { NIcon, useThemeVars } from 'naive-ui';
import MenuLayout from '../components/MenuLayout.vue';
import NavbarButtons from '../components/NavbarButtons.vue';
import { useRoute } from 'vue-router';
import ToolRail from '@/virki/ToolRail.vue';
import VirkiSidebar from '@/virki/VirkiSidebar.vue';
import PrefsDrawer from '@/virki/kit/PrefsDrawer.vue';
import SiteFooter from '@/virki/kit/SiteFooter.vue';
import { config } from '@/config';
import { useStyleStore } from '@/stores/style.store';
import { isStandalone } from '@/virki/download/standalone';

const themeVars = useThemeVars();
const styleStore = useStyleStore();

// Expose the navbar height so the mobile menu (MenuLayout.vue) can position
// itself right under the always-visible top bar.
const navbarRef = ref<HTMLElement | null>(null);
const { height: navbarHeight } = useElementSize(navbarRef, undefined, { box: 'border-box' });
watchEffect(() => {
  document.documentElement.style.setProperty('--app-topbar-height', `${Math.round(navbarHeight.value)}px`);
});

const standalone = isStandalone();
const route = useRoute();
// Tool pages have their own frame (top bar in tool.layout.vue, icon rail); home and categories keep the full sidebar.
const isToolRoute = computed(() => Boolean(route.meta.isTool));
const { locale } = useI18n();
</script>

<template>
  <!-- Standalone (downloaded) page: just the tool, no sidebar and no navbar buttons. -->
  <div v-if="standalone" class="page-content standalone-content">
    <slot />
  </div>
  <div v-else-if="isToolRoute" class="vk-shell">
    <ToolRail :phone="styleStore.isPhone" @prefs="styleStore.isPrefsOpen = true" />
    <div class="vk-shell-main">
      <div class="page-content">
        <slot />
      </div>
      <SiteFooter />
    </div>
  </div>
  <MenuLayout v-else class="menu-layout" :class="{ isNarrowLayout: styleStore.isNarrowLayout }">
    <template #sider>
      <div v-if="styleStore.isNarrowLayout" mb-24px mt-16px flex justify-center>
        <NavbarButtons />
      </div>

      <VirkiSidebar />
    </template>

    <template #content>
      <div ref="navbarRef" class="navbar" flex items-center justify-center gap-2>
        <c-button
          circle
          variant="text"
          :aria-label="$t('home.toggleMenu')"
          @click="styleStore.isMenuCollapsed = !styleStore.isMenuCollapsed"
        >
          <NIcon size="25" :component="Menu2" />
        </c-button>

        <c-tooltip :tooltip="$t('home.home')" position="bottom">
          <c-button to="/" circle variant="text" :aria-label="$t('home.home')">
            <NIcon size="25" :component="Home2" />
          </c-button>
        </c-tooltip>

        <c-tooltip :tooltip="$t('home.uiLib')" position="bottom">
          <c-button
            v-if="config.app.env === 'development'"
            to="/c-lib"
            circle
            variant="text"
            :aria-label="$t('home.uiLib')"
          >
            <icon-mdi:brush-variant text-20px />
          </c-button>
        </c-tooltip>

        <Suspense>
          <command-palette :key="locale" />
        </Suspense>

        <div>
          <NavbarButtons v-if="!styleStore.isNarrowLayout" />
        </div>

      </div>
      <!-- Positioned wrapper so the route-change loading overlay (see router.ts)
           can cover just the page, leaving the nav bar and menu visible. -->
      <div class="page-content">
        <slot />
      </div>
      <SiteFooter />
    </template>
  </MenuLayout>
  <PrefsDrawer v-if="!standalone" v-model:show="styleStore.isPrefsOpen" />
</template>

<style lang="less" scoped>
// ::v-deep(.n-layout-scroll-container) {
//     @percent: 4%;
//     @position: 25px;
//     @size: 50px;
//     @color: #eeeeee25;
//     background-image: radial-gradient(@color @percent, transparent @percent),
//         radial-gradient(@color @percent, transparent @percent);
//     background-position: 0 0, @position @position;
//     background-size: @size @size;
// }

.page-content {
  position: relative;
}

.vk-shell {
  display: flex;
  min-height: 100vh;
  min-height: 100dvh;
}

.vk-shell-main {
  flex: 1;
  min-width: 0;
}

.standalone-content {
  padding: 13px;
}

// Mobile: the top bar stays visible while scrolling, and the full-width menu
// (see MenuLayout.vue) opens right under it.
.navbar {
  @media (max-width: 900px) {
    position: sticky;
    top: 0;
    z-index: 20;
    // Bleed over the scroll container's 13px padding so content scrolls
    // under an opaque, full-width bar.
    margin: -13px -13px 13px;
    padding: 13px;
    background-color: v-bind('themeVars.bodyColor');
  }
}
</style>
