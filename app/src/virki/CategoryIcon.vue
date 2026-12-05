<script setup lang="ts">
import Calculator from '~icons/tabler/calculator';
import Code from '~icons/tabler/code';
import AlignLeft from '~icons/tabler/align-left';
import FileTypePdf from '~icons/tabler/file-type-pdf';
import Lock from '~icons/tabler/lock';
import Movie from '~icons/tabler/movie';
import Photo from '~icons/tabler/photo';
import Sparkles from '~icons/tabler/sparkles';
import World from '~icons/tabler/world';
import { CATEGORIES, type CategoryId } from './taxonomy';

const props = withDefaults(defineProps<{ category: CategoryId; size?: 26 | 30 | 34; solid?: boolean }>(), {
  size: 26,
  solid: false,
});

const ICONS = {
  pdf: FileTypePdf,
  midia: Movie,
  imagem: Photo,
  texto: AlignLeft,
  dev: Code,
  cripto: Lock,
  rede: World,
  ia: Sparkles,
  calc: Calculator,
} as const;

const color = computed(() => CATEGORIES.find((c) => c.id === props.category)?.color ?? '#9AA0AA');
const icon = computed(() => ICONS[props.category]);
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
