/**
 * Charts, on Chart.js 4 (canvas, tree-shaken: only the line, bar and doughnut controllers are
 * registered). The method is the data-viz skill's: the form first, color by its job (the
 * « Cockpit » categorical theme in fixed order, or an entity's own color), thin marks (2 px lines,
 * 4 px rounded ends on the baseline, 2 px of surface between fills), a hover layer by default
 * (crosshair and tooltip), recessive grid and axes, text in text colors, never the series color.
 * Colors come from the CSS tokens (`--chart-*`), read again when the theme changes.
 */
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  type ChartConfiguration,
  type ChartType,
  DoughnutController,
  Filler,
  LinearScale,
  LineController,
  LineElement,
  type Plugin,
  PointElement,
  Tooltip,
} from 'chart.js';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { cn } from '../lib/cn.ts';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  BarController,
  BarElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Filler,
  Tooltip,
);

export interface ChartTheme {
  series: string[];
  grid: string;
  axis: string;
  text: string;
  muted: string;
  surface: string;
  tooltipBg: string;
  font: string;
}

function cssVar(style: CSSStyleDeclaration, name: string, fallback: string): string {
  const v = style.getPropertyValue(name).trim();
  return v || fallback;
}

/** The chart colors of the current theme, read from the CSS tokens. */
export function readChartTheme(el: Element = document.documentElement): ChartTheme {
  const s = getComputedStyle(el);
  const dark = el.closest('.dark') !== null || document.documentElement.classList.contains('dark');
  return {
    series: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => cssVar(s, `--chart-${i}`, '#0b90a4')),
    grid: dark ? 'rgba(255,255,255,0.07)' : '#ebebf2',
    axis: dark ? '#9a9aae' : '#8a8a9c',
    text: dark ? '#ececf3' : '#171628',
    muted: dark ? '#a9a9bb' : '#6f7081',
    surface: dark ? '#1d1c2e' : '#ffffff',
    tooltipBg: dark ? '#2b2a3e' : '#171628',
    font: '"Instrument Sans Variable", ui-sans-serif, system-ui, sans-serif',
  };
}

/** The theme, read again when `.dark` is put on or taken off the root. */
function useChartTheme(): ChartTheme | null {
  const [theme, setTheme] = useState<ChartTheme | null>(null);
  useEffect(() => {
    const read = () => setTheme(readChartTheme());
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style'],
    });
    // Fonts arriving late change the text metrics of the axes.
    void document.fonts?.ready.then(read);
    return () => obs.disconnect();
  }, []);
  return theme;
}

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

/** A vertical hairline under the pointer on line and area charts. */
const crosshair: Plugin = {
  id: 'ppCrosshair',
  afterDatasetsDraw(chart) {
    const active = chart.tooltip?.getActiveElements?.() ?? [];
    const first = active[0];
    if (!first) return;
    const { ctx, chartArea } = chart;
    const x = first.element.x;
    ctx.save();
    ctx.strokeStyle =
      (chart.options.plugins as { ppCrosshair?: { color?: string } } | undefined)?.ppCrosshair
        ?.color ?? '#8a8a9c';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, chartArea.top);
    ctx.lineTo(x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};

function tooltipOptions(t: ChartTheme, format: (v: number) => string) {
  return {
    backgroundColor: t.tooltipBg,
    titleColor: '#ffffff',
    bodyColor: 'rgba(255,255,255,0.86)',
    titleFont: { family: t.font, size: 12, weight: 600 as const },
    bodyFont: { family: t.font, size: 12 },
    padding: { x: 10, y: 8 },
    cornerRadius: 10,
    caretSize: 0,
    boxWidth: 8,
    boxHeight: 8,
    boxPadding: 4,
    usePointStyle: true,
    callbacks: {
      label: (item: { dataset: { label?: string }; raw: unknown }) => {
        const raw = typeof item.raw === 'number' ? item.raw : 0;
        const name = item.dataset.label ? `${item.dataset.label} : ` : '';
        return ` ${name}${format(raw)}`;
      },
    },
  };
}

/** Builds, updates and destroys one Chart.js instance on a canvas. */
function useChart<T extends ChartType>(
  make: (t: ChartTheme) => ChartConfiguration<T>,
  deps: unknown[],
) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const chart = useRef<Chart<T> | null>(null);
  const theme = useChartTheme();
  // biome-ignore lint/correctness/useExhaustiveDependencies: the caller lists what the chart depends on.
  useEffect(() => {
    if (!canvas.current || !theme) return;
    chart.current?.destroy();
    chart.current = new Chart(canvas.current, make(theme));
    return () => {
      chart.current?.destroy();
      chart.current = null;
    };
  }, [theme, ...deps]);
  return canvas;
}

