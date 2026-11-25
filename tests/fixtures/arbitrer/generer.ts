/**
 * Builds the development dataset of « Arbitrer » (`tests/fixtures/arbitrer/`) from the real demo
 * files: the feedbacks of a dozen needs (Gantt v2, SSO, audit, sharing with clients, the client
 * who shouts, offline mode, the account at risk…), copied word for word from `data/demo/sources`
 * and `data/demo/live`, analysed and grouped as the ground truth says (like the oracle of the
 * « Comprendre » block will do). The quotes are exact substrings of the masked texts.
 * It serves the tests and the work on the screen; it is never the demo state.
 *
 *   node tests/fixtures/arbitrer/generer.ts
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Channel } from '@popilot/core/common.ts';
import type { Feedback, FeedbackAnalysis } from '@popilot/core/feedback.ts';
import { type GroundTruth, GroundTruthSchema } from '@popilot/core/ground-truth.ts';
import type { Need } from '@popilot/core/need.ts';
import { type Workspace, WorkspaceSchema } from '@popilot/core/workspace.ts';

const DEMO = path.resolve('data/demo');
const OUT = path.resolve('tests/fixtures/arbitrer');

/** Needs of the dataset (ground-truth ids). */
export const SELECTED_NEEDS = [
  'GT-01',
  'GT-02',
  'GT-03',
  'GT-04',
  'GT-05',
  'GT-06',
  'GT-07',
  'GT-08',
  'GT-11',
  'GT-12',
  'GT-15',
  'GT-19',
  'GT-20',
  'GT-21',
] as const;
/** Backlog items kept besides the ones of the needs: references, two items without demand, one in progress. */
const EXTRA_BACKLOG = ['JAL-144', 'JAL-150', 'JAL-138'];

// --- Tiny readers ---------------------------------------------------------------------------

/** RFC 4180 CSV (quoted fields may hold commas, quotes and line breaks). */
function parseCsv(text: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((f) => f.length > 0)) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...data] = rows;
  return data.map((r) => Object.fromEntries((header ?? []).map((h, i) => [h, r[i] ?? ''])));
}

const MONTHS: Record<string, string> = {
  Jan: '01',
  Feb: '02',
  Mar: '03',
  Apr: '04',
  May: '05',
  Jun: '06',
  Jul: '07',
  Aug: '08',
  Sep: '09',
  Oct: '10',
  Nov: '11',
  Dec: '12',
};

/** `Fri, 20 Nov 2026 08:12:00 +0100` → `2026-11-20T08:12:00+01:00`. */
function rfc5322ToIso(date: string): string {
  const m = /(\d{1,2}) (\w{3}) (\d{4}) (\d{2}):(\d{2})(?::(\d{2}))? ([+-])(\d{2})(\d{2})/.exec(
    date,
  );
  if (!m) throw new Error(`date de mail illisible : ${date}`);
  const [, d, mon, y, hh, mm, ss, sign, oh, om] = m;
  return `${y}-${MONTHS[mon ?? ''] ?? '01'}-${(d ?? '').padStart(2, '0')}T${hh}:${mm}:${ss ?? '00'}${sign}${oh}:${om}`;
}

