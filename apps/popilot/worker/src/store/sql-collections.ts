/**
 * Named collections of JSON values on the SQL of a Durable Object (docs/v2/architecture.md § 9),
 * generic: the V1's `SqlStore` declares its collections here, and the chantiers to come add theirs
 * (requests, groups, drafts, validations) in the same tables, under other names.
 *
 * - A collection that is an array is kept one row per element (`docs`: collection, key, position,
 *   JSON), so that a change writes only the elements that changed: the free plan counts 100,000
 *   rows written a day for the whole account, and each write is validated (zod) element by element
 *   rather than the whole collection again.
 * - Any other value is one row (`objects`).
 * - Reads are not validated again: every value was validated when written (the seed at build time,
 *   `scripts/v2/popilot-assets.ts`), and a read of the 159 feedbacks through zod would spend most of
 *   a request's CPU.
 * All SQL of a write runs without an await in between: the Durable Object commits it at once.
 */
import type { Sql } from '@popilot/platform/sql';
import { z } from 'zod';

/** Tables of the collections (a migration step of the Durable Object that holds them). */
export const COLLECTION_TABLES = `CREATE TABLE docs (
     collection TEXT NOT NULL,
     id TEXT NOT NULL,
     position INTEGER NOT NULL,
     json TEXT NOT NULL,
     PRIMARY KEY (collection, id)
   ) WITHOUT ROWID;
   CREATE TABLE objects (name TEXT PRIMARY KEY, json TEXT NOT NULL) WITHOUT ROWID;`;

/** How a collection is kept. */
export type CollectionLayout =
  /** One row per element of an array, keyed by a field of the element (`$.id`). */
  | { readonly kind: 'rows'; readonly key: string }
  /** One row for the whole value. */
  | { readonly kind: 'object' };

/** A collection: its schema and its layout. */
export interface CollectionDef {
  readonly schema: z.ZodType;
  readonly layout: CollectionLayout;
}

/** An invalid write, with what is wrong in French. */
export class CollectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CollectionError';
  }
}

function issues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((i) => `${i.path.join('.') || '(racine)'} : ${i.message}`)
    .join(' ; ');
}

/** Rows written by the last operation (for the tests and the measures of § 14). */
export interface WriteReport {
  readonly inserted: number;
  readonly updated: number;
  readonly deleted: number;
}

/** The collections of one Durable Object. */
export class SqlCollections<D extends Record<string, CollectionDef>> {
  private readonly sql: Sql;
  private readonly defs: D;

  constructor(sql: Sql, defs: D) {
    this.sql = sql;
    this.defs = defs;
  }

  private def(name: keyof D & string): CollectionDef {
    const def = this.defs[name];
    if (!def) throw new CollectionError(`Collection inconnue : ${name}`);
    return def;
  }

  /** The stored value, or undefined when never written (a `rows` collection reads as an array). */
  read(name: keyof D & string): unknown {
    const def = this.def(name);
    if (def.layout.kind === 'object') {
      const row = this.sql
        .exec<{ json: string }>('SELECT json FROM objects WHERE name = ?', name)
        .toArray()[0];
      return row === undefined ? undefined : (JSON.parse(row.json) as unknown);
    }
    const rows = this.sql
      .exec<{ json: string }>('SELECT json FROM docs WHERE collection = ? ORDER BY position', name)
      .toArray();
    // One parse of the whole array: much less CPU than one parse per row.
    return JSON.parse(`[${rows.map((r) => r.json).join(',')}]`) as unknown;
  }

  /** Whether a value was ever written (for `rows`: whether it has an element). */
  has(name: keyof D & string): boolean {
    const def = this.def(name);
    const query =
      def.layout.kind === 'object'
        ? 'SELECT 1 AS x FROM objects WHERE name = ?'
        : 'SELECT 1 AS x FROM docs WHERE collection = ? LIMIT 1';
    return this.sql.exec(query, name).toArray().length > 0;
  }

  /**
   * Writes a value: validated (for `rows`, only the elements that changed), then only what changed
   * is written. Returns the validated value.
   */
  write(name: keyof D & string, value: unknown): { value: unknown; report: WriteReport } {
    const def = this.def(name);
    if (def.layout.kind === 'object') return this.writeObject(name, def, value);
    return this.writeRows(name, def, def.layout.key, value);
  }

