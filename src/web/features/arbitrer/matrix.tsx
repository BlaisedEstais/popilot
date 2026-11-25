/**
 * Impact / effort matrix (in Thiga's toolkit): the RICE numerator (reach × impact × confidence,
 * the « impact total ») against the effort in points, on log scales; the quadrants are split at
 * the medians of the list, so they say « more or less than the others », said on screen.
 */

import { dec1, MOSCOW_LABEL, plural, pluralDec1 } from '@popilot/core/scoring/format.ts';
import { riceValue } from '@popilot/core/scoring/rice.ts';
import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { MOSCOW_COLOR } from './labels.ts';
import type { Board } from './use-board.ts';

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  if (s.length === 0) return 0;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Places the labels of the points without overlaps: to the right of the point, else to its left,
 * else a little above or below; a label that finds no room is left out (the point keeps its
 * tooltip and its name on hover).
 */
export function placeLabels(
  points: Array<{ id: string; cx: number; cy: number; text: string }>,
  reserved: Box[],
  width: number,
): Map<string, { x: number; y: number; anchor: 'start' | 'end' } | null> {
  const placed: Box[] = [...reserved];
  const out = new Map<string, { x: number; y: number; anchor: 'start' | 'end' } | null>();
  const sorted = [...points].sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  for (const p of sorted) {
    const w = p.text.length * 6.1 + 4;
    const candidates: Array<{ x: number; y: number; anchor: 'start' | 'end' }> = [];
    for (const dy of [0, -13, 13, -26, 26]) {
      candidates.push({ x: p.cx + 11, y: p.cy + 4 + dy, anchor: 'start' });
      candidates.push({ x: p.cx - 11, y: p.cy + 4 + dy, anchor: 'end' });
    }
    const fit = candidates.find((c) => {
      const box: Box = { x: c.anchor === 'start' ? c.x : c.x - w, y: c.y - 10, w, h: 13 };
      return box.x >= 0 && box.x + box.w <= width && !placed.some((b) => overlaps(b, box));
    });
    if (fit) {
      placed.push({ x: fit.anchor === 'start' ? fit.x : fit.x - w, y: fit.y - 10, w, h: 13 });
      out.set(p.id, fit);
    } else out.set(p.id, null);
  }
  return out;
}