function Frame({
  height,
  className,
  children,
  label,
}: {
  height: number;
  className?: string;
  children: ReactNode;
  label: string;
}) {
  return (
    <div
      className={cn('relative w-full', className)}
      style={{ height }}
      role="img"
      aria-label={label}
    >
      {children}
    </div>
  );
}

export interface Series {
  label: string;
  values: number[];
  /** A fixed color (an entity's own); otherwise the next slot of the Cockpit theme, in order. */
  color?: string;
}

/** Lines over time, filled in a soft gradient when there is a single series. */
export function AreaChart({
  labels,
  series,
  height = 220,
  format = (v) => nf.format(v),
  className,
  label,
}: {
  labels: string[];
  series: Series[];
  height?: number;
  format?: (v: number) => string;
  className?: string;
  /** What the chart shows, for screen readers. */
  label: string;
}) {
  const canvas = useChart<'line'>(
    (t) => ({
      type: 'line',
      data: {
        labels,
        datasets: series.map((s, i) => {
          const color = s.color ?? t.series[i] ?? '#0b90a4';
          return {
            label: s.label,
            data: s.values,
            borderColor: color,
            borderWidth: 2,
            tension: 0.35,
            pointRadius: 0,
            pointHoverRadius: 4,
            pointHoverBorderWidth: 2,
            pointHoverBorderColor: t.surface,
            pointHoverBackgroundColor: color,
            fill: series.length === 1 ? 'origin' : false,
            backgroundColor: (ctx: { chart: Chart }) => {
              const area = ctx.chart.chartArea;
              if (!area) return 'transparent';
              const g = ctx.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
              g.addColorStop(0, `${color}38`);
              g.addColorStop(1, `${color}00`);
              return g;
            },
          };
        }),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 700, easing: 'easeOutQuart' },
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { top: 6, right: 4 } },
        scales: {
          x: {
            grid: { display: false },
            border: { color: t.grid },
            ticks: {
              color: t.axis,
              font: { family: t.font, size: 11 },
              maxRotation: 0,
              autoSkipPadding: 18,
            },
          },
          y: {
            beginAtZero: true,
            grid: { color: t.grid },
            border: { display: false },
            ticks: {
              color: t.axis,
              font: { family: t.font, size: 11 },
              maxTicksLimit: 5,
              padding: 8,
              callback: (v) => format(Number(v)),
            },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: tooltipOptions(t, format),
          ...({ ppCrosshair: { color: t.axis } } as object),
        },
      },
      plugins: [crosshair],
    }),
    [JSON.stringify(labels), JSON.stringify(series)],
  );
  return (
    <Frame height={height} className={className} label={label}>
      <canvas ref={canvas} />
    </Frame>
  );
}

/** Bars: one series in one color (nominal categories never take a color each), or a few, side by side or stacked. */
export function BarChart({
  labels,
  series,
  height = 220,
  horizontal = false,
  stacked = false,
  format = (v) => nf.format(v),
  className,
  label,
}: {
  labels: string[];
  series: Series[];
  height?: number;
  horizontal?: boolean;
  stacked?: boolean;
  format?: (v: number) => string;
  className?: string;
  label: string;
}) {
  const canvas = useChart<'bar'>(
    (t) => {
      const valueAxis = {
        stacked,
        beginAtZero: true,
        grid: { color: t.grid },
        border: { display: false },
        ticks: {
          color: t.axis,
          font: { family: t.font, size: 11 },
          maxTicksLimit: 5,
          padding: 6,
          callback: (v: number | string) => format(Number(v)),
        },
      };
      const categoryAxis = {
        stacked,
        grid: { display: false },
        border: { color: t.grid },
        ticks: { color: t.muted, font: { family: t.font, size: 11 }, autoSkip: false },
      };
      return {
        type: 'bar',
        data: {
          labels,
          datasets: series.map((s, i) => ({
            label: s.label,
            data: s.values,
            backgroundColor: s.color ?? t.series[i] ?? '#0b90a4',
            hoverBackgroundColor: s.color ?? t.series[i] ?? '#0b90a4',
            borderRadius: stacked ? 2 : 4,
            borderSkipped: 'start' as const,
            borderWidth: stacked ? { top: 2 } : 0,
            borderColor: t.surface,
            barPercentage: 0.72,
            categoryPercentage: series.length > 1 && !stacked ? 0.7 : 0.78,
            maxBarThickness: 28,
          })),
        },
        options: {
          indexAxis: horizontal ? 'y' : 'x',
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 650, easing: 'easeOutQuart' },
          interaction: { mode: 'nearest', intersect: true },
          layout: { padding: { top: 4, right: 6 } },
          scales: horizontal
            ? { x: valueAxis, y: categoryAxis }
            : { x: categoryAxis, y: valueAxis },
          plugins: { legend: { display: false }, tooltip: tooltipOptions(t, format) },
        },
      };
    },
    [JSON.stringify(labels), JSON.stringify(series), horizontal, stacked],
  );
  return (
    <Frame height={height} className={className} label={label}>
      <canvas ref={canvas} />
    </Frame>
  );
}

