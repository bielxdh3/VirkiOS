<script setup lang="ts">
import { useHead } from '@vueuse/head';
import HomeConsole from '@/virki/HomeConsole.vue';

const { locale } = useI18n();

const desc = 'Virki OS - Ferramentas que rodam no seu navegador. PDF, imagem, texto, dados e mais, sem enviar nada para servidores.';
const title = 'Virki OS - Ferramentas que rodam no seu navegador';

useHead({
  title,
  meta: [
    {
      itemprop: 'name',
      content: title,
    } as never,
    {
      property: 'og:title',
      content: title,
    },
    {
      property: 'twitter:title',
      content: title,
    },
    {
      name: 'description',
      content: desc,
    },
    {
      itemprop: 'description',
      content: desc,
    } as never,
    {
      property: 'og:description',
      content: desc,
    },
    {
      property: 'twitter:description',
      content: desc,
    },
  ],
});
</script>

<template>
  <HomeConsole :key="locale" />
</template>
