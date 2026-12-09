import { describe, expect, it } from 'vitest';
import { modelUrl } from './model-file';

describe('modelUrl', () => {
  it.each([
    ['https://mirror.example/hub', 'https://mirror.example/hub/models/inpainter.onnx'],
    ['https://mirror.example/hub/', 'https://mirror.example/hub/models/inpainter.onnx'],
  ])('keeps the mirror path and uses one slash for %s', (remoteHost, expected) => {
    expect(modelUrl('/models/inpainter.onnx', remoteHost)).toBe(expected);
  });
});