export interface Slice {
  label: string;
  value: number;
  /** The entity's own color (a channel's), or the next Cockpit slot. */
  color?: string;
}

/**
 * A ring for a part-to-whole of a few slices, with its legend beside it: each slice named with its
 * value and share (the direct labels that the light slots need: dataviz « relief » rule).
 */
export function DonutChart({
  slices,
  size = 148,
  center,
  centerLabel,
  format = (v) => nf.format(v),
  className,
  label,
}: {
  slices: Slice[];
  size?: number;
  center?: ReactNode;
  centerLabel?: ReactNode;
  format?: (v: number) => string;
  className?: string;
  label: string;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  const theme = useChartTheme();
  const canvas = useChart<'doughnut'>(
    (t) => ({
      type: 'doughnut',
      data: {
        labels: slices.map((s) => s.label),
        datasets: [
          {
            data: slices.map((s) => s.value),
            backgroundColor: slices.map((s, i) => s.color ?? t.series[i] ?? '#0b90a4'),
            borderColor: t.surface,
            borderWidth: 2,
            borderRadius: 4,
            hoverOffset: 4,
          },
        ],
      },
      options: {
        cutout: '72%',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 700, easing: 'easeOutQuart' },
        layout: { padding: 4 },
        plugins: { legend: { display: false }, tooltip: tooltipOptions(t, format) },
      },
    }),
    [JSON.stringify(slices)],
  );
  return (
    <div className={cn('flex items-center gap-5', className)}>
      <div
        className="relative shrink-0"
        style={{ width: size, height: size }}
        role="img"
        aria-label={label}
      >
        <canvas ref={canvas} />
        {center !== undefined ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-2xl font-semibold leading-none tracking-tight tabular-nums">
              {center}
            </span>
            {centerLabel ? (
              <span className="mt-1 text-[11px] text-muted-foreground">{centerLabel}</span>
            ) : null}
          </div>
        ) : null}
      </div>
      <ul className="min-w-0 flex-1 space-y-2 text-[13px]">
        {slices.map((s, i) => (
          <li key={s.label} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-2.5 shrink-0 rounded-[3px]"
              style={{ backgroundColor: s.color ?? theme?.series[i] ?? '#0b90a4' }}
            />
            <span className="min-w-0 flex-1 truncate text-secondary-foreground">{s.label}</span>
            <span className="font-medium tabular-nums">{format(s.value)}</span>
            <span className="w-10 text-right text-[12px] tabular-nums text-muted-foreground">
              {Math.round((s.value / total) * 100)} %
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A tiny trend line, no axis: the shape of the last hours under a KPI. */
export function Sparkline({
  values,
  color,
  height = 36,
  className,
  label = 'Tendance',
}: {
  values: number[];
  color?: string;
  height?: number;
  className?: string;
  label?: string;
}) {
  const canvas = useChart<'line'>(
    (t) => {
      const c = color ?? t.series[0] ?? '#0b90a4';
      return {
        type: 'line',
        data: {
          labels: values.map((_, i) => String(i)),
          datasets: [
            {
              data: values,
              borderColor: c,
              borderWidth: 2,
              tension: 0.4,
              pointRadius: 0,
              fill: 'origin',
              backgroundColor: (ctx: { chart: Chart }) => {
                const area = ctx.chart.chartArea;
                if (!area) return 'transparent';
                const g = ctx.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
                g.addColorStop(0, `${c}33`);
                g.addColorStop(1, `${c}00`);
                return g;
              },
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 600 },
          events: [],
          layout: { padding: { top: 2, bottom: 1 } },
          scales: { x: { display: false }, y: { display: false, beginAtZero: true } },
          plugins: { legend: { display: false }, tooltip: { enabled: false } },
        },
      };
    },
    [JSON.stringify(values), color],
  );
  return (
    <Frame height={height} className={className} label={label}>
      <canvas ref={canvas} />
    </Frame>
  );
}