  private writeObject(
    name: string,
    def: CollectionDef,
    value: unknown,
  ): { value: unknown; report: WriteReport } {
    const parsed = def.schema.safeParse(value);
    if (!parsed.success)
      throw new CollectionError(`Données invalides (${name}, écriture) : ${issues(parsed.error)}`);
    const text = JSON.stringify(parsed.data);
    const current = this.sql
      .exec<{ json: string }>('SELECT json FROM objects WHERE name = ?', name)
      .toArray()[0];
    if (current?.json === text) return { value: parsed.data, report: NOTHING };
    this.sql.exec(
      'INSERT INTO objects (name, json) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET json = excluded.json',
      name,
      text,
    );
    return {
      value: parsed.data,
      report: current ? { ...NOTHING, updated: 1 } : { ...NOTHING, inserted: 1 },
    };
  }

  private writeRows(
    name: string,
    def: CollectionDef,
    keyField: string,
    value: unknown,
  ): { value: unknown; report: WriteReport } {
    if (!Array.isArray(value))
      throw new CollectionError(`Données invalides (${name}, écriture) : un tableau est attendu.`);
    if (!(def.schema instanceof z.ZodArray))
      throw new CollectionError(`Collection ${name} : son schéma n'est pas un tableau.`);
    const element = def.schema.element as z.ZodType;
    const current = new Map(
      this.sql
        .exec<{ id: string; position: number; json: string }>(
          'SELECT id, position, json FROM docs WHERE collection = ?',
          name,
        )
        .toArray()
        .map((r) => [r.id, r]),
    );
    const out: unknown[] = [];
    const seen = new Set<string>();
    const writes: Array<() => void> = [];
    let inserted = 0;
    let updated = 0;
    value.forEach((item, position) => {
      let text = JSON.stringify(item);
      const key = (item as Record<string, unknown> | null)?.[keyField];
      if (typeof key !== 'string' || key === '')
        throw new CollectionError(
          `Données invalides (${name}.${position}, écriture) : ${keyField} manquant.`,
        );
      if (seen.has(key))
        throw new CollectionError(`Données invalides (${name}, écriture) : ${key} en double.`);
      seen.add(key);
      const stored = current.get(key);
      let kept = item;
      if (stored?.json !== text) {
        const parsed = element.safeParse(item);
        if (!parsed.success)
          throw new CollectionError(
            `Données invalides (${name}.${position}, écriture) : ${issues(parsed.error)}`,
          );
        kept = parsed.data;
        text = JSON.stringify(parsed.data);
      }
      out.push(kept);
      if (stored === undefined) {
        inserted++;
        writes.push(() =>
          this.sql.exec(
            'INSERT INTO docs (collection, id, position, json) VALUES (?, ?, ?, ?)',
            name,
            key,
            position,
            text,
          ),
        );
      } else if (stored.json !== text || stored.position !== position) {
        updated++;
        writes.push(() =>
          this.sql.exec(
            'UPDATE docs SET position = ?, json = ? WHERE collection = ? AND id = ?',
            position,
            text,
            name,
            key,
          ),
        );
      }
    });
    const gone = [...current.keys()].filter((id) => !seen.has(id));
    // Validated first, written after: an invalid element leaves the collection as it was.
    for (const write of writes) write();
    for (const id of gone)
      this.sql.exec('DELETE FROM docs WHERE collection = ? AND id = ?', name, id);
    return { value: out, report: { inserted, updated, deleted: gone.length } };
  }

  /**
   * Seeds a collection from JSON text already validated (the build's seed): one statement, the
   * text parsed by SQLite (`json_each`), no JavaScript parse. Replaces what was there.
   */
  seed(name: keyof D & string, text: string): void {
    const def = this.def(name);
    if (def.layout.kind === 'object') {
      this.sql.exec(
        'INSERT INTO objects (name, json) VALUES (?, json(?)) ON CONFLICT (name) DO UPDATE SET json = excluded.json',
        name,
        text,
      );
      return;
    }
    this.sql.exec('DELETE FROM docs WHERE collection = ?', name);
    this.sql.exec(
      `INSERT INTO docs (collection, id, position, json)
       SELECT ?, json_extract(value, ?), CAST(key AS INTEGER), value FROM json_each(?)`,
      name,
      `$.${def.layout.key}`,
      text,
    );
  }

  /** Forgets collections (all of them by default). */
  clear(names: ReadonlyArray<keyof D & string> = Object.keys(this.defs)): void {
    for (const name of names) {
      this.sql.exec('DELETE FROM docs WHERE collection = ?', name);
      this.sql.exec('DELETE FROM objects WHERE name = ?', name);
    }
  }
}

const NOTHING: WriteReport = { inserted: 0, updated: 0, deleted: 0 };
