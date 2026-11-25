/**
 * Comparison of the frameworks: a slope chart of the ranks (RICE → weighted score → MoSCoW), the
 * divergences explained by rules, and the rank of every item under each preset (robustness).
 */

import { cutAtWord } from '@popilot/core/brief/format.ts';
import { MOSCOW_LABEL, ordinal, plural } from '@popilot/core/scoring/format.ts';
import { divergenceThreshold, presetRanks } from '@popilot/core/scoring/ranking.ts';
import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { MoscowBadge } from './bits.tsx';
import { MOSCOW_COLOR } from './labels.ts';
import type { Board } from './use-board.ts';

const ROW = 24;
const TOP = 36;

/** A title cut after its last whole word (never in the middle of one). */
function short(text: string, max = 30): string {
  return cutAtWord(text, max);
}

/** Three columns of ranks joined by lines: the eye sees at once what the frameworks disagree on. */
function SlopeChart({ board, onOpen }: { board: Board; onOpen: (id: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const n = board.view.items.length;
  const divergent = new Set(board.divergences.map((d) => d.itemId));
  const width = 900;
  const height = TOP + n * ROW + 8;
  const xs = [250, 450, 650] as const;
  const y = (rank: number) => TOP + (rank - 0.5) * ROW;
  const columns: Array<[string, typeof board.rankings.rice]> = [
    ['RICE', board.rankings.rice],
    ['Score pondéré', board.rankings.weighted],
    ['MoSCoW', board.rankings.moscow],
  ];
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      role="img"
      aria-label="Rang de chaque item selon RICE, le score pondéré et MoSCoW"
    >
      {columns.map(([label], k) => (
        <text
          key={label}
          x={xs[k]}
          y={18}
          textAnchor="middle"
          className="fill-muted-foreground text-[12px] font-medium"
        >
          {label}
        </text>
      ))}
      {board.view.items.map((item) => {
        const ranks = columns.map(([, r]) => r.rank.get(item.id) ?? n);
        const color = MOSCOW_COLOR[item.row.moscow ?? 'none'];
        const active = hover === item.id;
        const faded = hover !== null && !active;
        const strong = divergent.has(item.id);
        const points = ranks.map((r, k) => `${xs[k as 0 | 1 | 2]},${y(r)}`).join(' ');
        return (
          // biome-ignore lint/a11y/useSemanticElements: an SVG group cannot be a <button>; it has a role, a name and the keyboard.
          <g
            key={item.id}
            role="button"
            tabIndex={0}
            aria-label={`${item.title} : ${ordinal(ranks[0] ?? n)} en RICE, ${ordinal(ranks[1] ?? n)} au score pondéré, ${ordinal(ranks[2] ?? n)} en MoSCoW`}
            onMouseEnter={() => setHover(item.id)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(item.id)}
            onBlur={() => setHover(null)}
            onClick={() => onOpen(item.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onOpen(item.id);
            }}
            className="cursor-pointer outline-none"
            opacity={faded ? 0.15 : 1}
          >
            <polyline
              points={points}
              fill="none"
              stroke={color}
              strokeWidth={active ? 3.5 : strong ? 2.5 : 1.25}
              strokeOpacity={strong || active ? 1 : 0.55}
            />
            {ranks.map((r, k) => (
              <circle
                key={xs[k as 0 | 1 | 2]}
                cx={xs[k as 0 | 1 | 2]}
                cy={y(r)}
                r={active ? 5 : 3.5}
                fill={color}
              />
            ))}
            <text
              x={xs[0] - 12}
              y={y(ranks[0] ?? n) + 4}
              textAnchor="end"
              className={cn('fill-foreground text-[11px]', active && 'font-semibold')}
            >
              {ranks[0]}. {short(item.title)}
            </text>
            <text
              x={xs[2] + 12}
              y={y(ranks[2] ?? n) + 4}
              className={cn('fill-foreground text-[11px]', active && 'font-semibold')}
            >
              {ranks[2]}. {item.row.moscow ? MOSCOW_LABEL[item.row.moscow] : 'à classer'} ·{' '}
              {short(item.title, 24)}
            </text>
            <rect
              x={0}
              y={y(ranks[0] ?? n) - ROW / 2}
              width={xs[0] - 6}
              height={ROW}
              fill="transparent"
            />
          </g>
        );
      })}
    </svg>
  );
}

/** The comparison tab. */
export function ComparisonView({ board, onOpen }: { board: Board; onOpen: (id: string) => void }) {
  const ranks = useMemo(
    () =>
      presetRanks(
        board.rows,
        board.team,
        board.view.objectives.map((o) => o.id),
      ),
    [board.rows, board.team, board.view.objectives],
  );
  const threshold = divergenceThreshold(board.view.items.length);
  // One card per item, with each pair of frameworks that disagree on it.
  const groups = useMemo(() => {
    const byItem = new Map<string, { itemId: string; gap: number; texts: string[] }>();
    for (const d of board.divergences) {
      const g = byItem.get(d.itemId) ?? { itemId: d.itemId, gap: 0, texts: [] };
      g.gap = Math.max(g.gap, d.gap);
      g.texts.push(d.text);
      byItem.set(d.itemId, g);
    }
    return [...byItem.values()];
  }, [board.divergences]);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Trois lectures du même backlog</CardTitle>
          <CardDescription>
            <span className="font-medium text-foreground">Comment le lire :</span> une ligne à plat,
            les trois cadres classent l’item au même endroit ; une ligne qui plonge ou remonte, ils
            divergent, et c’est là qu’il faut trancher (en épais : {threshold} rangs d’écart ou
            plus, ou un Must mal classé ailleurs). Survolez une ligne pour la suivre, cliquez pour
            ouvrir l’item.
          </CardDescription>
          <p className="text-xs text-muted-foreground">
            Colonnes : RICE, score pondéré (poids actuels), ordre MoSCoW (catégorie, puis score
            pondéré). Couleur : catégorie MoSCoW.
          </p>
        </CardHeader>
        <CardContent>
          <SlopeChart board={board} onOpen={onOpen} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Pourquoi les cadres divergent</CardTitle>
          <CardDescription>
            Écrit par des règles à partir des chiffres, pas par l’IA : ce que chaque cadre mesure,
            et ce qu’il ignore (RICE ne voit ni l’ARR, ni l’urgence, ni les objectifs ; MoSCoW juge
            ce qui arrive si on ne le fait pas).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Les trois cadres s’accordent à quelques rangs près.
            </p>
          ) : (
            groups.map(({ itemId, gap, texts }) => {
              const item = board.item(itemId);
              return (
                <button
                  type="button"
                  key={itemId}
                  onClick={() => onOpen(itemId)}
                  className="block w-full space-y-1 rounded-lg border p-3 text-left text-sm hover:bg-muted/40"
                >
                  <div className="flex flex-wrap items-center gap-2 font-medium">
                    {item?.title}
                    {item ? (
                      <MoscowBadge category={item.moscow.category} origin={item.moscow.origin} />
                    ) : null}
                    {gap > 0 ? (
                      <span className="text-xs font-normal text-muted-foreground">
                        jusqu’à {plural(gap, 'rang')} d’écart
                      </span>
                    ) : null}
                  </div>
                  {texts.map((t) => (
                    <p key={t} className="text-muted-foreground">
                      {t}
                    </p>
                  ))}
                </button>
              );
            })
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Robustesse : le rang selon chaque preset</CardTitle>
          <CardDescription>
            Un item bien classé partout est un choix solide ; un item qui saute d’un preset à
            l’autre dépend du parti pris : c’est là qu’il faut trancher.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="py-2 text-left font-medium">Item</th>
                <th className="px-2 text-right font-medium">RICE</th>
                {board.view.presets.map((p) => (
                  <th key={p.id} className="px-2 text-right font-medium">
                    {p.label}
                  </th>
                ))}
                <th className="px-2 text-right font-medium">Écart</th>
              </tr>
            </thead>
            <tbody>
              {board.rankings.weighted.order.map((id) => {
                const item = board.item(id);
                if (!item) return null;
                const values = board.view.presets.map((p) => ranks.get(p.id)?.get(id) ?? 0);
                const spread = Math.max(...values) - Math.min(...values);
                return (
                  <tr
                    key={id}
                    className="cursor-pointer border-b last:border-0 hover:bg-muted/40"
                    onClick={() => onOpen(id)}
                  >
                    <td className="max-w-72 truncate py-1.5 pr-2">{item.title}</td>
                    <td className="px-2 text-right tabular-nums text-muted-foreground">
                      {board.rankings.rice.rank.get(id)}
                    </td>
                    {values.map((v, k) => (
                      <td key={board.view.presets[k]?.id} className="px-2 text-right tabular-nums">
                        <span
                          className={cn(
                            'inline-block min-w-7 rounded px-1',
                            v <= 3 && 'bg-primary/15 font-semibold text-primary',
                          )}
                        >
                          {v}
                        </span>
                      </td>
                    ))}
                    <td
                      className={cn(
                        'px-2 text-right tabular-nums',
                        spread >= threshold && 'font-semibold text-amber-700',
                      )}
                    >
                      {spread}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
