/**
 * The side peek, live in the style guide: the same three levels in a wide frame (1/3 then 1/5,
 * 2/5, 2/5), a medium one (the third level comes over) and a narrow one (« ← »). The frames are
 * plain boxes: the peek measures its own width, not the window's.
 */
import {
  Badge,
  cn,
  SegmentedProgress,
  SidePeek,
  SidePeekPane,
  SidePeekPanel,
  ValidateButton,
} from '@popilot/ui';
import { useState } from 'react';

const GROUPS = [
  {
    id: 'g1',
    title: 'Régression du Gantt v2',
    hue: 'before:bg-rose-500',
    items: ['Solvane Industries', 'BTP Mercier', 'Groupe Ardanel', 'JAL-160 mis à jour'],
  },
  {
    id: 'g2',
    title: 'SSO et journal d’audit',
    hue: 'before:bg-violet-500',
    items: ['Navéo Logistique', 'Keralis Assurances', 'JAL-134 mis à jour'],
  },
  {
    id: 'g3',
    title: 'Partager l’avancement',
    hue: 'before:bg-teal-500',
    items: ['Ingéplan', 'Fontanel Ingénierie', 'JAL-161 créé'],
  },
];

export function PeekDemo({
  width,
  height = 420,
  label,
  start = 2,
  scale = 1,
}: {
  width: number;
  height?: number;
  label: string;
  start?: 0 | 1 | 2;
  /**
   * Shown smaller than it is laid out: the peek measures its layout width (1160 px gives the three
   * columns) while the preview fits the page's column. A transform does not change that width.
   */
  scale?: number;
}) {
  const [group, setGroup] = useState<string | null>(start >= 1 ? 'g1' : null);
  const [item, setItem] = useState<string | null>(start === 2 ? 'JAL-160 mis à jour' : null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const g = GROUPS.find((x) => x.id === group);
  const depth: 0 | 1 | 2 = g ? (item ? 2 : 1) : 0;
  return (
    <figure className="space-y-2">
      <div style={{ width: width * scale, height: height * scale }}>
        <div
          className="origin-top-left overflow-hidden rounded-2xl border border-border bg-background shadow-card"
          style={{ width, height, transform: scale === 1 ? undefined : `scale(${scale})` }}
        >
          <SidePeek depth={depth}>
            <SidePeekPane className="p-3">
              <div className="mb-2 font-display text-[15px] font-semibold">À valider</div>
              <div className="space-y-2">
                {GROUPS.map((x) => (
                  <button
                    type="button"
                    key={x.id}
                    onClick={() => {
                      setGroup(x.id);
                      setItem(null);
                    }}
                    className={cn(
                      'relative w-full overflow-hidden rounded-xl border bg-card py-2.5 pr-2.5 pl-3.5 text-left before:absolute before:inset-y-0 before:left-0 before:w-[3px]',
                      x.hue,
                      group === x.id ? 'border-pilot-300 ring-1 ring-pilot-200' : 'border-border',
                    )}
                  >
                    <div className="text-[13px] font-semibold leading-snug">{x.title}</div>
                    <div
                      className="mt-0.5 text-[11.5px] text-muted-foreground"
                      data-peek-compact="hide"
                    >
                      {x.items.length} éléments
                    </div>
                    <SegmentedProgress
                      className="mt-2"
                      segments={[
                        {
                          value: x.items.filter((i) => done.has(i)).length,
                          tone: 'success',
                          label: 'validés',
                        },
                        {
                          value: x.items.filter((i) => !done.has(i)).length,
                          tone: 'warning',
                          label: 'à valider',
                        },
                      ]}
                    />
                  </button>
                ))}
              </div>
            </SidePeekPane>
            <SidePeekPanel
              level={1}
              open={Boolean(g)}
              eyebrow="Groupe"
              title={g?.title ?? ''}
              onClose={() => setGroup(null)}
              backLabel="Retour aux groupes"
            >
              <div className="space-y-2 p-3">
                {g?.items.map((i) => (
                  <div
                    key={i}
                    className={cn(
                      'relative flex items-center gap-2 rounded-xl border bg-card px-3 py-2',
                      item === i ? 'border-pilot-300 ring-1 ring-pilot-200' : 'border-border',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setItem(i)}
                      className="min-w-0 flex-1 truncate text-left text-[13px] font-medium after:absolute after:inset-0 after:content-['']"
                    >
                      {i}
                    </button>
                    <ValidateButton
                      className="relative z-[1]"
                      size="xs"
                      validated={done.has(i)}
                      onChange={(v) =>
                        setDone((s) => {
                          const n = new Set(s);
                          if (v) n.add(i);
                          else n.delete(i);
                          return n;
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            </SidePeekPanel>
            <SidePeekPanel
              level={2}
              open={Boolean(g && item)}
              eyebrow="Élément"
              title={item ?? ''}
              onClose={() => setItem(null)}
              backLabel="Retour au groupe"
            >
              <div className="space-y-2 p-4 text-[13px] text-secondary-foreground">
                <Badge tone="agent" size="sm">
                  Niveau 2
                </Badge>
                <p>
                  Le détail d’un élément : sa source mot pour mot, son contexte, son « avant / après
                  ».
                </p>
              </div>
            </SidePeekPanel>
          </SidePeek>
        </div>
      </div>
      <figcaption className="text-[12px] text-muted-foreground">{label}</figcaption>
    </figure>
  );
}