/** A mail: its headers and its body (CRLF turned into LF). */
function parseEml(raw: string): { headers: Record<string, string>; body: string } {
  const text = raw.replaceAll('\r\n', '\n');
  const split = text.indexOf('\n\n');
  const head = text.slice(0, split);
  const headers: Record<string, string> = {};
  for (const line of head.split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return { headers, body: text.slice(split + 2).trim() };
}

function nameOf(address: string): string | null {
  const m = /^(.*?)\s*</.exec(address);
  return m?.[1] ? m[1].replaceAll('"', '').trim() : null;
}

function emailOf(address: string): string | null {
  return /<([^>]+)>/.exec(address)?.[1] ?? (address.includes('@') ? address.trim() : null);
}

// --- Masking (a simple version of the « Comprendre » block's) ------------------------------

function mask(text: string, names: readonly string[]): string {
  let out = text;
  const tags = new Map<string, string>();
  const tag = (kind: string, value: string) => {
    const key = `${kind}:${value}`;
    if (!tags.has(key)) {
      const n = [...tags.keys()].filter((k) => k.startsWith(`${kind}:`)).length + 1;
      tags.set(key, `[${kind}_${n}]`);
    }
    return tags.get(key) as string;
  };
  out = out.replace(/FR\d{2}(?: ?\d{4}){5} ?\d{3}/g, (v) => tag('IBAN', v));
  out = out.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (v) => tag('EMAIL', v));
  out = out.replace(/(?:\+33 ?|0)[1-9](?:[ .-]?\d{2}){4}/g, (v) => tag('TEL', v));
  for (const name of [...names].sort((a, b) => b.length - a.length)) {
    if (name.length < 4) continue;
    out = out.split(name).join(tag('PERSONNE', name));
  }
  return out;
}

// --- Quotes -------------------------------------------------------------------------------

const STOP = new Set(
  'avec dans pour plus mais nous vous elle elles ils sont une des les que qui quoi cette tout tous toutes leur leurs être avoir fait faire sans aussi encore très bien comme entre depuis donc chez quand'.split(
    ' ',
  ),
);

function stems(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !STOP.has(w))
      .map((w) => w.slice(0, 5)),
  );
}

/** The sentence of the text that best says the need (exact substring of the text). */
function bestQuote(
  text: string,
  need: { label: string; description: string },
  taken: Set<string>,
): string {
  const sentences = text
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length >= 15 &&
        !s.startsWith('>') &&
        !/^(bonjour|hello|merci|cordialement|bien à vous|bonne journée)\b/i.test(s),
    );
  const keys = stems(`${need.label} ${need.description}`);
  let best = '';
  let bestScore = -1;
  for (const s of sentences) {
    if (taken.has(s)) continue;
    const score = [...stems(s)].filter((w) => keys.has(w)).length;
    if (score > bestScore) {
      best = s;
      bestScore = score;
    }
  }
  if (!best) best = sentences[0] ?? text.trim().slice(0, 200);
  if (!text.includes(best)) throw new Error(`citation absente du texte : ${best}`);
  return best;
}

// --- Build ----------------------------------------------------------------------------------

interface RawItem {
  channel: Channel;
  sourceId: string;
  live: boolean;
  receivedAt: string;
  text: string;
  author: Feedback['author'];
  names: string[];
  meta: Feedback['meta'];
  accountMatch: Feedback['accountMatch'];
}

