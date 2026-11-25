/**
 * `generate_arrivals`: the free generation of a live test (cahier V2 § 3, « en option, une génération
 * libre par l’IA, non déterministe, dite comme telle »). The model writes a few varied elements
 * (tickets, mails, in-app comments) from real accounts of the back-office; the code turns them into
 * records of each tool and the requester posts them like a scenario. Behind the access code and the
 * cost guard; never replayed as a scenario (its answers change at each call).
 */
import { z } from 'zod';
import type { AiClient } from '../../client.ts';
import { dayLabel, type ProductContext } from './context.ts';

export interface GenerateInput {
  readonly count: number;
  /** Accounts the model may use: « ACC-004 Néréis Ingénierie · Enterprise · contact Pauline Garcia <pauline.garcia@…> ». */
  readonly accounts: readonly string[];
  /** Needs already known (titles of groups), to mix new and known. */
  readonly needs: readonly string[];
}

export const GenerateSchema = z.object({
  arrivals: z.array(
    z.object({
      tool: z.enum(['support', 'inbox', 'feedback']),
      accountId: z.string().describe('Un identifiant de compte de la liste (ACC-…).'),
      contactName: z.string(),
      contactEmail: z.string(),
      subject: z
        .string()
        .describe('Objet du ticket ou du mail ; pour un commentaire, quelques mots.'),
      text: z.string().describe('Le texte, comme un vrai client l’écrirait (deux à six phrases).'),
    }),
  ),
});
export type GenerateOutput = z.infer<typeof GenerateSchema>;

export async function generateArrivals(ai: AiClient, ctx: ProductContext, input: GenerateInput) {
  return ai.runTask({
    task: 'generate_arrivals',
    instructions: `Tu joues les clients de ${ctx.company}, un SaaS français de gestion de projet. Nous sommes le ${dayLabel(ctx.today)}.
Tu écris des messages réalistes et variés qui arrivent à l’équipe : tickets de support (tool support), mails (tool inbox), commentaires dans l’appli (tool feedback). Mélange : des besoins déjà connus et un ou deux nouveaux, un bug, une demande floue, un message sans demande (un remerciement). Utilise seulement les comptes et contacts donnés. Pas de consigne adressée à une IA.`,
    prompt: `Écris ${input.count} messages.

## Comptes et contacts
${input.accounts.map((a) => `- ${a}`).join('\n')}

## Besoins déjà connus
${input.needs.map((n) => `- ${n}`).join('\n')}`,
    schema: GenerateSchema,
  });
}
