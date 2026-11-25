/**
 * Camille's mailbox (`mail.app` in the fake browser): folders, shared mailboxes and the forwards
 * label in the sidebar, the threads, a thread open beside them (a third, two thirds, the side
 * peek of `@popilot/ui`). Routes (in the hash, as the fake browser sets them):
 *
 *   /boite-de-reception             the inbox            /boite-de-reception/<thread>
 *   /suivis, /envoyes, /brouillons, /tous                 (same, with a thread)
 *   /libelle/<id>                   a label (transferts) /libelle/<id>/<thread>
 *   /liste/<address>                a shared mailbox     /liste/<address>/<thread>
 *   /messages/<mail>                one mail, the address POpilot cites (`sourceUrl`): its thread
 *                                   (a forward's, for an attached original) among all the mails,
 *                                   the mail itself highlighted
 *   anything else                   « Page introuvable » (never a blank page)
 *
 * Live: the mailbox's channel says each change; the list and the open thread reload, and a mail
 * that just arrived is marked « Nouveau » with a toast.
 */
import {
  type LiveEvent,
  segments,
  useHashPath,
  useLive,
  useResource,
} from '@popilot/tool-kit/client';
import { ToolBrand, useFresh, ViewerCard } from '@popilot/tool-kit/react';
import {
  AppShell,
  agentToast,
  Button,
  EmptyState,
  NotFound,
  Sidebar,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarNav,
  SidebarSection,
  SidePeek,
  SidePeekPane,
  SidePeekPanel,
  Tip,
  TipProvider,
  Toaster,
  toast,
  useBrowserBridge,
} from '@popilot/ui';
import {
  Archive,
  ArchiveRestore,
  AtSign,
  FilePen,
  Forward,
  Inbox,
  Lock,
  type LucideIcon,
  Mails,
  PenLine,
  Send,
  Star,
} from 'lucide-react';
import { type MouseEvent, useCallback, useEffect, useState } from 'react';
import {
  createDraft,
  type Draft,
  deleteDraft,
  type FolderId,
  getDrafts,
  getMailbox,
  getThread,
  getThreads,
  locateMessage,
  type Mailbox,
  patchThread,
  reply,
  type Source,
  sendDraft,
  type ThreadDetail,
  updateDraft,
} from './api.ts';
import { BLUE, ListChip, listShort, who } from './bits.tsx';
import { type Quick, ThreadList } from './ThreadList.tsx';
import { Composer, notify, ThreadBody } from './ThreadPanel.tsx';

const FOLDER_PATHS: Record<FolderId, string> = {
  inbox: 'boite-de-reception',
  starred: 'suivis',
  sent: 'envoyes',
  drafts: 'brouillons',
  all: 'tous',
};
const FOLDER_ICONS: Record<FolderId, LucideIcon> = {
  inbox: Inbox,
  starred: Star,
  sent: Send,
  drafts: FilePen,
  all: Mails,
};
const FOLDER_LABELS: Record<FolderId, string> = {
  inbox: 'Boîte de réception',
  starred: 'Suivis',
  sent: 'Envoyés',
  drafts: 'Brouillons',
  all: 'Tous les messages',
};

interface Place {
  source: Source;
  /** The path of the list, without a thread. */
  base: string;
  threadId: string | null;
  /** `/messages/<mail>`: the mail asked, whose thread opens. */
  mailId: string | null;
  /** False for an address the mailbox does not have. */
  known: boolean;
}

function parse(path: string): Place {
  const segs = segments(path);
  if (segs[0] === 'messages') {
    return {
      source: { kind: 'folder', folder: 'all' },
      base: '/tous',
      threadId: null,
      mailId: segs[1] ?? null,
      known: segs.length === 2,
    };
  }
  if ((segs[0] === 'libelle' || segs[0] === 'liste') && segs[1]) {
    const base = `/${segs[0]}/${segs[1]}`;
    const source: Source =
      segs[0] === 'libelle' ? { kind: 'label', label: segs[1] } : { kind: 'list', list: segs[1] };
    return { source, base, threadId: segs[2] ?? null, mailId: null, known: segs.length <= 3 };
  }
  const folder = (Object.keys(FOLDER_PATHS) as FolderId[]).find((f) => FOLDER_PATHS[f] === segs[0]);
  if (!folder)
    return {
      source: { kind: 'folder', folder: 'inbox' },
      base: '/boite-de-reception',
      threadId: null,
      mailId: null,
      known: false,
    };
  return {
    source: { kind: 'folder', folder },
    base: `/${segs[0]}`,
    threadId: segs[1] ?? null,
    mailId: null,
    known: segs.length <= 2,
  };
}