function readSources(dir: string, live: boolean, ws: Workspace): RawItem[] {
  const items: RawItem[] = [];
  const emailsDir = path.join(dir, 'emails');
  for (const file of readdirSync(emailsDir).sort()) {
    const { headers, body } = parseEml(readFileSync(path.join(emailsDir, file), 'utf8'));
    const from = headers.from ?? '';
    const email = emailOf(from);
    const internal = email?.endsWith('@jalon.example') ?? false;
    items.push({
      channel: 'email',
      sourceId: file,
      live,
      receivedAt: rfc5322ToIso(headers.date ?? ''),
      text: body,
      author: { name: nameOf(from), email, role: internal ? 'csm' : 'customer' },
      names: [nameOf(from), nameOf(headers.to ?? '')].filter((n): n is string => !!n),
      meta: {
        from,
        to: headers.to ?? '',
        subject: headers.subject ?? '',
        messageId: headers['message-id'] ?? '',
        maskedSubject: '',
        cc: null,
        autoSubmitted: null,
        isReply: false,
        forwardedFrom: null,
      },
      accountMatch: 'email_domain',
    });
  }
  for (const t of parseCsv(readFileSync(path.join(dir, 'tickets.csv'), 'utf8'))) {
    items.push({
      channel: 'ticket',
      sourceId: t.id ?? '',
      live,
      receivedAt: t.created_at ?? '',
      text: t.description ?? '',
      author: {
        name: t.requester_name || null,
        email: t.requester_email || null,
        role: 'customer',
      },
      names: [t.requester_name ?? ''].filter(Boolean),
      meta: {
        subject: t.subject ?? '',
        priority: (t.priority ?? 'normal') as 'low' | 'normal' | 'high' | 'urgent',
        status: t.status ?? '',
        tags: (t.tags ?? '').split(' ').filter(Boolean),
        via: (t.via ?? 'web') as 'web' | 'email' | 'chat' | 'phone',
        organization: t.organization || null,
        maskedSubject: '',
      },
      accountMatch: 'ticket_organization',
    });
  }
  const comments = JSON.parse(readFileSync(path.join(dir, 'commentaires.json'), 'utf8')) as Array<
    Record<string, unknown>
  >;
  for (const c of comments) {
    items.push({
      channel: 'comment',
      sourceId: String(c.id),
      live,
      receivedAt: String(c.created_at),
      text: String(c.text),
      author: {
        name: (c.user_name as string) ?? null,
        email: (c.user_email as string) ?? null,
        role: 'customer',
      },
      names: [String(c.user_name ?? '')].filter(Boolean),
      meta: { page: String(c.page ?? ''), rating: typeof c.rating === 'number' ? c.rating : null },
      accountMatch: 'explicit',
    });
  }
  for (const n of parseCsv(readFileSync(path.join(dir, 'nps.csv'), 'utf8'))) {
    items.push({
      channel: 'nps',
      sourceId: n.id ?? '',
      live,
      receivedAt: n.submitted_at ?? '',
      text: n.comment ?? '',
      author: { name: null, email: n.user_email || null, role: 'customer' },
      names: [],
      meta: { score: Number(n.score) },
      accountMatch: 'explicit',
    });
  }
  const notes = JSON.parse(
    readFileSync(path.join(dir, 'notes-commerciales.json'), 'utf8'),
  ) as Array<Record<string, unknown>>;
  for (const n of notes) {
    const role = n.author_role === 'csm' ? 'csm' : 'sales';
    items.push({
      channel: 'sales_note',
      sourceId: String(n.id),
      live,
      receivedAt: String(n.date),
      text: String(n.text),
      author: { name: String(n.author), email: null, role },
      names: [String(n.author)],
      meta: { authorRole: role },
      accountMatch: n.account_id || n.prospect_id ? 'explicit' : 'none',
    });
  }
  void ws;
  return items;
}

