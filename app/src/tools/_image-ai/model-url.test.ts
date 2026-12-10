import { describe, expect, it } from 'vitest';
import { modelUrl } from './model-url';

describe('modelUrl', () => {
  it.each(['https://mirror.example/hub', 'https://mirror.example/hub/'])('keeps the mirror path and uses one slash for %s', (remoteHost) => {
    expect(modelUrl('/models/face.tflite', remoteHost)).toBe('https://mirror.example/hub/models/face.tflite');
  });
});
