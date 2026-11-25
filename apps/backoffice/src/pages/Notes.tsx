/** The CRM notes of salespeople and CSMs, newest first; a note that arrives shows at once. */
import { Badge, cn, NotFound } from '@popilot/ui';
import { useEffect, useRef, useState } from 'react';
import { useApi } from '../lib/api.ts';
import { stamp } from '../lib/format.ts';
import { linkProps } from '../lib/router.ts';
import type { NoteRow } from '../lib/types.ts';
import { Loading, PageTitle, Panel } from './parts.tsx';

export function NotesPage({
  go,
  liveSeq,
  focus = null,
}: {
  go: (p: string) => void;
  liveSeq: number;
  /** `/notes/note-03`: the note a link points at, highlighted and scrolled to. */
  focus?: string | null;
}) {
  const { data, reload } = useApi<{ notes: NoteRow[] }>('notes');
  const focused = useRef<HTMLLIElement | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once the notes are there, show the one asked.
  useEffect(() => {
    focused.current?.scrollIntoView({ block: 'center' });
  }, [focus, data !== null]);
  const missing = focus !== null && data !== null && !data.notes.some((n) => n.id === focus);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const known = useRef<Set<string> | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a note arrived live: read the notes again.
  useEffect(() => {
    if (liveSeq > 0) reload();
  }, [liveSeq]);
  // The notes that were not there at the previous reading are « nouvelles ».
  useEffect(() => {
    if (!data) return;
    const ids = new Set(data.notes.map((n) => n.id));
    const before = known.current;
    if (before) setFresh(new Set([...ids].filter((id) => !before.has(id))));
    known.current = ids;
  }, [data]);
  return (
    <div>
      <PageTitle
        title="Notes CRM"
        sub={data ? `${data.notes.length} notes des commerciaux et des AM` : undefined}
      />
      <div className="px-5 pb-5">
        {missing ? (
          <NotFound
            compact
            title={`Note ${focus} introuvable`}
            description="Aucune note CRM de ce numéro : voici toutes les notes."
          />
        ) : null}
        <Panel title="Toutes les notes">
          {!data ? (
            <Loading />
          ) : (
            <ul className="divide-y divide-border" data-testid="notes">
              {data.notes.map((n) => (
                <li
                  key={n.id}
                  data-note={n.id}
                  ref={n.id === focus ? focused : undefined}
                  aria-current={n.id === focus ? 'true' : undefined}
                  className={cn(
                    'p-3',
                    fresh.has(n.id) && 'bg-amber-50',
                    n.id === focus && 'bg-pilot-50 shadow-[inset_3px_0_0_var(--color-pilot-500)]',
                  )}
                >
                  <p className="flex flex-wrap items-center gap-x-2 text-[11.5px] text-muted-foreground">
                    <span className="tabular-nums">{stamp(n.at)}</span>
                    <span>·</span>
                    <span className="font-medium text-foreground">{n.authorName}</span>
                    <span>({n.authorRole === 'sales' ? 'commercial' : 'AM'})</span>
                    {n.accountId ? (
                      <a
                        {...linkProps(go, `/comptes/${n.accountId}`)}
                        className="text-pilot-700 underline"
                      >
                        {n.accountName}
                      </a>
                    ) : n.prospectId ? (
                      <a
                        {...linkProps(go, `/prospects/${n.prospectId}`)}
                        className="text-pilot-700 underline"
                      >
                        prospect {n.prospectName}
                      </a>
                    ) : (
                      <span>sans compte</span>
                    )}
                    <span className="font-mono">{n.id}</span>
                    {fresh.has(n.id) ? (
                      <Badge tone="warning" size="sm">
                        nouvelle
                      </Badge>
                    ) : null}
                  </p>
                  <p className="mt-1 max-w-4xl leading-relaxed">{n.text}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
