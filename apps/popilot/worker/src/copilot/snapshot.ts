/**
 * What the V2 copilot reads, once per answer (« une photo par réponse », like the V1's): POpilot's
 * world at the moment of the question, through the same views as the screens (`views.ts`), so that a
 * figure of the copilot is the figure of the screen. Computed lazily: a question about one ticket
 * never builds the whole « À valider ». Every output of a tool is built from here, never from the
 * real clock (the recorded answers replay in every world in the same state).
 */
import type { AccountRef, Priorities, Request, Review } from '@popilot/popilot-api';
import { sourceRefOf } from '@popilot/popilot-api';
import { backoffice } from '@popilot/world-data/backoffice';
import type { Orchestrator } from '../orchestration/engine.ts';
import type { ArrivalRecord } from '../orchestration/records.ts';
import type { LiveTestState } from '../orchestration/store.ts';
import {
  accountRef,
  prioritiesView,
  requestView,
  reviewView,
  ViewContext,
} from '../orchestration/views.ts';

/** A customer account or a prospect of the Back-office, as a sentence may name it. */
export interface Org {
  readonly id: string;
  readonly name: string;
  readonly prospect: boolean;
}

/** Every organisation of the Back-office (accounts, then prospects), once per isolate. */
export const ORGS: readonly Org[] = [
  ...backoffice.accounts.map((a) => ({ id: a.id, name: a.name, prospect: false })),
  ...backoffice.prospects.map((p) => ({ id: p.id, name: p.name, prospect: true })),
];

export class CopilotSnapshot {
  readonly o: Orchestrator;
  readonly c: ViewContext;
  private requestsCache: Request[] | null = null;
  private prioritiesCache: Priorities | null = null;
  private reviewCache: Review | null = null;
  private sourcesCache: Map<string, { org: string | null; label: string }> | null = null;

  constructor(o: Orchestrator) {
    this.o = o;
    this.c = new ViewContext(o);
  }

  get lastValidationAt(): string {
    return this.c.lastValidationAt;
  }

  get liveTest(): LiveTestState | null {
    return this.o.store.state().liveTest;
  }

  /** Every request, as the screen « Demandes » shows it, newest first. */
  requests(): Request[] {
    if (!this.requestsCache) {
      const ms = (iso: string) => Date.parse(iso);
      this.requestsCache = [...this.c.requests]
        .sort((a, b) => ms(b.receivedAt) - ms(a.receivedAt) || b.id.localeCompare(a.id))
        .map((r) => requestView(this.c, r));
    }
    return this.requestsCache;
  }

  priorities(): Priorities {
    this.prioritiesCache ??= prioritiesView(this.o);
    return this.prioritiesCache;
  }

  review(): Review {
    this.reviewCache ??= reviewView(this.o);
    return this.reviewCache;
  }

  arrivals(): ArrivalRecord[] {
    return this.c.arrivals;
  }

  account(id: string): AccountRef | null {
    return id.startsWith('PRO-') ? accountRef(null, id) : accountRef(id, null);
  }

  /**
   * The records of the tools a request or an arrival comes from, by the reference the copilot
   * cites (`#48280`, `mail-202`): their organisation and a label (« Ticket #48280 · Mistral Com ·
   * 27/11 »).
   */
  sources(): Map<string, { org: string | null; label: string }> {
    if (this.sourcesCache) return this.sourcesCache;
    const map = new Map<string, { org: string | null; label: string }>();
    const day = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
    for (const r of this.requests()) {
      const ref = sourceRefOf(r.source.kind, r.source.id, r.source.via);
      if (!map.has(ref))
        map.set(ref, {
          org: r.account?.id ?? null,
          label: `${r.source.label} · ${r.account?.name ?? r.author.name} · ${day(r.receivedAt)}`,
        });
    }
    for (const a of this.arrivals()) {
      const ref = sourceRefOf(a.source.kind, a.source.id, null);
      const org = a.enrichment?.account?.id ?? a.enrichment?.prospect?.id ?? null;
      const name =
        a.enrichment?.account?.name ?? a.enrichment?.prospect?.name ?? a.source.author.name;
      map.set(ref, {
        org: org ?? map.get(ref)?.org ?? null,
        label: `${a.source.kind === 'ticket' ? `Ticket #${a.source.id}` : a.source.title} · ${name} · ${day(a.source.at)}`,
      });
    }
    this.sourcesCache = map;
    return map;
  }
}
