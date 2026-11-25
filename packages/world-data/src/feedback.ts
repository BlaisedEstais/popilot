/**
 * Customer feedback (all-in-one tool): in-app comments (the V1 comments, word for word), NPS
 * campaigns and answers (the V1 answers), forms and their answers, mentions on social networks and
 * review sites. The names of the platforms are generic on purpose (no brand is copied).
 * Changed by the demo (new comments, answers, mentions): copied by the Worker at the first access.
 */
import { z } from 'zod';
import commentsJson from '../data/feedback/comments.json' with { type: 'json' };
import formResponsesJson from '../data/feedback/form-responses.json' with { type: 'json' };
import formsJson from '../data/feedback/forms.json' with { type: 'json' };
import mentionsJson from '../data/feedback/mentions.json' with { type: 'json' };
import npsCampaignsJson from '../data/feedback/nps-campaigns.json' with { type: 'json' };
import npsResponsesJson from '../data/feedback/nps-responses.json' with { type: 'json' };
import platformsJson from '../data/feedback/platforms.json' with { type: 'json' };
import {
  AccountIdSchema,
  CommentIdSchema,
  ContactSchema,
  FormIdSchema,
  FormResponseIdSchema,
  IsoDateTimeSchema,
  MentionIdSchema,
  NpsCampaignIdSchema,
  NpsIdSchema,
  ProjectIdSchema,
  uniqueIds,
} from './common.ts';

/** A comment left with the « Votre avis » button of the web app or the mobile app. */
export const CommentSchema = z.strictObject({
  id: CommentIdSchema,
  createdAt: IsoDateTimeSchema,
  user: ContactSchema,
  accountId: AccountIdSchema,
  platform: z.enum(['web', 'android', 'ios']),
  /** The page of the app (`/projets/4402/gantt`, `app-android/taches`). */
  page: z.string().min(1),
  /** The project of the page, when the page is a project's (see the back-office projects). */
  projectId: ProjectIdSchema.nullable(),
  text: z.string().min(1),
  rating: z.number().int().min(1).max(5).nullable(),
  status: z.enum(['new', 'read', 'archived']),
});
export type Comment = z.infer<typeof CommentSchema>;

export const NpsCampaignSchema = z.strictObject({
  id: NpsCampaignIdSchema,
  name: z.string().min(1),
  sentAt: IsoDateTimeSchema,
  audience: z.string().min(1),
  sent: z.number().int().positive(),
  /** Every answer, with or without a comment (only the answers with a comment are listed). */
  answered: z.number().int().positive(),
  npsScore: z.number().int().min(-100).max(100),
});

export const NpsResponseSchema = z.strictObject({
  id: NpsIdSchema,
  campaignId: NpsCampaignIdSchema,
  submittedAt: IsoDateTimeSchema,
  accountId: AccountIdSchema,
  userEmail: z.email(),
  score: z.number().int().min(0).max(10),
  comment: z.string().min(1),
});
export type NpsResponse = z.infer<typeof NpsResponseSchema>;

export const FormFieldSchema = z.strictObject({
  key: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(['text', 'long_text', 'select', 'rating_1_5']),
  required: z.boolean(),
  options: z.array(z.string().min(1)).optional(),
});

export const FormSchema = z.strictObject({
  id: FormIdSchema,
  name: z.string().min(1),
  placement: z.string().min(1),
  createdAt: IsoDateTimeSchema,
  status: z.enum(['open', 'closed']),
  fields: z.array(FormFieldSchema).min(1),
});

export const FormResponseSchema = z.strictObject({
  id: FormResponseIdSchema,
  formId: FormIdSchema,
  submittedAt: IsoDateTimeSchema,
  user: ContactSchema,
  accountId: AccountIdSchema,
  /** Field key → answer. */
  answers: z.record(z.string(), z.union([z.string(), z.number()])),
});
export type FormResponse = z.infer<typeof FormResponseSchema>;

export const PlatformSchema = z.strictObject({
  id: z.enum(['reseau-pro', 'microblog', 'forum', 'avis']),
  name: z.string().min(1),
});

/** A public mention: the tool does not know the account; matching it is POpilot's job. */
export const MentionSchema = z.strictObject({
  id: MentionIdSchema,
  platform: z.enum(['reseau-pro', 'microblog', 'forum', 'avis']),
  publishedAt: IsoDateTimeSchema,
  author: z.strictObject({
    name: z.string().min(1),
    handle: z.string().min(1).nullable(),
    headline: z.string().min(1).nullable(),
  }),
  url: z.url(),
  title: z.string().min(1).nullable(),
  /** Stars of a review (1 to 5). */
  rating: z.number().int().min(1).max(5).nullable(),
  text: z.string().min(1),
  engagement: z.strictObject({
    reactions: z.number().int().min(0),
    replies: z.number().int().min(0),
    shares: z.number().int().min(0),
  }),
});
export type Mention = z.infer<typeof MentionSchema>;

export const FeedbackSchema = z.strictObject({
  comments: uniqueIds(CommentSchema),
  npsCampaigns: uniqueIds(NpsCampaignSchema),
  npsResponses: uniqueIds(NpsResponseSchema),
  forms: uniqueIds(FormSchema),
  formResponses: uniqueIds(FormResponseSchema),
  platforms: uniqueIds(PlatformSchema),
  mentions: uniqueIds(MentionSchema),
});
export type Feedback = z.infer<typeof FeedbackSchema>;

/** The feedback tool « avant », validated. */
export const feedback: Feedback = FeedbackSchema.parse({
  comments: commentsJson,
  npsCampaigns: npsCampaignsJson,
  npsResponses: npsResponsesJson,
  forms: formsJson,
  formResponses: formResponsesJson,
  platforms: platformsJson,
  mentions: mentionsJson,
});

/** The text of a form answer that carries the request (its description, or its comment). */
export function formResponseText(response: FormResponse): string {
  const value = response.answers.description ?? response.answers.comment ?? '';
  return String(value);
}