export function MatrixView({ board, onOpen }: { board: Board; onOpen: (id: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const placed = board.view.items.flatMap((item) => {
    const value = riceValue(item.row);
    return value !== null && item.row.effortPoints !== null
      ? [{ item, value, effort: item.row.effortPoints }]
      : [];
  });
  const missing = board.view.items.filter((i) => !placed.some((p) => p.item.id === i.id));
  const W = 900;
  const H = 520;
  const pad = { l: 56, r: 24, t: 24, b: 48 };
  const maxEffort = Math.max(40, ...placed.map((p) => p.effort));
  const maxValue = Math.max(1, ...placed.map((p) => p.value));
  const x = (e: number) => pad.l + (Math.log(e) / Math.log(maxEffort)) * (W - pad.l - pad.r);
  // A square-root scale keeps the small items readable without flattening the big ones.
  const y = (v: number) => H - pad.b - (Math.sqrt(v) / Math.sqrt(maxValue)) * (H - pad.t - pad.b);
  const mEffort = median(placed.map((p) => p.effort));
  const mValue = median(placed.map((p) => p.value));
  const quadrants = [
    {
      label: 'Quick wins',
      sub: 'fort impact, peu d’effort',
      x: pad.l + 8,
      y: pad.t + 16,
      anchor: 'start' as const,
    },
    {
      label: 'Gros chantiers',
      sub: 'fort impact, effort élevé',
      x: W - pad.r - 8,
      y: pad.t + 16,
      anchor: 'end' as const,
    },
    {
      label: 'Petits plus',
      sub: 'peu d’impact, peu d’effort',
      x: pad.l + 8,
      y: H - pad.b - 22,
      anchor: 'start' as const,
    },
    {
      label: 'À différer',
      sub: 'peu d’impact, effort élevé',
      x: W - pad.r - 8,
      y: H - pad.b - 22,
      anchor: 'end' as const,
    },
  ];
  const ticks = [1, 2, 3, 5, 8, 13, 20, 40].filter((t) => t <= maxEffort);
  const shown = hover ? placed.find((p) => p.item.id === hover) : undefined;
  const label = (title: string) => (title.length > 34 ? `${title.slice(0, 33)}…` : title);
  const reservedBoxes: Box[] = quadrants.flatMap((q) => {
    const w = Math.max(q.label.length * 7.5, q.sub.length * 6) + 4;
    return [{ x: q.anchor === 'start' ? q.x : q.x - w, y: q.y - 13, w, h: 32 }];
  });
  // Points that fall on the same spot are nudged apart, so that none hides another.
  const positions = new Map<string, { cx: number; cy: number }>();
  for (const p of [...placed].sort((a, b) => a.effort - b.effort || b.value - a.value)) {
    let cx = x(p.effort);
    const cy = y(p.value);
    while (
      [...positions.values()].some((q) => Math.abs(q.cx - cx) < 14 && Math.abs(q.cy - cy) < 14)
    )
      cx += 14;
    positions.set(p.item.id, { cx, cy });
  }
  const pos = (id: string) => positions.get(id) ?? { cx: 0, cy: 0 };
  // Each point reserves its own disc, and the axis numbers their place, so no label covers them.
  const discs: Box[] = placed.map((p) => ({
    x: pos(p.item.id).cx - 8,
    y: pos(p.item.id).cy - 8,
    w: 16,
    h: 16,
  }));
  const tickBoxes: Box[] = ticks.map((t) => ({ x: x(t) - 10, y: H - pad.b + 4, w: 20, h: 16 }));
  const labels = placeLabels(
    placed.map((p) => ({
      id: p.item.id,
      ...pos(p.item.id),
      text: label(p.item.title),
    })),
    [...reservedBoxes, ...discs, ...tickBoxes],
    W,
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Matrice impact / effort</CardTitle>
        <CardDescription>
          Impact total = portée × impact × confiance (le numérateur de RICE), effort en points ;
          échelles logarithmique (effort) et racine carrée (impact). Les quadrants se coupent aux
          médianes de la liste ({dec1(mValue)} d’impact total, {pluralDec1(mEffort, 'point')}) : ils
          disent « plus ou moins que les autres items ». Couleur : catégorie MoSCoW.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full"
          role="img"
          aria-label="Matrice impact effort des items"
        >
          <rect
            x={pad.l}
            y={pad.t}
            width={x(mEffort) - pad.l}
            height={y(mValue) - pad.t}
            className="fill-emerald-500/5"
          />
          <line
            x1={x(mEffort)}
            x2={x(mEffort)}
            y1={pad.t}
            y2={H - pad.b}
            className="stroke-border"
            strokeDasharray="4 4"
          />
          <line
            x1={pad.l}
            x2={W - pad.r}
            y1={y(mValue)}
            y2={y(mValue)}
            className="stroke-border"
            strokeDasharray="4 4"
          />
          <line
            x1={pad.l}
            x2={W - pad.r}
            y1={H - pad.b}
            y2={H - pad.b}
            className="stroke-foreground/30"
          />
          <line x1={pad.l} x2={pad.l} y1={pad.t} y2={H - pad.b} className="stroke-foreground/30" />
          {ticks.map((t) => (
            <text
              key={t}
              x={x(t)}
              y={H - pad.b + 16}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              {t}
            </text>
          ))}
          <text
            x={(W + pad.l) / 2}
            y={H - 8}
            textAnchor="middle"
            className="fill-muted-foreground text-[12px]"
          >
            Effort (points)
          </text>
          <text
            x={14}
            y={(H - pad.b + pad.t) / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${(H - pad.b + pad.t) / 2})`}
            className="fill-muted-foreground text-[12px]"
          >
            Impact total (portée × impact × confiance)
          </text>
          {quadrants.map((q) => (
            <g key={q.label}>
              <text
                x={q.x}
                y={q.y}
                textAnchor={q.anchor}
                className="fill-foreground/60 text-[13px] font-semibold"
              >
                {q.label}
              </text>
              <text
                x={q.x}
                y={q.y + 14}
                textAnchor={q.anchor}
                className="fill-muted-foreground text-[11px]"
              >
                {q.sub}
              </text>
            </g>
          ))}
          {placed.map(({ item, value, effort }) => {
            const active = hover === item.id;
            return (
              // biome-ignore lint/a11y/useSemanticElements: an SVG group cannot be a <button>; it has a role, a name and the keyboard.
              <g
                key={item.id}
                role="button"
                tabIndex={0}
                aria-label={`${item.title} : impact total ${dec1(value)}, ${plural(effort, 'point')}`}
                onMouseEnter={() => setHover(item.id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(item.id)}
                onBlur={() => setHover(null)}
                onClick={() => onOpen(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onOpen(item.id);
                }}
                className="cursor-pointer outline-none"
              >
                <circle
                  cx={pos(item.id).cx}
                  cy={pos(item.id).cy}
                  r={active ? 9 : 7}
                  fill={MOSCOW_COLOR[item.row.moscow ?? 'none']}
                  stroke="white"
                  strokeWidth={2}
                />
                {labels.get(item.id) || active ? (
                  <text
                    x={labels.get(item.id)?.x ?? pos(item.id).cx + 11}
                    y={labels.get(item.id)?.y ?? pos(item.id).cy + 4}
                    textAnchor={labels.get(item.id)?.anchor ?? 'start'}
                    className={`fill-foreground text-[11px] ${active ? 'font-semibold' : ''}`}
                  >
                    {label(item.title)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        <p className="min-h-5 text-sm text-muted-foreground" aria-live="polite">
          {shown
            ? `${shown.item.title} : impact total ${dec1(shown.value)} (${plural(shown.item.row.reach, 'compte')} × ${String(shown.item.row.impact).replace('.', ',')} × ${Math.round(shown.item.row.confidence * 100)} %), ${plural(shown.effort, 'point')}${shown.item.row.moscow ? `, ${MOSCOW_LABEL[shown.item.row.moscow]}` : ''}.`
            : 'Survolez un point pour lire ses chiffres ; cliquez pour ouvrir le détail.'}
        </p>
        {missing.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            Non placés (impact ou effort encore inconnu) : {missing.map((i) => i.title).join(', ')}.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
