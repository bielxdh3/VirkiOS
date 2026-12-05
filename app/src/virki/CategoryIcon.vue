<script setup lang="ts">
import type { Component } from 'vue';
import Calculator from '~icons/tabler/calculator';
import Code from '~icons/tabler/code';
import AlignLeft from '~icons/tabler/align-left';
import FileTypePdf from '~icons/tabler/file-type-pdf';
import Lock from '~icons/tabler/lock';
import Movie from '~icons/tabler/movie';
import Photo from '~icons/tabler/photo';
import Sparkles from '~icons/tabler/sparkles';
import World from '~icons/tabler/world';
import { type CategoryId, categoryById } from './taxonomy';

const props = withDefaults(defineProps<{ category: CategoryId; size?: 26 | 30 | 34; solid?: boolean }>(), {
  size: 26,
  solid: false,
});

const ICONS: Record<string, Component> = {
  'file-type-pdf': FileTypePdf,
  movie: Movie,
  photo: Photo,
  'align-left': AlignLeft,
  code: Code,
  lock: Lock,
  world: World,
  sparkles: Sparkles,
  calculator: Calculator,
};

const color = computed(() => categoryById(props.category).color);
const icon = computed(() => ICONS[categoryById(props.category).icon] ?? Code);
const iconSize = computed(() => Math.round(props.size * 0.6));
</script>

<template>
  <span
    class="category-icon"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      background: solid ? color : `color-mix(in srgb, ${color} 16%, transparent)`,
      color: solid ? 'var(--vk-bg)' : color,
    }"
  >
    <component :is="icon" :style="{ width: `${iconSize}px`, height: `${iconSize}px` }" />
  </span>
</template>

<style scoped>
.category-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  flex: none;
}
</style>
