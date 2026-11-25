/**
 * An account's page: everything the back-office knows, in plain panels. Its card (plan, ARR,
 * seats, AM, salesperson, renewal, billing), its health and why, its contacts, its usage by
 * feature over 30 days, its current settings and their history, its logs, its CRM notes (one can
 * be added) and its projects.
 */
import { Badge, Button, NotFound, PlanBadge, ShellLink, toast } from '@popilot/ui';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiSend, useApi } from '../lib/api.ts';
import { day, eur, FEATURE, HEALTH, int, LOG_LEVEL, stamp } from '../lib/format.ts';
import { linkProps } from '../lib/router.ts';
import type { AccountDetail, Employee } from '../lib/types.ts';
import { Grid, Loading, Panel } from './parts.tsx';

const SETTING_LABELS: Record<string, string> = {
  security: 'Sécurité',
  ai: 'IA',
  gantt: 'Gantt',
  guests: 'Invités',
  notifications: 'Notifications',
  integrations: 'Intégrations',
  api: 'API',
};

function show(v: unknown): string {
  if (v === true) return 'oui';
  if (v === false) return 'non';
  if (v === 'not_available') return 'non disponible';
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

export function NoteForm({
  accountId,
  prospectId,
  onAdded,
}: {
  accountId?: string;
  prospectId?: string;
  onAdded: () => void;
}) {
  const { data: staff } = useApi<{ staff: Employee[] }>('staff');
  const authors =
    staff?.staff.filter((s) => s.team === 'ventes' || s.team === 'customer_success') ?? [];
  const [author, setAuthor] = useState('EMP-03');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  async function add() {
    setBusy(true);
    try {
      const { note } = await apiSend<{ note: { id: string } }>('POST', 'notes', {
        authorId: author,
        accountId: accountId ?? null,
        prospectId: prospectId ?? null,
        text,
      });
      toast.success('Note ajoutée', { description: note.id });
      setText('');
      onAdded();
    } catch (e) {
      toast.error('Note refusée', { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex items-start gap-2 border-t border-border p-3">
      <select
        aria-label="Auteur"
        value={author}
        onChange={(e) => setAuthor(e.target.value)}
        className="h-8 rounded border border-border bg-card px-1.5 text-[12.5px]"
      >
        {authors.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      <textarea
        aria-label="Texte de la note"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        placeholder="Nouvelle note CRM…"
        className="min-w-0 flex-1 rounded border border-border px-2 py-1 text-[12.5px]"
      />
      <Button
        size="sm"
        variant="ink"
        disabled={text.trim().length === 0}
        loading={busy}
        onClick={() => void add()}
      >
        Ajouter
      </Button>
    </div>
  );
}

export function AccountPage({
  id,
  go,
  liveSeq,
}: {
  id: string;
  go: (p: string) => void;
  liveSeq: number;
}) {
  const { data, error, reload } = useApi<AccountDetail>(`accounts/${id}`);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a note arrived live: read the account again.
  useEffect(() => {
    if (liveSeq > 0) reload();
  }, [liveSeq]);
  if (error)
    return (
      <NotFound
        title={`Compte ${id} introuvable`}
        description={error}
        homeLabel="Revenir aux comptes"
        onHome={() => go('/comptes')}
      />
    );
  if (!data) return <Loading />;
  const a = data.account;
  const health = HEALTH[a.health.label];
  return (
    <div className="space-y-3 p-5" data-testid="account">
      <a
        {...linkProps(go, '/comptes')}
        className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> Comptes
      </a>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[19px] font-semibold">{a.name}</h1>
        <PlanBadge plan={a.plan} size="md" />
        <Badge tone={a.status === 'active' ? 'success' : 'neutral'} size="sm">
          {a.status === 'active' ? 'actif' : `supprimé le ${day(a.deletedAt ?? '')}`}
        </Badge>
        <span className="font-mono text-[12px] text-muted-foreground">
          {a.id} · {a.domain} · {a.jalonOrganizationId}
        </span>
      </div>
      <div className="grid grid-cols-12 gap-3">
        <Panel title="Compte" className="col-span-12 lg:col-span-4">
          <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 p-3">
            <dt className="text-muted-foreground">ARR</dt>
            <dd className="font-semibold tabular-nums">{eur(a.arrEUR)}</dd>
            <dt className="text-muted-foreground">Sièges</dt>
            <dd className="tabular-nums">
              {int(a.seats)} · {int(a.activeUsers30d)} actifs sur 30 j
            </dd>
            <dt className="text-muted-foreground">Secteur</dt>
            <dd>
              {a.industry} · {a.city}
            </dd>
            <dt className="text-muted-foreground">Client depuis</dt>
            <dd>{day(a.customerSince)}</dd>
            <dt className="text-muted-foreground">Renouvellement</dt>
            <dd>
              {day(a.renewalDate)}{' '}
              <span className="text-muted-foreground">(dans {a.renewalInDays} j)</span>
            </dd>
            <dt className="text-muted-foreground">Suivi</dt>
            <dd>
              {a.followUp === 'am' ? (
                <>
                  AM : <b>{a.accountManager?.name}</b>
                </>
              ) : (
                'self-serve (pas d’AM)'
              )}
            </dd>
            <dt className="text-muted-foreground">Commercial</dt>
            <dd>{a.salesOwner?.name ?? '—'}</dd>
            <dt className="text-muted-foreground">Facturation</dt>
            <dd>
              {a.billing.paymentSchedule === 'annual_upfront'
                ? 'annuelle d’avance'
                : a.billing.paymentSchedule === 'monthly'
                  ? 'mensuelle'
                  : 'aucune'}{' '}
              · {a.billing.method} · remise {a.billing.discountPct} %
              {a.billing.chorusPro ? ' · Chorus Pro' : ''}
            </dd>
          </dl>
        </Panel>
        <Panel
          title={`Santé : ${a.health.score}/100 · ${health?.label ?? ''}`}
          className="col-span-12 lg:col-span-4"
        >
          <ul className="list-disc space-y-1 py-3 pr-3 pl-7">
            {a.health.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          {a.csmNote ? (
            <p className="border-t border-border p-3 text-[12px] text-secondary-foreground">
              Note du customer success : {a.csmNote}
            </p>
          ) : null}
          {a.tags.length ? (
            <p className="border-t border-border px-3 py-2 text-[11.5px] text-muted-foreground">
              Étiquettes : {a.tags.join(', ')}
            </p>
          ) : null}
        </Panel>
        <Panel
          title="Usage sur 30 jours (part des utilisateurs actifs)"
          className="col-span-12 lg:col-span-4"
        >
          <div className="space-y-1 p-3">
            {Object.entries(data.usage).map(([k, v]) => (
              <div key={k} className="grid grid-cols-[70px_1fr_36px] items-center gap-2">
                <span className="text-muted-foreground">{FEATURE[k] ?? k}</span>
                <span className="h-2.5 rounded-sm bg-ink-100">
                  <span
                    className="block h-full rounded-sm bg-pilot-500"
                    style={{ width: `${v}%` }}
                  />
                </span>
                <span className="text-right tabular-nums">{v} %</span>
              </div>
            ))}
          </div>
          <div className="border-t border-border px-3 py-2">
            <ShellLink url={`analytics.app/jalon/comptes/${a.id}`} showTool className="text-[12px]">
              Usage détaillé dans Analytics
            </ShellLink>
          </div>
        </Panel>
      </div>
      <Panel title={`Contacts (${a.contacts.length})`}>
        <Grid head={['Nom', 'E-mail', 'Rôle', 'Rôles dans le compte']}>
          {a.contacts.map((c) => (
            <tr key={c.email}>
              <td className="font-medium">{c.name}</td>
              <td className="font-mono text-[12px]">{c.email}</td>
              <td>{c.role}</td>
              <td className="text-muted-foreground">{c.flags.join(', ') || '—'}</td>
            </tr>
          ))}
        </Grid>
      </Panel>
      <div className="grid grid-cols-12 gap-3">
        <Panel title="Réglages actuels" className="col-span-12">
          {data.settings ? (
            <dl className="grid grid-cols-[150px_1fr] gap-x-3 lg:grid-cols-[170px_1fr_170px_1fr_170px_1fr] gap-y-1 p-3 text-[12px]">
              {Object.entries(data.settings)
                .filter(([k]) => k !== 'accountId')
                .flatMap(([group, value]) =>
                  typeof value === 'object' && value !== null && !Array.isArray(value)
                    ? Object.entries(value).map(([k, v]) => (
                        <div key={`${group}.${k}`} className="contents">
                          <dt className="text-muted-foreground">
                            {SETTING_LABELS[group] ?? group} · {k}
                          </dt>
                          <dd className={v === 'not_available' ? 'text-muted-foreground' : ''}>
                            {show(v)}
                          </dd>
                        </div>
                      ))
                    : [
                        <div key={group} className="contents">
                          <dt className="text-muted-foreground">{group}</dt>
                          <dd>{show(value)}</dd>
                        </div>,
                      ],
                )}
            </dl>
          ) : (
            <p className="p-3 text-muted-foreground">Aucun réglage (compte supprimé).</p>
          )}
        </Panel>
        <Panel
          title={`Historique des réglages (${data.settingsHistory.length})`}
          className="col-span-12"
        >
          <Grid head={['Date', 'Réglage', 'Avant → après', 'Par', 'Pourquoi']}>
            {data.settingsHistory.map((c) => (
              <tr key={c.id}>
                <td className="whitespace-nowrap tabular-nums">{stamp(c.at)}</td>
                <td className="font-mono text-[11.5px]">
                  {c.key}
                  {c.accountId === null ? (
                    <span className="ml-1 font-sans text-[11px] text-muted-foreground">(tous)</span>
                  ) : null}
                </td>
                <td>
                  <span className="text-muted-foreground line-through">{c.before}</span> →{' '}
                  <b>{c.after}</b>
                </td>
                <td className="text-[12px]">{c.changedBy}</td>
                <td className="text-[12px] text-secondary-foreground">
                  {c.reason}
                  {c.related ? (
                    <span className="ml-1 font-mono text-muted-foreground">[{c.related}]</span>
                  ) : null}
                </td>
              </tr>
            ))}
          </Grid>
        </Panel>
      </div>
      <Panel title={`Journaux (${data.logs.length})`}>
        {data.logs.length === 0 ? (
          <p className="p-3 text-muted-foreground">Rien dans les journaux récents.</p>
        ) : (
          <Grid head={['Date', 'Catégorie', 'Niveau', 'Message', 'Lié à']}>
            {data.logs.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap tabular-nums">{stamp(l.at)}</td>
                <td>{l.category}</td>
                <td>
                  <Badge tone={LOG_LEVEL[l.level] ?? 'neutral'} size="sm">
                    {l.level}
                  </Badge>
                </td>
                <td>
                  {l.message}
                  {l.count ? (
                    <>
                      {' '}
                      <span className="ml-1 inline-block whitespace-nowrap rounded-sm bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">
                        {l.count}&nbsp;fois
                      </span>
                    </>
                  ) : null}
                </td>
                <td className="font-mono text-[11.5px] text-muted-foreground">
                  {l.related ?? '—'}
                </td>
              </tr>
            ))}
          </Grid>
        )}
      </Panel>
      <div className="grid grid-cols-12 gap-3">
        <Panel title={`Notes CRM (${data.notes.length})`} className="col-span-12 lg:col-span-7">
          <ul className="divide-y divide-border" data-testid="account-notes">
            {data.notes.map((n) => (
              <li key={n.id} className="p-3">
                <p className="text-[11.5px] text-muted-foreground">
                  {stamp(n.at)} · {n.authorName} ({n.authorRole === 'sales' ? 'commercial' : 'AM'})
                  · <span className="font-mono">{n.id}</span>
                </p>
                <p className="mt-0.5 leading-relaxed">{n.text}</p>
              </li>
            ))}
            {data.notes.length === 0 ? (
              <li className="p-3 text-muted-foreground">Aucune note sur ce compte.</li>
            ) : null}
          </ul>
          <NoteForm accountId={a.id} onAdded={reload} />
        </Panel>
        <Panel
          title={`Projets suivis (${data.projects.length})`}
          className="col-span-12 lg:col-span-5"
        >
          <Grid head={['Projet', 'Tâches', 'Vues']}>
            {data.projects.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.name}{' '}
                  <span className="font-mono text-[11px] text-muted-foreground">
                    /projets/{p.id}
                  </span>
                </td>
                <td className="text-right tabular-nums">{int(p.taskCount)}</td>
                <td className="text-muted-foreground">{p.mainViews.join(', ')}</td>
              </tr>
            ))}
          </Grid>
        </Panel>
      </div>
    </div>
  );
}
