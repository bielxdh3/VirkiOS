<script setup lang="ts">
import type { Component } from 'vue';
import { useEntrance } from '../../kit/entrance';
import PrivacyBadge from './PrivacyBadge.vue';

defineProps<{ title: string; description: string; icon?: Component }>();

const root = ref<HTMLElement>();
const entrance = useEntrance(root);
// The header, the panel and the blocks inside it come in one after the other.
onMounted(() => {
  root.value?.querySelectorAll('.vk-panel > *').forEach((el) => el.classList.add('vk-a'));
  entrance.start();
});
</script>

<template>
  <div ref="root" class="vk-tool">
    <header class="vk-tool-head vk-a">
      <div v-if="icon" class="vk-tool-icon vk-nod" aria-hidden="true"><component :is="icon" /></div>
      <div>
        <h1>{{ title }}</h1>
        <p>{{ description }} <PrivacyBadge /></p>
      </div>
    </header>
    <section class="vk-panel vk-a"><slot /></section>
  </div>
</template>

<style scoped>
.vk-tool {
  width: 100%;
  max-width: 960px;
  padding: 40px 32px 28px;
  margin: 0 auto;
}

.vk-tool-head {
  display: flex;
  gap: 16px;
  align-items: center;
  margin-bottom: 28px;
}

.vk-tool-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  font-size: 26px;
  color: #fff;
  background: var(--vk-brand);
  border-radius: 14px;
}

h1 {
  margin: 0 0 4px;
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

p {
  margin: 0;
  font-size: 14px;
  color: var(--vk-text-2);
}

.vk-panel {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 24px;
  background: var(--vk-sidebar);
  border: 1px solid var(--vk-border);
  border-radius: 14px;
}

@media (max-width: 640px) {
  .vk-tool {
    padding: 24px 16px;
  }

  .vk-panel {
    padding: 16px;
  }
}
</style>
