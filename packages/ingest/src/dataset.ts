/**
 * Reads a dataset directory (`data/demo/` or `tests/fixtures/demo/`): every source item of
 * `sources/` and every arrival of `live/`, in the order of `live/ordre.json`. Gives each one a
 * stable id: the sources sorted by date (then channel, then id) get `FB-0001`…, the arrivals come
 * after in their order, so that an id never depends on when an item was imported. What cannot be
 * read is reported in French, item by item, without stopping the import.
 * `buildDataset` is pure (file contents in, feedbacks out): the V1 reads the files
 * (`readDataset`, `src/node/dataset.ts`), POpilot's Worker gets them from its static files.
 */
import { type Channel, ChannelSchema } from '@popilot/core/common.ts';
import type { Feedback } from '@popilot/core/feedback.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { readCsvRecords } from './csv.ts';
import { parseAddress, parseAddressList, parseMail, splitBody } from './eml.ts';
import {
  compareDrafts,
  type FeedbackDraft,
  feedbackIdAt,
  type NormalizeContext,
  NPS_HEADER,
  normalizeComment,
  normalizeEmail,
  normalizeNote,
  normalizeNps,
  normalizeTicket,
  sourceKey,
  TICKET_HEADER,
} from './normalize.ts';
import { PeopleDirectory } from './people.ts';
import { compilePeople } from './pii.ts';

/** The files of one folder (`sources/` or `live/`), as text. */
export interface ChannelFiles {
  /** Mails: file name and content. */
  emails: Array<{ name: string; content: string }>;
  /** `tickets.csv`, or null. */
  tickets: string | null;
  /** `commentaires.json`, or null. */
  comments: string | null;
  /** `nps.csv`, or null. */
  nps: string | null;
  /** `notes-commerciales.json`, or null. */
  notes: string | null;
}

/** The files of a dataset, as text. */
export interface DatasetFiles {
  /** `sources/`. */
  sources: ChannelFiles;
  /** `live/`. */
  live: ChannelFiles;
  /** `live/ordre.json`, or null. */
  order: string | null;
}

/** One planned arrival of the live part. */
export interface LiveOrderEntry {
  /** Channel. */
  channel: Channel;
  /** Id in its source. */
  sourceId: string;
}

/** The feedbacks of a dataset. */
export interface Dataset {
  /** Source items, with their ids (`FB-0001`…), oldest first. */
  sources: Feedback[];
  /** Arrivals of the live part, in their order, ids after the sources. */
  live: Feedback[];
  /** What could not be read, in French. */
  issues: string[];
  /** The people the dataset names (for the masking of a pasted message). */
  people: PeopleDirectory;
}

interface RawItem {
  channel: Channel;
  sourceId: string;
  live: boolean;
  build: (ctx: NormalizeContext, issues: string[]) => FeedbackDraft;
}

function jsonArray(text: string | null, file: string, issues: string[]): Record<string, unknown>[] {
  if (text === null) return [];
  try {
    const value: unknown = JSON.parse(text);
    if (!Array.isArray(value)) {
      issues.push(`${file} : un tableau JSON est attendu`);
      return [];
    }
    return value.filter((v): v is Record<string, unknown> => typeof v === 'object' && v !== null);
  } catch (error) {
    issues.push(`${file} : JSON illisible (${(error as Error).message})`);
    return [];
  }
}

function csv(
  text: string | null,
  header: readonly string[],
  file: string,
  issues: string[],
): Record<string, string>[] {
  if (text === null) return [];
  try {
    const { records, issues: found } = readCsvRecords(text, header, file);
    issues.push(...found);
    return records;
  } catch (error) {
    issues.push((error as Error).message);
    return [];
  }
}

