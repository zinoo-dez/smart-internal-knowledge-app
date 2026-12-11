import { z } from 'zod';

export const OkfItemSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  topic_my: z.string().optional(),
  content: z.string().min(1),
  content_my: z.string().optional(),
  tags: z.array(z.string()).default([]),
  question_variants: z.array(z.string()).default([]),
  allowed_roles: z.array(z.string()).default(['*']),
  requires_live_data: z.boolean().default(false),
  ui_route: z.string().optional(),
});

export type OkfItem = z.infer<typeof OkfItemSchema>;

export const OkfFaqSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  question_my: z.string().optional(),
  answer: z.string().min(1),
  answer_my: z.string().optional(),
  domain: z.string().min(1).default('general'),
  tags: z.array(z.string()).default([]),
  question_variants: z.array(z.string()).default([]),
  allowed_roles: z.array(z.string()).default(['*']),
  requires_live_data: z.boolean().default(false),
  ui_route: z.string().optional(),
});

export type OkfFaq = z.infer<typeof OkfFaqSchema>;

export const OkfKnowledgeAreaSchema = z.object({
  title: z.string().min(1),
  title_my: z.string().optional(),
  policies: z.array(OkfItemSchema).default([]),
  procedures: z.array(OkfItemSchema).default([]),
  sops: z.array(OkfItemSchema).default([]),
  tips: z.array(OkfItemSchema).default([]),
  advice: z.array(z.string()).default([]),
  advice_my: z.array(z.string()).default([]),
});

export type OkfKnowledgeArea = z.infer<typeof OkfKnowledgeAreaSchema>;

export const OkfDocumentSchema = z.object({
  okf_version: z.string().default('2.0'),
  domain: z.string().min(1),
  description: z.string().optional(),
  language: z.array(z.string()).default(['en', 'my']),
  last_updated: z.string().optional(),
  knowledge_areas: z.record(z.string(), OkfKnowledgeAreaSchema).default({}),
  faqs: z.array(OkfFaqSchema).default([]),
});

export type OkfDocument = z.infer<typeof OkfDocumentSchema>;

export const HybridAiTierSchema = z.enum(['okf', 'rag', 'agent', 'okf_fallback']);
export type HybridAiTier = z.infer<typeof HybridAiTierSchema>;

export const HybridAiSourceSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  ui_route: z.string().optional(),
});

export type HybridAiSource = z.infer<typeof HybridAiSourceSchema>;

export const PendingActionSchema = z.object({
  action_id: z.string().min(1),
  summary: z.string().min(1),
  args_preview: z.record(z.string(), z.unknown()),
  expires_at: z.string().min(1),
});

export type PendingActionPayload = z.infer<typeof PendingActionSchema>;

export const HybridAiMetaSchema = z.object({
  latency_ms: z.number().nonnegative(),
  tokens_used: z.number().nonnegative().nullable(),
});

export type HybridAiMeta = z.infer<typeof HybridAiMetaSchema>;

export const HybridAiEnvelopeSchema = z.object({
  tier: HybridAiTierSchema,
  message: z.string(),
  domain: z.string(),
  confidence: z.union([z.number().min(0).max(1), z.literal('okf_fallback')]),
  sources: z.array(HybridAiSourceSchema),
  pending_action: PendingActionSchema.optional(),
  meta: HybridAiMetaSchema,
});

export type HybridAiEnvelope = z.infer<typeof HybridAiEnvelopeSchema>;
