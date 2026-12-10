import ChartBar from '~icons/tabler/chart-bar';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import type { Plugin } from 'chart.js';
import { num, pick, text } from '../_image-kit/options';
import { buildChartConfig, parseChartData } from './service';

const TYPES = ['bar', 'line', 'pie'] as const;

/** Draws the chart on a canvas of its own and returns it as a PNG. Chart.js is loaded only when a chart is made. */

async function drawChart(config: ReturnType<typeof buildChartConfig>, width: number, height: number): Promise<Blob> {
  const { Chart, BarController, BarElement, LineController, LineElement, PointElement, PieController, ArcElement, CategoryScale, LinearScale, Title, Legend } = await import('chart.js');
  Chart.register(BarController, BarElement, LineController, LineElement, PointElement, PieController, ArcElement, CategoryScale, LinearScale, Title, Legend);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const chart = new Chart(canvas, {
    ...config,
    plugins: ([
      {
        id: 'background',
        beforeDraw: (c) => {
          c.ctx.save();
          c.ctx.fillStyle = '#ffffff';
          c.ctx.fillRect(0, 0, c.width, c.height);
          c.ctx.restore();
        },
      },
      {
        id: 'valueLabels',
        afterDatasetsDraw: (c) => {
          const options = (c.options.plugins as Record<string, { show?: boolean } | undefined>).valueLabels;
          if (!options?.show) {
            return;
          }
          const { ctx } = c;
          ctx.save();
          ctx.fillStyle = '#222222';
          ctx.font = '14px system-ui, sans-serif';
          ctx.textAlign = 'center';
          c.getDatasetMeta(0).data.forEach((element, i) => {
            const value = config.data.datasets[0].data[i];
            const { x, y } = element.tooltipPosition(true);
            ctx.fillText(String(value), x ?? 0, (y ?? 0) - (config.type === 'pie' ? 0 : 6));
          });
          ctx.restore();
        },
      },
    ] as Plugin[]),
  } as never);
  try {
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to create the image'))), 'image/png'));
  }
  finally {
    chart.destroy();
  }
}

export const tool = defineVkTool({
  id: 'chart-maker',
  template: 'texto',
  category: 'Images',
  icon: ChartBar,
  keywords: ['chart', 'graph', 'bar', 'line', 'pie', 'plot', 'gráfico', 'barras', 'linhas', 'pizza', 'criar gráfico'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/chart-maker.ts', license: 'AGPL-3.0' },
  options: [
    { kind: 'segmented', key: 'type', values: [...TYPES], default: 'bar' },
    { kind: 'text', key: 'title', default: '' },
    { kind: 'color', key: 'color', default: '#4e79a7' },
    { kind: 'checkbox', key: 'showValues', default: true },
    { kind: 'number', key: 'width', unit: 'px', min: 200, max: 3000, default: 900 },
    { kind: 'number', key: 'height', unit: 'px', min: 200, max: 3000, default: 560 },
  ],
  errors: ['no-data', 'invalid-lines'],
  run: async (input, opts) => {
    const data = parseChartData(input.text ?? '');
    if (data.skipped.length) {
      return { id: input.id, status: 'error', error: { code: 'invalid-lines', details: data.skipped.join(', ') } };
    }
    if (data.values.length === 0) {
      return { id: input.id, status: 'error', error: { code: 'no-data' } };
    }
    const width = num(opts.width, 900, 200, 3000);
    const height = num(opts.height, 560, 200, 3000);
    const config = buildChartConfig(data, { type: pick(opts.type, TYPES), title: text(opts.title), color: text(opts.color, '#4e79a7'), width, height, showValues: Boolean(opts.showValues) });
    const blob = await drawChart(config, width, height);
    return { id: input.id, status: 'ok', blob: new File([blob], 'chart.png', { type: 'image/png' }), name: 'chart.png', bytesAfter: blob.size };
  },
});
