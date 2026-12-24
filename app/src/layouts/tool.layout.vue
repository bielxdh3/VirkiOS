<script lang="ts" setup>
import DeviceDesktop from '~icons/tabler/device-desktop';
import World from '~icons/tabler/world';

import ArrowLeft from '~icons/tabler/arrow-left';
import { useRoute, useRouter } from 'vue-router';
import { useHead } from '@unhead/vue';
import type { ReactiveHead } from '@unhead/vue';

// Async: keeps markdown-it (~50 KB gzip with its dependency tree) out of the
// startup bundle; it loads with the first tool page instead.
const VueMarkdown = defineAsyncComponent(() => import('vue-markdown-render'));

import { useThemeVars } from 'naive-ui';
import { useTheme } from '../ui/c-link/c-link.theme';
import FavoriteButton from '@/components/FavoriteButton.vue';
import NavbarButtons from '@/components/NavbarButtons.vue';
import type { Tool } from '@/tools/tools.types';
import CategoryIcon from '@/virki/CategoryIcon.vue';
import DownloadButton from '@/virki/download/DownloadButton.vue';
import LoginGate from '@/virki/auth/LoginGate.vue';
import CodeLinks from '@/virki/kit/CodeLinks.vue';
import { isStandalone } from '@/virki/download/standalone';
import { categoryById, classifyTool, slugify } from '@/virki/taxonomy';

const route = useRoute();
const router = useRouter();
// A downloaded page is just the tool: no top bar, no way "back" to the portal.
const standalone = isStandalone();

const head = computed<ReactiveHead>(() => ({
  title: `${route.meta.name} - Virki OS`,
  meta: [
    {
      itemprop: 'name',
      content: `${route.meta.name} - Virki OS`,
    },
    {
      property: 'og:title',
      content: `${route.meta.name} - Virki OS`,
    },
    {
      property: 'twitter:title',
      content: `${route.meta.name} - Virki OS`,
    },
    {
      name: 'description',
      content: route.meta?.description as string,
    },
    {
      itemprop: 'description',
      content: route.meta?.description as string,
    },
    {
      property: 'og:description',
      content: route.meta?.description as string,
    },
    {
      property: 'twitter:description',
      content: route.meta?.description as string,
    },
    {
      name: 'keywords',
      content: ((route.meta.keywords ?? []) as string[]).join(','),
    },
  ],
}));
useHead(head);
const { t, locale } = useI18n();

const i18nKey = computed<string>(() => route.path.trim().replace('/', ''));
const toolTitle = computed<string>(() => t(`tools.${i18nKey.value}.title`, String(route.meta.name)));
const toolDescription = computed<string>(() => t(`tools.${i18nKey.value}.description`, String(route.meta.description)));
const toolFooter = computed<string>(() => {
  const createLink = (linkText: string, url: string) => {
    return `[${linkText.replace(/[\\[\]]/g, '\\$&')}](${url.replace(/\(/g, '%28').replace(/\)/g, '%29')})`;
  };
  let footer = t(`tools.${i18nKey.value}.footer`, String(route.meta.footer));
  if (footer === 'undefined') {
    footer = '';
  }
  const npmPackages = ((route.meta.npmPackages as string[]) || []).map((packageName) =>
    createLink(packageName, packageName.includes('://') ? packageName : `https://www.npmjs.com/package/${packageName}`),
  );
  return (
    (npmPackages.length > 0 ? `${t('tools.tool.layout.text.made-with-npmpackages', [npmPackages.join(', ')])}\n` : '') +
    footer
  ).trim();
});
// route.meta spreads the untranslated tool config, so `category` is the upstream value.
const classified = computed(() =>
  classifyTool({ path: route.path, category: String(route.meta.category ?? ''), rawCategory: route.meta.rawCategory as string | undefined }),
);
const categoryLabel = computed(() => categoryById(classified.value.category).label);
const codeTool = computed(() => ({
  path: route.path,
  folder: route.meta.folder as string | undefined,
  source: route.meta.source as Tool['source'],
}));

// vue-router keeps the previous entry in history.state.back: when there is none (the tool was opened
// directly), "Voltar" goes to the category page instead of leaving the site.
function goBack() {
  if (window.history.state?.back) {
    router.back();
  } else {
    router.push(`/c/${classified.value.category}`);
  }
}
const downloadTools = computed(() => [{ path: route.path, externalUrl: route.meta.externalUrl as string | undefined }]);
const themeVars = useThemeVars();

const linkTheme = useTheme();
</script>

