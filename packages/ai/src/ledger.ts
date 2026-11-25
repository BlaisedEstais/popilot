/**
 * The ledger: one entry per provider call, appended, never rewritten. The V1 keeps it in a JSONL
 * file (`FileLedger`, `src/node/ai.ts`), the V2 in the world's Durable Object (`apps/popilot/worker`);
 * memory for the tests (here).
 */
import {
  type AiProvider,
  type LedgerEntry,
  LedgerEntrySchema,
  summarizeLedger,
} from '@popilot/core/ledger.ts';

/** Where the ledger is written, and how it is read. */
export interface Ledger {
  /** Appends one entry (validated). */
  append(entry: LedgerEntry): Promise<void>;
  /** All entries, oldest first (lines that do not parse are skipped). */
  readAll(): Promise<LedgerEntry[]>;
  /** Dollars spent this calendar month (UTC) with a provider. */
  monthUsd(provider: AiProvider, now: Date): Promise<number>;
}

/** A ledger in memory, for the tests. */
export class MemoryLedger implements Ledger {
  readonly entries: LedgerEntry[] = [];

  async append(entry: LedgerEntry): Promise<void> {
    this.entries.push(LedgerEntrySchema.parse(entry));
  }

  async readAll(): Promise<LedgerEntry[]> {
    return [...this.entries];
  }

  async monthUsd(provider: AiProvider, now: Date): Promise<number> {
    return summarizeLedger(this.entries, now).monthUsd[provider];
  }
}
