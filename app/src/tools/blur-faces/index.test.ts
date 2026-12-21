import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { optionDefaults } from '@/virki/templates/option-defaults';
import './index';

describe('hide faces defaults', () => {
  it('starts with useful strength and padding instead of zero-strength masking', () => {
    const config = vkToolConfigs().find((tool) => tool.id === 'blur-faces');
    expect(config).toBeDefined();
    expect(optionDefaults(config!)).toMatchObject({ strength: 60, padding: 20 });
    expect(config!.options.find((option) => option.key === 'strength')).toMatchObject({ kind: 'range', min: 1, default: 60 });
  });
});