function build() {
  const workspace = WorkspaceSchema.parse(
    JSON.parse(readFileSync(path.join(DEMO, 'workspace.json'), 'utf8')),
  );
  const gt: GroundTruth = GroundTruthSchema.parse(
    JSON.parse(readFileSync(path.join(DEMO, 'verite-terrain.json'), 'utf8')),
  );
  const selected = new Set<string>(SELECTED_NEEDS);
  const raw = [
    ...readSources(path.join(DEMO, 'sources'), false, workspace),
    ...readSources(path.join(DEMO, 'live'), true, workspace),
  ];
  const rawByKey = new Map(raw.map((r) => [`${r.channel}:${r.sourceId}`, r]));
  const annotated = gt.items
    .filter((i) => i.needIds.some((n) => selected.has(n)))
    .map((i) => ({ gt: i, raw: rawByKey.get(`${i.channel}:${i.sourceId}`) }))
    .filter((x): x is { gt: (typeof gt.items)[number]; raw: RawItem } => x.raw !== undefined)
    .sort(
      (a, b) =>
        Number(a.raw.live) - Number(b.raw.live) ||
        a.raw.receivedAt.localeCompare(b.raw.receivedAt) ||
        a.raw.sourceId.localeCompare(b.raw.sourceId),
    );
  const needOf = new Map(gt.needs.map((n) => [n.id, n]));
  const nid = (gtId: string) => `N-${gtId.slice(3).padStart(3, '0')}`;
  const feedbacks: Feedback[] = [];
  const analyses: FeedbackAnalysis[] = [];
  const requestsByNeed = new Map<string, string[]>();
  annotated.forEach(({ gt: item, raw: r }, index) => {
    const id = `FB-${String(index + 1).padStart(4, '0')}`;
    const maskedText = mask(r.text, r.names);
    feedbacks.push({
      id,
      sourceId: r.sourceId,
      receivedAt: r.receivedAt,
      live: r.live,
      author: r.author,
      accountId: item.accountId,
      prospectId: item.prospectId,
      accountMatch: item.accountId || item.prospectId ? r.accountMatch : 'none',
      text: r.text,
      maskedText,
      channel: r.channel,
      meta: r.meta,
    } as Feedback);
    const taken = new Set<string>();
    const requests = item.needIds
      .filter((n) => selected.has(n))
      .map((gtId, k) => {
        const need = needOf.get(gtId);
        if (!need) throw new Error(`besoin inconnu ${gtId}`);
        const quote = bestQuote(maskedText, need, taken);
        taken.add(quote);
        const requestId = `${id}:r${k + 1}`;
        requestsByNeed.set(nid(gtId), [...(requestsByNeed.get(nid(gtId)) ?? []), requestId]);
        return { id: requestId, statement: need.label, quote };
      });
    analyses.push({
      feedbackId: id,
      language: item.language,
      type: item.type,
      signals: item.signals,
      sentiment: item.sentiment,
      urgency: item.urgency,
      areas: item.areas,
      requests,
      summary: `${need0(item.needIds, needOf)} (${item.type}).`,
      confidence: 0.9,
      rejectedQuotes: [],
      analyzedAt: r.receivedAt,
      model: 'vérité terrain (jeu factice)',
      replayed: false,
      injectionQuote: null,
      injectionDetectedBy: null,
      rationale: '',
      costUsd: 0,
      durationMs: 0,
      promptVersion: 'vérité terrain',
    });
  });
  const firstSeen = new Map<string, string>();
  const lastSeen = new Map<string, string>();
  const byId = new Map(feedbacks.map((f) => [f.id, f]));
  for (const [need, ids] of requestsByNeed) {
    const dates = ids.map((r) => byId.get(r.split(':')[0] ?? '')?.receivedAt ?? '').sort();
    firstSeen.set(need, dates[0] ?? '');
    lastSeen.set(need, dates.at(-1) ?? '');
  }
  const needs: Need[] = SELECTED_NEEDS.map((gtId) => {
    const n = needOf.get(gtId);
    if (!n) throw new Error(gtId);
    const id = nid(gtId);
    return {
      id,
      label: n.label,
      description: n.description,
      area: n.area,
      requestIds: requestsByNeed.get(id) ?? [],
      backlogId: n.backlogId,
      backlogRationale: '',
      status: 'accepted',
      mergedInto: null,
      createdAt: firstSeen.get(id) ?? '',
      updatedAt: lastSeen.get(id) ?? '',
    };
  });
  const keepBacklog = new Set([
    ...workspace.backlog.filter((b) => b.isReference).map((b) => b.id),
    ...needs.flatMap((n) => (n.backlogId ? [n.backlogId] : [])),
    ...EXTRA_BACKLOG,
  ]);
  const trimmed: Workspace = {
    ...workspace,
    backlog: workspace.backlog.filter((b) => keepBacklog.has(b.id)),
  };
  WorkspaceSchema.parse(trimmed);
  const correspondance = Object.fromEntries(SELECTED_NEEDS.map((g) => [nid(g), g]));
  const write = (file: string, value: unknown) =>
    writeFileSync(path.join(OUT, file), `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  write('workspace.json', trimmed);
  write('feedbacks.json', feedbacks);
  write('analyses.json', analyses);
  write('needs.json', needs);
  write('correspondance.json', correspondance);
  console.log(
    `Jeu factice « Arbitrer » : ${feedbacks.length} feedbacks (${feedbacks.filter((f) => f.live).length} en direct), ${needs.length} besoins, ${trimmed.backlog.length} items de backlog.`,
  );
}

function need0(ids: readonly string[], needOf: Map<string, { label: string }>): string {
  return ids.map((id) => needOf.get(id)?.label ?? id).join(' ; ');
}

build();
