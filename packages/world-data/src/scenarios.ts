/**
 * The live mode's scenarios: deterministic lists of arrivals in the tools, played by the « demandeur »
 * from the state « avant » (always the same order and content, so the model's calls can be replayed).
 * Each arrival is the record the tool's API receives (`payload`), with the originals attached to a
 * forwarded mail (`attached`). `delayMs` is the wait after the previous arrival when the test is
 * played; `at` is the date in the world's calendar (never the real time).
 * What POpilot must do with them is in `truth.ts` (tests and evals only).
 */
import { z } from 'zod';
import scenariosJson from '../data/live/scenarios.json' with { type: 'json' };
import { NoteSchema } from './backoffice.ts';
import { ArrivalIdSchema, IsoDateTimeSchema, ScenarioIdSchema, uniqueIds } from './common.ts';
import { CommentSchema, FormResponseSchema, MentionSchema, NpsResponseSchema } from './feedback.ts';
import { MailMessageSchema } from './inbox.ts';
import { SupportTicketSchema } from './support.ts';

const base = {
  seq: z.number().int().positive(),
  id: ArrivalIdSchema,
  at: IsoDateTimeSchema,
  offsetMs: z.number().int().min(0),
  delayMs: z.number().int().min(0),
};

export const ArrivalSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...base,
    tool: z.literal('support'),
    kind: z.literal('ticket'),
    payload: SupportTicketSchema,
    attached: z.array(z.never()),
  }),
  z.strictObject({
    ...base,
    tool: z.literal('inbox'),
    kind: z.literal('email'),
    payload: MailMessageSchema,
    attached: z.array(MailMessageSchema),
  }),
  z.strictObject({
    ...base,
    tool: z.literal('feedback'),
    kind: z.literal('comment'),
    payload: CommentSchema,
    attached: z.array(z.never()),
  }),
  z.strictObject({
    ...base,
    tool: z.literal('feedback'),
    kind: z.literal('nps'),
    payload: NpsResponseSchema,
    attached: z.array(z.never()),
  }),
  z.strictObject({
    ...base,
    tool: z.literal('feedback'),
    kind: z.literal('form'),
    payload: FormResponseSchema,
    attached: z.array(z.never()),
  }),
  z.strictObject({
    ...base,
    tool: z.literal('feedback'),
    kind: z.literal('mention'),
    payload: MentionSchema,
    attached: z.array(z.never()),
  }),
  z.strictObject({
    ...base,
    tool: z.literal('backoffice'),
    kind: z.literal('note'),
    payload: NoteSchema,
    attached: z.array(z.never()),
  }),
]);
export type Arrival = z.infer<typeof ArrivalSchema>;

export const ScenarioSchema = z.strictObject({
  id: ScenarioIdSchema,
  name: z.string().min(1),
  size: z.number().int().positive(),
  nominalStart: IsoDateTimeSchema,
  playDurationSec: z.number().int().positive(),
  description: z.string().min(1),
  arrivals: uniqueIds(ArrivalSchema).min(1),
});
export type Scenario = z.infer<typeof ScenarioSchema>;

export const ScenariosSchema = uniqueIds(ScenarioSchema);

/** The three scenarios (petit, moyen, classique), validated. */
export const scenarios: Scenario[] = ScenariosSchema.parse(scenariosJson);

/** A scenario by id (`S1`, `S2`, `S3`). */
export function scenario(id: string): Scenario {
  const found = scenarios.find((s) => s.id === id);
  if (!found) throw new Error(`scénario inconnu : ${id}`);
  return found;
}

/** The text an agent reads in an arrival (with the originals attached to a forward). */
export function arrivalText(arrival: Arrival): string {
  switch (arrival.kind) {
    case 'ticket':
      return arrival.payload.messages[0]?.body ?? '';
    case 'email':
      return [arrival.payload.body, ...arrival.attached.map((m) => m.body)].join('\n\n');
    case 'comment':
    case 'mention':
    case 'note':
      return arrival.payload.text;
    case 'nps':
      return arrival.payload.comment;
    case 'form':
      return String(arrival.payload.answers.description ?? arrival.payload.answers.comment ?? '');
  }
}
