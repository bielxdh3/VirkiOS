// @vitest-environment jsdom
// Leva 2, Task 11 (tools on the Visual template): what holds for the whole batch.
import { describe, expect, it } from 'vitest';
import { subAppTools } from '@/external-tools';
import { tools } from '@/tools';
import { OMNI_MIGRATED } from './migrated';

const BATCH: Record<string, string> = {
  '/omni/image-generic/change-colors': 'image-change-colors',
  '/omni/image-generic/change-opacity': 'image-opacity',
  '/omni/image-generic/create-transparent': 'image-transparent',
  '/omni/video/crop-video': 'video-crop',
};

describe('Task 11 batch', () => {
  it('every old address was a sub-app entry and now maps to its tool', () => {
    for (const [old, id] of Object.entries(BATCH)) {
      expect(subAppTools.map((tool) => tool.path)).toContain(old);
      expect(OMNI_MIGRATED[old]).toBe(`/${id}`);
      expect(tools.map((tool) => tool.path)).toContain(`/${id}`);
      expect(tools.map((tool) => tool.path)).not.toContain(old);
    }
  });
});
