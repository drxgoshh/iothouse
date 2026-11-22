import uPlot from 'uplot';
import { formatNumber } from './format';

export type Series = {
  x: number[];
  y: Array<number | null>;
  lo?: Array<number | null>;
  hi?: Array<number | null>;
};

export type Chart = {
  set(series: Series | null, label: string, unit: string, digits: number): void;
};

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// uPlot chart with an empty state. Rebuilt when the metric changes, updated in place otherwise.
export function createChart(el: HTMLElement, emptyText: string): Chart {
  let plot: uPlot | null = null;
  let key = '';
  const empty = document.createElement('p');
  empty.className = 'chart-empty';
  empty.textContent = emptyText;

  const destroy = () => {
    plot?.destroy();
    plot = null;
    key = '';
  };

  const ro = new ResizeObserver(() => {
    if (plot) plot.setSize({ width: el.clientWidth, height: plot.height });
  });
  ro.observe(el);

  return {
    set(series, label, unit, digits) {
      if (!series || series.x.length < 2) {
        destroy();
        el.replaceChildren(empty);
        return;
      }
      const banded = !!series.lo && !!series.hi;
      const nextKey = `${label}|${banded}`;
      const data: uPlot.AlignedData = banded
        ? [series.x, series.y, series.hi!, series.lo!]
        : [series.x, series.y];
      if (plot && key === nextKey) {
        plot.setData(data);
        return;
      }
      destroy();
      el.replaceChildren();
      const chalk = css('--chalk-dim');
      const grid = css('--chalk-faint');
      const live = css('--live');
      const font = '11px "Martian Mono", ui-monospace, monospace';
      const axis = { stroke: chalk, font, grid: { stroke: grid, width: 1 }, ticks: { stroke: grid, width: 1 } };
      const fmt = (v: number | null) => (v == null ? '—' : `${formatNumber(v, digits)} ${unit}`);
      const day = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short' });
      const clock = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit' });
      const series2: uPlot.Series[] = [
        {},
        { label, stroke: live, width: 2, points: { show: false }, value: (_u, v) => fmt(v) },
      ];
      if (banded) {
        series2.push({ stroke: 'transparent', points: { show: false }, label: 'Maxim' });
        series2.push({ stroke: 'transparent', points: { show: false }, label: 'Minim' });
      }
      plot = new uPlot(
        {
          width: el.clientWidth,
          height: 210,
          legend: { show: false },
          cursor: { points: { size: 7, fill: live, stroke: css('--ground') } },
          scales: { x: { time: true } },
          axes: [
            { ...axis, space: 70, values: (_u, vals, _i, _s, incr) => vals.map((v) => (incr >= 86400 ? day : clock).format(new Date(v * 1000))) },
            { ...axis, size: 58, values: (_u, vals) => vals.map((v) => formatNumber(v, digits)) },
          ],
          series: series2,
          bands: banded ? [{ series: [2, 3], fill: `${live}26` }] : [],
        },
        data,
        el,
      );
      key = nextKey;
    },
  };
}
