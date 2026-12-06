import { computed } from 'vue';
import type { VkToolConfig } from '../kit/define-vk-tool';
import { missingCapabilities } from '../kit/engines';

export { useCapabilities };

/** What this browser lacks of what the tool needs (empty when all is there), for every template. */
function useCapabilities(config: VkToolConfig) {
  const missing = computed(() => missingCapabilities(config.capabilities ?? []));
  return { missing, blocked: computed(() => missing.value.length > 0) };
}
