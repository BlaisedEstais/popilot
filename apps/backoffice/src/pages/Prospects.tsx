/** The sales pipeline: prospects, their stage, potential ARR, blockers and next step. */
import { cn, NotFound, PlanBadge } from '@popilot/ui';
import { useEffect } from 'react';
import { useApi } from '../lib/api.ts';
import { day, eur, int, stamp } from '../lib/format.ts';
import type { NoteRow, Prospect } from '../lib/types.ts';
import { NoteForm } from './Account.tsx';
import { Grid, Loading, PageTitle, Panel } from './parts.tsx';

function ProspectNotes({ id, liveSeq }: { id: string; liveSeq: number }) {
  const { data, reload } = useApi<{ prospect: Prospect; notes: NoteRow[] }>(`prospects/${id}`);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a note arrived live.
  useEffect(() => {
    if (liveSeq > 0) reload();
  }, [liveSeq]);
  if (!data) return <Loading />;
  const p = data.prospect;
  return (
    <Panel title={`${p.name} : contacts et notes`}>
      <div className="grid grid-cols-12 gap-3 p-3">
        <div className="col-span-5 space-y-1">
          {p.contacts.map((c) => (
            <p key={c.email}>
              <b>{c.name}</b> · {c.role} ·{' '}
              <span className="font-mono text-[11.5px]">{c.email}</span>
            </p>
          ))}
          <p className="pt-2 text-muted-foreground">
            Points bloquants : {p.blockers.join(' ; ') || 'aucun'}
          </p>
        </div>
        <ul className="col-span-7 divide-y divide-border rounded border border-border">
          {data.notes.map((n) => (
            <li key={n.id} className="p-2.5">
              <p className="text-[11.5px] text-muted-foreground">
                {stamp(n.at)} · {n.authorName} · <span className="font-mono">{n.id}</span>
              </p>
              <p className="mt-0.5">{n.text}</p>
            </li>
          ))}
          {data.notes.length === 0 ? (
            <li className="p-2.5 text-muted-foreground">Aucune note.</li>
          ) : null}
        </ul>
      </div>
      <NoteForm prospectId={p.id} onAdded={reload} />
    </Panel>
  );
}

export function ProspectsPage({
  go,
  focus,
  liveSeq,
}: {
  go: (p: string) => void;
  focus: string | null;
  liveSeq: number;
}) {
  const { data } = useApi<{ prospects: Prospect[] }>('prospects');
  return (
    <div>
      <PageTitle
        title="Prospects"
        sub={
          data
            ? `${data.prospects.length} affaires en cours · ${eur(data.prospects.reduce((s, p) => s + p.potentialArrEUR, 0))} d’ARR potentiel`
            : undefined
        }
      />
      <div className="space-y-3 px-5 pb-5">
        <Panel title="Pipeline">
          {!data ? (
            <Loading />
          ) : (
            <Grid
              head={[
                'Prospect',
                'Plan',
                'Sièges',
                'ARR potentiel',
                'Étape',
                'Concurrent',
                'Décision',
                'Commercial',
                'Prochaine étape',
              ]}
            >
              {data.prospects.map((p) => (
                <tr key={p.id} className={cn(focus === p.id && 'bg-amber-50')}>
                  <td>
                    <button
                      type="button"
                      className="font-semibold hover:underline"
                      onClick={() => go(`/prospects/${p.id}`)}
                    >
                      {p.name}
                    </button>
                    <div className="text-[11.5px] text-muted-foreground">
                      {p.id} · {p.domain} · {p.city}
                    </div>
                  </td>
                  <td>
                    <PlanBadge plan={p.plan} />
                  </td>
                  <td className="text-right tabular-nums">{int(p.seats)}</td>
                  <td className="text-right tabular-nums">{eur(p.potentialArrEUR)}</td>
                  <td className="max-w-[200px]">{p.stage}</td>
                  <td>{p.competitor ?? '—'}</td>
                  <td className="whitespace-nowrap tabular-nums">{day(p.decisionDate)}</td>
                  <td>{p.salesOwner?.name}</td>
                  <td className="max-w-[260px] text-[12px] text-secondary-foreground">
                    {p.nextStep}
                  </td>
                </tr>
              ))}
            </Grid>
          )}
        </Panel>
        {focus && data && !data.prospects.some((p) => p.id === focus) ? (
          <NotFound
            compact
            title={`Prospect ${focus} introuvable`}
            description="Aucune affaire de ce numéro dans le pipeline."
          />
        ) : focus ? (
          <ProspectNotes id={focus} liveSeq={liveSeq} />
        ) : null}
      </div>
    </div>
  );
}
