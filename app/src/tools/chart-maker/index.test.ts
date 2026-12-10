// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import './index';

vi.mock('chart.js', () => ({
  Chart: class {
    static register() {}
    destroy() {}
  },
  BarController: {},
  BarElement: {},
  LineController: {},
  LineElement: {},
  PointElement: {},
  PieController: {},
  ArcElement: {},
  CategoryScale: {},
  LinearScale: {},
  Title: {},
  Legend: {},
}));

const originalToBlob = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'toBlob');
HTMLCanvasElement.prototype.toBlob = function (callback) {
  callback(new Blob(['chart'], { type: 'image/png' }));
};

afterEach(() => {
  if (originalToBlob) {
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', originalToBlob);
  }
  else {
    Reflect.deleteProperty(HTMLCanvasElement.prototype, 'toBlob');
  }
});

describe('chart-maker', () => {
  it('reports the line numbers of rows it cannot read', async () => {
    const config = vkToolConfigs().find((candidate) => candidate.id === 'chart-maker')!;
    const result = await config.run({ id: 'chart', text: 'January, 120\nnot a number\nMarch, 140' }, {}, {
      signal: new AbortController().signal,
      progress: () => {},
    });

    expect(result).toMatchObject({ status: 'error', error: { code: 'invalid-lines', details: '2' } });
  });
});