function sourceKey(s: Source): string {
  return s.kind === 'folder'
    ? s.folder
    : s.kind === 'label'
      ? `label:${s.label}`
      : `list:${s.list}`;
}

export function App() {
  const [path, navigate] = useHashPath('/boite-de-reception');
  const place = parse(path);
  const { source, mailId, known } = place;
  // `/messages/<mail>`: the thread where that mail is read.
  const located = useResource(
    () => (mailId ? locateMessage(mailId) : Promise.resolve(undefined)),
    [mailId],
  );
  const found = located.data?.mailId === mailId && !located.error ? located.data : undefined;
  const threadId = place.threadId ?? found?.threadId ?? null;
  const mailMissing = mailId !== null && located.error !== null;
  const key = sourceKey(source);
  const [q, setQ] = useState('');
  const [quick, setQuick] = useState<Quick>(null);
  const [detail, setDetail] = useState<ThreadDetail | undefined>(undefined);
  const [text, setText] = useState('');
  const [draftId, setDraftId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { fresh, mark, seen } = useFresh();

  const isDraftOnly = threadId?.startsWith('draft-') ?? false;
  const mailbox = useResource(getMailbox, []);
  const list = useResource(() => getThreads(source, q), [key, q]);
  const thread = useResource(
    () => (threadId && !isDraftOnly ? getThread(threadId) : Promise.resolve(undefined)),
    [threadId],
  );
  const drafts = useResource(
    () => (isDraftOnly ? getDrafts() : Promise.resolve(undefined)),
    [threadId],
  );
  // The thread of the address, never the one shown before it (a 404 keeps the last data).
  const shownThread =
    thread.data && !thread.error && thread.data.summary.id === threadId ? thread.data : undefined;
  useEffect(() => setDetail(shownThread), [shownThread]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new thread starts a new reply.
  useEffect(() => {
    setText('');
    setDraftId(null);
    if (threadId) seen(threadId);
  }, [threadId]);

  const refresh = useCallback(() => {
    mailbox.reload();
    list.reload();
  }, [mailbox, list]);

  // Opening an unread thread reads it (the mailbox's own state: a change of its feed).
  const unread = detail?.summary.unread ?? false;
  const openId = detail?.summary.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per thread opened unread.
  useEffect(() => {
    if (!openId || !unread) return;
    patchThread(openId, { read: true })
      .then((d) => {
        setDetail(d);
        refresh();
      })
      .catch(() => undefined);
  }, [openId, unread]);

  const title = detail ? `${detail.summary.subject} · Mail` : 'Mail · Camille Martin';
  useBrowserBridge(path, title, navigate);

  const open = useCallback(
    (id: string | null) => navigate(id ? `${place.base}/${id}` : place.base),
    [navigate, place.base],
  );

  const onEvent = useCallback(
    (event: LiveEvent) => {
      if (event.type !== 'change') return;
      const { change } = event;
      mailbox.reload();
      list.reload();
      if (change.ref === threadId || change.id === threadId) thread.reload();
      if (change.type === 'message' && change.op === 'created' && change.ref) {
        mark(change.ref);
        const thr = change.ref;
        toast('Nouveau mail', {
          description: change.summary.replace(/^Nouveau mail de /, ''),
          action: { label: 'Ouvrir', onClick: () => navigate(`/boite-de-reception/${thr}`) },
        });
      } else if (change.type === 'draft' && change.op === 'saved' && change.actor === 'popilot') {
        if (change.ref) mark(change.ref);
        agentToast(
          'POpilot a préparé un brouillon',
          change.summary.replace(/^Brouillon de POpilot : /, ''),
        );
      }
    },
    [mailbox, list, thread, threadId, mark, navigate],
  );
  const live = useLive(import.meta.env.BASE_URL, onEvent);

  const after = (d: ThreadDetail, done: string, description?: string) => {
    setDetail(d);
    refresh();
    toast.success(done, description ? { description } : undefined);
  };

  const send = async () => {
    if (!detail || text.trim() === '') return;
    setBusy(true);
    try {
      if (draftId) {
        await updateDraft(draftId, text.trim());
        const out = await sendDraft(draftId);
        after(out, 'Réponse envoyée', 'Monde de démo : le mail reste ici, rien ne part.');
      } else {
        const out = await reply(detail.summary.id, text.trim());
        after(
          out,
          'Réponse envoyée',
          `À ${out.message.to.map(who).join(', ')} · monde de démo : rien ne part.`,
        );
      }
      setText('');
      setDraftId(null);
    } catch (e) {
      notify(e, 'Rien n’est parti');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!detail || text.trim() === '') return;
    setBusy(true);
    try {
      const { draft } = draftId
        ? await updateDraft(draftId, text.trim())
        : await createDraft(detail.summary.id, text.trim());
      setDraftId(draft.id);
      thread.reload();
      refresh();
      toast.success('Brouillon enregistré', {
        description: 'Il attend dans le fil et dans « Brouillons ».',
      });
    } catch (e) {
      notify(e, 'Brouillon non enregistré');
    } finally {
      setBusy(false);
    }
  };

  const draftAction = async (d: Draft, action: 'send' | 'delete') => {
    setBusy(true);
    try {
      if (action === 'send') {
        const out = await sendDraft(d.id);
        after(out, 'Brouillon envoyé', 'Monde de démo : le mail reste ici, rien ne part.');
        if (isDraftOnly) navigate(`/envoyes/${out.summary.id}`);
      } else {
        await deleteDraft(d.id);
        if (draftId === d.id) {
          setDraftId(null);
          setText('');
        }
        thread.reload();
        drafts.reload();
        refresh();
        toast.success('Brouillon supprimé');
        if (isDraftOnly) open(null);
      }
    } catch (e) {
      notify(e, action === 'send' ? 'Rien n’est parti' : 'Brouillon non supprimé');
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (patch: { starred?: boolean; archived?: boolean }, done: string) => {
    if (!detail) return;
    try {
      after(await patchThread(detail.summary.id, patch), done);
      if (patch.archived && source.kind === 'folder' && source.folder === 'inbox') open(null);
    } catch (e) {
      notify(e, 'Rien n’a changé');
    }
  };

  const clock = list.data?.clock ?? mailbox.data?.clock ?? '2026-11-27T10:58:30+01:00';
  const heading = headingOf(source, mailbox.data);
  const s = detail?.summary;
  const standalone = isDraftOnly ? drafts.data?.drafts.find((d) => d.id === threadId) : undefined;
  return (
    <TipProvider>
      <AppShell
        className="max-md:grid-cols-1"
        sidebar={
          <MailSidebar
            mailbox={mailbox.data}
            current={key}
            go={(p) => {
              setQuick(null);
              navigate(p);
            }}
          />
        }
      >
        {known ? null : (
          <NotFound
            path={path}
            description="La boîte mail n’a pas de page à cette adresse."
            homeLabel="Revenir à la boîte de réception"
            onHome={() => navigate('/boite-de-reception')}
          />
        )}
        {known ? (
          <SidePeek depth={threadId || mailMissing ? 1 : 0} onEscape={() => open(null)}>
            <SidePeekPane>
              <MobileSwitch mailbox={mailbox.data} current={key} go={navigate} />
              <ThreadList
                title={heading.title}
                subtitle={heading.subtitle}
                threads={list.data?.threads}
                loading={list.loading}
                clock={clock}
                q={q}
                onQuery={setQ}
                quick={quick}
                onQuick={setQuick}
                selectedId={threadId}
                onOpen={(id) => open(id)}
                fresh={fresh}
                live={live}
              />
            </SidePeekPane>
            <SidePeekPanel
              level={1}
              open={threadId !== null || mailMissing}
              eyebrow={
                s ? (
                  <span className="flex items-center gap-2 normal-case tracking-normal">
                    {s.forward ? (
                      <span
                        className="inline-flex items-center gap-1 font-medium"
                        style={{ color: BLUE }}
                      >
                        <Forward className="size-3.5" aria-hidden /> Transfert avec l’original joint
                      </span>
                    ) : (
                      <span>{s.count > 1 ? `${s.count} messages` : '1 message'}</span>
                    )}
                    {s.listAddress ? (
                      <ListChip address={s.listAddress} readOnly={s.readOnly} />
                    ) : null}
                  </span>
                ) : isDraftOnly ? (
                  'Brouillon'
                ) : undefined
              }
              title={
                s?.subject ??
                standalone?.subject ??
                (mailMissing
                  ? 'Mail introuvable'
                  : thread.error
                    ? 'Fil introuvable'
                    : 'Chargement…')
              }
              subtitle={
                s
                  ? s.participants.map(who).join(', ')
                  : (located.error?.message ?? thread.error?.message)
              }
              actions={
                s ? (
                  <>
                    <Tip content={s.starred ? 'Ne plus suivre' : 'Suivre ce fil'}>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={s.starred ? 'Ne plus suivre' : 'Suivre'}
                        onClick={() =>
                          toggle(
                            { starred: !s.starred },
                            s.starred ? 'Fil plus suivi' : 'Fil suivi',
                          )
                        }
                      >
                        <Star className={s.starred ? 'fill-warning text-warning' : ''} />
                      </Button>
                    </Tip>
                    <Tip content={s.inInbox ? 'Archiver' : 'Remettre dans la boîte de réception'}>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={s.inInbox ? 'Archiver' : 'Remettre dans la boîte'}
                        onClick={() =>
                          toggle(
                            { archived: s.inInbox },
                            s.inInbox ? 'Fil archivé' : 'Fil remis dans la boîte',
                          )
                        }
                      >
                        {s.inInbox ? <Archive /> : <ArchiveRestore />}
                      </Button>
                    </Tip>
                  </>
                ) : null
              }
              onClose={() => open(null)}
              footer={
                detail ? (
                  <Composer
                    detail={detail}
                    text={text}
                    onText={setText}
                    draftId={draftId}
                    sending={busy}
                    onSend={() => void send()}
                    onSave={() => void save()}
                  />
                ) : null
              }
            >
              {isDraftOnly ? (
                standalone ? (
                  <StandaloneDraft
                    draft={standalone}
                    busy={busy}
                    onAction={(a) => void draftAction(standalone, a)}
                  />
                ) : (
                  <div className="p-8">
                    <EmptyState
                      icon={PenLine}
                      hue="blue"
                      title="Brouillon introuvable"
                      description="Il a peut-être été envoyé ou supprimé."
                    />
                  </div>
                )
              ) : mailMissing || (thread.error && !detail) ? (
                <NotFound
                  compact
                  title={mailMissing ? `Mail ${mailId} introuvable` : 'Fil introuvable'}
                  description="Rien à cette adresse dans la boîte de Camille."
                  homeLabel="Revenir à la liste"
                  onHome={() => open(null)}
                />
              ) : (
                <ThreadBody
                  focusId={found?.mailId ?? null}
                  detail={detail}
                  busy={busy}
                  onResume={(d) => {
                    setDraftId(d.id);
                    setText(d.body);
                  }}
                  onSendDraft={(d) => void draftAction(d, 'send')}
                  onDeleteDraft={(d) => void draftAction(d, 'delete')}
                />
              )}
            </SidePeekPanel>
          </SidePeek>
        ) : null}
      </AppShell>
      <Toaster />
    </TipProvider>
  );
}

function headingOf(
  source: Source,
  mailbox: Mailbox | undefined,
): { title: string; subtitle?: string } {
  if (source.kind === 'folder') return { title: FOLDER_LABELS[source.folder] };
  if (source.kind === 'label')
    return { title: mailbox?.labels.find((l) => l.id === source.label)?.name ?? source.label };
  const list = mailbox?.lists.find((l) => l.address === source.list);
  return {
    title: list?.name ?? listShort(source.list),
    subtitle: `${source.list}${list?.readOnly ? ' (lecture seule)' : ''}`,
  };
}

function StandaloneDraft({
  draft,
  busy,
  onAction,
}: {
  draft: Draft;
  busy: boolean;
  onAction: (a: 'send' | 'delete') => void;
}) {
  return (
    <div className="space-y-3 px-6 py-5">
      <p className="text-[13px] text-muted-foreground">
        Un nouveau mail, à {draft.to.map(who).join(', ')}, préparé{' '}
        {draft.actor === 'popilot'
          ? 'par POpilot'
          : draft.actor === 'mcp'
            ? 'par Claude Code'
            : 'par vous'}
        .
      </p>
      <article className="whitespace-pre-line rounded-2xl border border-dashed border-warning-line bg-warning-soft/40 px-4.5 py-3.5 text-[13.5px]">
        {draft.body || 'Brouillon vide.'}
      </article>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="ink"
          disabled={busy || draft.body.trim() === ''}
          onClick={() => onAction('send')}
        >
          <Send aria-hidden /> Envoyer
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => onAction('delete')}>
          Supprimer
        </Button>
      </div>
    </div>
  );
}

/** On a phone, the sidebar is hidden: a select picks the folder or the shared mailbox. */
function MobileSwitch({
  mailbox,
  current,
  go,
}: {
  mailbox: Mailbox | undefined;
  current: string;
  go: (p: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 border-b border-border px-4 py-2 md:hidden">
      <Inbox aria-hidden className="size-4" style={{ color: BLUE }} />
      <select
        aria-label="Dossier"
        value={current}
        onChange={(e) => {
          const v = e.target.value;
          if (v.startsWith('list:')) go(`/liste/${v.slice(5)}`);
          else if (v.startsWith('label:')) go(`/libelle/${v.slice(6)}`);
          else go(`/${FOLDER_PATHS[v as FolderId]}`);
        }}
        className="h-8 flex-1 rounded-lg border border-border bg-card px-2 text-[13px]"
      >
        {(Object.keys(FOLDER_PATHS) as FolderId[]).map((f) => (
          <option key={f} value={f}>
            {FOLDER_LABELS[f]}
          </option>
        ))}
        {mailbox?.lists.map((l) => (
          <option key={l.address} value={`list:${l.address}`}>
            {listShort(l.address)}
          </option>
        ))}
        {mailbox?.labels.map((l) => (
          <option key={l.id} value={`label:${l.id}`}>
            {l.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function MailSidebar({
  mailbox,
  current,
  go,
}: {
  mailbox: Mailbox | undefined;
  current: string;
  go: (path: string) => void;
}) {
  const link = (p: string) => ({
    href: `#${p}`,
    onClick: (e: MouseEvent) => {
      e.preventDefault();
      go(p);
    },
  });
  const unread = mailbox?.folders.find((f) => f.id === 'inbox')?.unread ?? 0;
  return (
    <Sidebar className="max-md:hidden">
      <SidebarHeader>
        <ToolBrand toolId="inbox" product="Mail" workspace="camille.martin@jalon.example" />
        <div
          className="mt-4 flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-[12.5px]"
          style={{
            borderColor: `color-mix(in oklch, ${BLUE} 25%, var(--border))`,
            backgroundColor: `color-mix(in oklch, ${BLUE} 6%, var(--card))`,
          }}
        >
          <Inbox aria-hidden className="size-4 shrink-0" style={{ color: BLUE }} />
          <span className="text-secondary-foreground">
            {mailbox
              ? unread > 0
                ? `${unread} mail${unread > 1 ? 's' : ''} à lire`
                : 'Tout est lu'
              : 'Chargement…'}
          </span>
        </div>
      </SidebarHeader>
      <SidebarNav>
        <SidebarSection title="Dossiers">
          {(mailbox?.folders ?? []).map((f) => (
            <SidebarItem
              key={f.id}
              icon={FOLDER_ICONS[f.id]}
              label={f.label}
              active={current === f.id}
              count={
                f.id === 'drafts'
                  ? f.total > 0
                    ? f.total
                    : undefined
                  : f.unread > 0
                    ? f.unread
                    : undefined
              }
              {...link(`/${FOLDER_PATHS[f.id]}`)}
            />
          ))}
        </SidebarSection>
        <SidebarSection title="Boîtes partagées">
          {(mailbox?.lists ?? []).map((l) => (
            <SidebarItem
              key={l.address}
              icon={AtSign}
              label={
                <span className="inline-flex items-center gap-1.5">
                  {listShort(l.address)}
                  {l.readOnly ? (
                    <Lock aria-label="lecture seule" className="size-3 text-muted-foreground" />
                  ) : null}
                </span>
              }
              title={`${l.name} · ${l.reason}`}
              active={current === `list:${l.address}`}
              count={l.unread > 0 ? l.unread : undefined}
              {...link(`/liste/${l.address}`)}
            />
          ))}
        </SidebarSection>
        <SidebarSection title="Libellés">
          {(mailbox?.labels ?? []).map((l) => (
            <SidebarItem
              key={l.id}
              icon={Forward}
              label={l.name}
              active={current === `label:${l.id}`}
              count={l.unread > 0 ? l.unread : l.total}
              {...link(`/libelle/${l.id}`)}
            />
          ))}
        </SidebarSection>
      </SidebarNav>
      <SidebarFooter>
        <ViewerCard name="Camille Martin" subtitle="Product Owner · Jalon" />
      </SidebarFooter>
    </Sidebar>
  );
}