/** The raw items of one folder, and the people they name (added to the directory). */
function rawItems(
  files: ChannelFiles,
  live: boolean,
  folder: string,
  people: PeopleDirectory,
  issues: string[],
): RawItem[] {
  const items: RawItem[] = [];
  for (const mail of [...files.emails].sort((a, b) => a.name.localeCompare(b.name))) {
    const { headers, body } = parseMail(mail.content);
    for (const address of [
      parseAddress(headers.get('from') ?? ''),
      ...parseAddressList(headers.get('to')),
      ...parseAddressList(headers.get('cc')),
    ]) {
      people.add(address.name);
    }
    const split = splitBody(body);
    if (split.forwardedFrom) people.add(parseAddress(split.forwardedFrom).name);
    for (const m of split.quotedText.matchAll(/,\s*([^,<>]+?)\s*<[^<>]+>\s*a écrit/gu))
      people.add(m[1]);
    items.push({
      channel: 'email',
      sourceId: mail.name,
      live,
      build: (ctx) => normalizeEmail(mail.name, mail.content, live, ctx),
    });
  }
  for (const record of csv(files.tickets, TICKET_HEADER, `${folder}/tickets.csv`, issues)) {
    people.add(record.requester_name);
    items.push({
      channel: 'ticket',
      sourceId: (record.id ?? '').trim(),
      live,
      build: (ctx, found) => normalizeTicket(record, live, ctx, found),
    });
  }
  for (const item of jsonArray(files.comments, `${folder}/commentaires.json`, issues)) {
    if (typeof item.user_name === 'string') people.add(item.user_name);
    items.push({
      channel: 'comment',
      sourceId: String(item.id ?? ''),
      live,
      build: (ctx, found) => normalizeComment(item, live, ctx, found),
    });
  }
  for (const record of csv(files.nps, NPS_HEADER, `${folder}/nps.csv`, issues)) {
    items.push({
      channel: 'nps',
      sourceId: (record.id ?? '').trim(),
      live,
      build: (ctx, found) => normalizeNps(record, live, ctx, found),
    });
  }
  for (const item of jsonArray(files.notes, `${folder}/notes-commerciales.json`, issues)) {
    if (typeof item.author === 'string') people.add(item.author);
    items.push({
      channel: 'sales_note',
      sourceId: String(item.id ?? ''),
      live,
      build: (ctx, found) => normalizeNote(item, live, ctx, found),
    });
  }
  return items;
}

/** Reads `live/ordre.json`: `[{ channel, sourceId, file }]` (`file` is not needed to find an item). */
export function parseLiveOrder(text: string | null, issues: string[]): LiveOrderEntry[] {
  if (text === null) return [];
  const entries: LiveOrderEntry[] = [];
  for (const item of jsonArray(text, 'live/ordre.json', issues)) {
    const channel = ChannelSchema.safeParse(item.channel);
    if (!channel.success || typeof item.sourceId !== 'string') {
      issues.push(`live/ordre.json : entrée illisible ${JSON.stringify(item)}`);
      continue;
    }
    entries.push({ channel: channel.data, sourceId: item.sourceId });
  }
  return entries;
}

/** Builds the feedbacks of a dataset from the contents of its files. Pure. */
export function buildDataset(files: DatasetFiles, workspace: Workspace): Dataset {
  const issues: string[] = [];
  const people = new PeopleDirectory();
  const sourceItems = rawItems(files.sources, false, 'sources', people, issues);
  const liveItems = rawItems(files.live, true, 'live', people, issues);
  const ctx: NormalizeContext = { workspace, people: compilePeople(people.list()) };

  const build = (item: RawItem): FeedbackDraft | null => {
    try {
      return item.build(ctx, issues);
    } catch (error) {
      issues.push((error as Error).message);
      return null;
    }
  };
  const seen = new Set<string>();
  const unique = (draft: FeedbackDraft | null): draft is FeedbackDraft => {
    if (!draft) return false;
    const key = sourceKey(draft);
    if (seen.has(key)) {
      issues.push(`${draft.channel} ${draft.sourceId} : identifiant en double, ignoré`);
      return false;
    }
    seen.add(key);
    return true;
  };

  const sources = sourceItems.map(build).filter(unique).sort(compareDrafts);
  const liveDrafts = liveItems.map(build).filter(unique);
  const order = parseLiveOrder(files.order, issues);
  const byKey = new Map(liveDrafts.map((d) => [sourceKey(d), d]));
  const orderedLive: FeedbackDraft[] = [];
  for (const entry of order) {
    const draft = byKey.get(sourceKey(entry));
    if (!draft) {
      issues.push(`live/ordre.json : ${entry.channel} ${entry.sourceId} introuvable dans live/`);
      continue;
    }
    orderedLive.push(draft);
    byKey.delete(sourceKey(entry));
  }
  // Arrivals present in live/ but missing from the order come last, in date order.
  const rest = [...byKey.values()].sort(compareDrafts);
  for (const draft of rest) {
    issues.push(
      `live/ : ${draft.channel} ${draft.sourceId} absent de live/ordre.json, joué en dernier`,
    );
  }
  orderedLive.push(...rest);

  const withId = (draft: FeedbackDraft, n: number) =>
    ({ ...draft, id: feedbackIdAt(n) }) as Feedback;
  return {
    sources: sources.map((d, i) => withId(d, i + 1)),
    live: orderedLive.map((d, i) => withId(d, sources.length + i + 1)),
    issues,
    people,
  };
}
