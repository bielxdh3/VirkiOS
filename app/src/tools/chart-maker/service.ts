// Options follow SnapOtter's chart maker (apps/api/src/routes/tools/chart-maker.ts, AGPL-3.0): bar, line and pie charts
// from a list of numbers. The drawing is done by Chart.js (MIT) in the browser; this part reads the numbers and builds
// the Chart.js configuration.
export { parseChartData, buildChartConfig, PALETTE };
export type { ChartData, ChartType, ChartOptions };

type ChartType = 'bar' | 'line' | 'pie';
interface ChartData {
  labels: string[];
  values: number[];
  /** Lines that were not understood (1-based line numbers). */
  skipped: number[];
}
interface ChartOptions {
  type: ChartType;
  title: string;
  color: string;
  width: number;
  height: number;
  showValues: boolean;
}

const PALETTE = ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac'];

/** One `label, value` per line. The separator can be a comma, a semicolon or a tab; with ; or tab the value may use a decimal comma. */
function parseChartData(text: string): ChartData {
  const data: ChartData = { labels: [], values: [], skipped: [] };
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line) {
      return;
    }
    const semi = /^(.+)[\t;]\s*(-?\d+(?:[.,]\d+)?)$/.exec(line);
    const comma = /^(.+),\s*(-?\d+(?:\.\d+)?)$/.exec(line);
    const match = semi ?? comma;
    if (!match) {
      data.skipped.push(index + 1);
      return;
    }
    data.labels.push(match[1].trim());
    data.values.push(Number(match[2].replace(',', '.')));
  });
  return data;
}

/** A plain object Chart.js accepts. A white background is drawn by the `background` plugin the caller registers. */
function buildChartConfig(data: ChartData, o: ChartOptions) {
  const pie = o.type === 'pie';
  return {
    type: o.type,
    data: {
      labels: data.labels,
      datasets: [{
        label: o.title || '',
        data: data.values,
        backgroundColor: pie ? data.values.map((_, i) => PALETTE[i % PALETTE.length]) : o.color,
        borderColor: pie ? '#ffffff' : o.color,
        borderWidth: o.type === 'line' ? 3 : pie ? 2 : 0,
        tension: 0.25,
        fill: false,
      }],
    },
    options: {
      responsive: false,
      animation: false,
      devicePixelRatio: 1,
      plugins: {
        title: { display: Boolean(o.title), text: o.title, font: { size: 22 }, color: '#222222' },
        legend: { display: pie, position: 'right' as const },
        valueLabels: { show: o.showValues },
      },
      scales: pie ? {} : { y: { beginAtZero: true, grid: { color: '#e5e5e5' } }, x: { grid: { display: false } } },
    },
  };
}