<template>
  <div class="vk-tool-page">
    <header v-if="!standalone" class="vk-topbar">
      <button type="button" class="vk-back" data-test="back" @click="goBack"><ArrowLeft /> {{ t('toolPage.back') }}</button>
      <span class="vk-crumb" data-test="crumb"><span class="vk-crumb-cat"><router-link :to="`/c/${classified.category}`">{{ categoryLabel }}</router-link> / </span><b>{{ toolTitle }}</b></span>
      <div class="vk-topbar-end">
        <Suspense>
          <command-palette :key="locale" class="vk-palette" />
        </Suspense>
        <NavbarButtons />
      </div>
    </header>

    <div class="vk-tool-body">
      <div class="tool-layout">
        <!-- A Virki-made tool (route meta vk) draws its own header in its template, like the approved sketch: one title, not two. -->
        <div v-if="!route.meta.vk" class="tool-header">
          <div class="header-row">
            <span class="tool-icon-tile" aria-hidden="true">
              <CategoryIcon :category="classified.category" :size="30" solid />
            </span>
            <div class="header-main">
              <n-h1>
                {{ toolTitle }}
                <n-tooltip placement="right" trigger="click" content-class="tool-privacy-info">
                  <template #trigger>
                    <World v-if="route.meta.externAccessDescription" class="tool-privacy-icon" />
                    <DeviceDesktop v-else class="tool-privacy-icon" />
                  </template>
                  <VueMarkdown
                    v-if="route.meta.externAccessDescription"
                    :source="route.meta.externAccessDescription as string"
                    :options="{ linkify: true }"
                  />
                  <template v-else>
                    {{ $t('tools.tool.layout.text.runs-entirely-in-your-browser-no-external-requests') }}
                  </template>
                </n-tooltip>
              </n-h1>
            </div>

            <div>
              <FavoriteButton :tool="{ name: route.meta.name, path: route.path } as Tool" />
            </div>
          </div>

          <div class="description">
            {{ toolDescription }}
          </div>
        </div>
      </div>

      <div class="tool-content">
        <LoginGate v-if="route.meta.requiresLogin">
          <Suspense>
            <slot />
          </Suspense>
        </LoginGate>
        <Suspense v-else>
          <slot />
        </Suspense>
      </div>

      <DownloadButton :label="t('virkiDownload.button.tool', { name: toolTitle })" :tools="downloadTools" :zip-name="`${slugify(toolTitle)}.zip`" />

      <div class="tool-footer">
        <VueMarkdown :source="toolFooter" />
      </div>
    </div>

    <CodeLinks :tool="codeTool" />
  </div>
</template>

<style lang="less">
.tool-privacy-info {
  p {
    margin: 0;
  }
  a {
    color: inherit !important;
    font-style: italic;
  }
}
</style>

<style lang="less" scoped>
.tool-privacy-icon {
  display: inline-block;
  height: 0.6em;
}
.tool-content {
  display: flex;
  flex-direction: row;
  justify-content: center;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 16px;
  overflow-x: auto;

  > :deep(*) {
    flex: 0 1 1200px;
    min-width: 0;
  }
}

.vk-tool-page {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.vk-topbar {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-shrink: 0;
  height: 60px;
  padding: 0 32px;
  border-bottom: 1px solid var(--vk-border);
}
.vk-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  font-size: 13px;
  font-family: inherit;
  color: var(--vk-text);
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: 8px;
  cursor: pointer;
}
.vk-back:hover { border-color: var(--vk-surface-2); }
.vk-back:focus-visible { outline: 2px solid var(--vk-brand); outline-offset: 2px; }
.vk-crumb {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  color: var(--vk-text-2);

  a { color: inherit; text-decoration: none; &:hover { color: var(--vk-brand-text); } }
  b { color: var(--vk-text); font-weight: 500; }
}
.vk-topbar-end {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}
.vk-palette { width: 220px; }

.vk-tool-body {
  width: 100%;
  box-sizing: border-box;
  padding: 0 32px 28px;
}

@media (max-width: 640px) {
  .vk-topbar { padding: 0 16px; }
  .vk-back { height: 44px; padding: 0 14px; }
  .vk-palette { display: none; }
  // the tool name matters more than its category on a narrow bar
  .vk-crumb-cat { display: none; }
  .vk-tool-body { padding: 0 16px 28px; }
  // room for the bottom bar
  .vk-tool-page { padding-bottom: 56px; }
}

.tool-layout {
  max-width: 1200px;
  margin: 0 auto;
  box-sizing: border-box;

  .tool-header {
    padding: 32px 0 24px;
    width: 100%;
    max-width: 960px;
    margin: 0 auto;

    .header-row {
      display: flex;
      flex-wrap: nowrap;
      align-items: flex-start;
      gap: 16px;
    }

    .tool-icon-tile {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: none;
      width: 52px;
      height: 52px;
      border: 1px solid var(--vk-border);
      border-radius: 14px;
      background: color-mix(in srgb, var(--vk-brand) 12%, var(--vk-surface));
    }

    .header-main {
      flex: 1;
      min-width: 0;
      padding-top: 2px;
    }

    .n-h1 {
      color: var(--vk-text);
      font-family: var(--vk-font);
      font-size: 24px;
      font-weight: 700;
      margin: 0;
      overflow-wrap: anywhere;
      line-height: 1.2;
    }

    .description {
      margin: 8px 0 0 68px;
      color: var(--vk-text-2);
      line-height: 1.6;
    }
  }
}
.tool-footer {
  opacity: 0.7;
  font-size: 12px;
  text-align: center;

  ::v-deep(a) {
    color: v-bind('themeVars.textColor1');
    font-style: italic;
  }
}
::v-deep(.external-tool) a {
  line-height: inherit;
  font-family: inherit;
  font-size: inherit;
  border: none;
  cursor: pointer;
  text-decoration: none;
  font-weight: 400;
  color: v-bind('linkTheme.default.textColor');
  border-radius: 4px;
  transition: color cubic-bezier(0.4, 0, 0.2, 1) 0.3s;

  outline-offset: 1px;

  &:hover {
    color: v-bind('linkTheme.default.hover.textColor');
  }

  &:active {
    color: v-bind('linkTheme.default.textColor');
  }

  &:focus {
    color: v-bind('linkTheme.default.outline.color');
  }
}
</style>
