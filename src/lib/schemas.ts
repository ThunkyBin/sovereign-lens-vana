import { z } from "zod";

/**
 * The normalized record is deliberately transient. It is useful while computing
 * aggregates, but must never be persisted or included in an export.
 */
export const NormalizedYouTubeEntrySchema = z.object({
  title: z.string().min(1).max(500),
  channel: z.string().min(1).max(200).nullable(),
  watchedAt: z.string().datetime({ offset: true }).nullable(),
});

export type NormalizedYouTubeEntry = z.infer<
  typeof NormalizedYouTubeEntrySchema
>;

export const TopicScoreSchema = z.object({
  topic: z.string().min(1).max(80),
  count: z.number().int().nonnegative(),
  score: z.number().min(0).max(100),
});

export const TrendPointSchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/),
  total: z.number().int().nonnegative(),
  topics: z.array(TopicScoreSchema),
});

export const LearningStepSchema = z.object({
  topic: z.string().min(1).max(80),
  level: z.enum(["explore", "deepen", "apply"]),
  action: z.string().min(1).max(240),
});

export const InterestPassportSchema = z.object({
  schemaVersion: z.literal("1.0"),
  generatedAt: z.string().datetime({ offset: true }),
  source: z.literal("youtube.watch_history"),
  sourceRange: z.object({
    from: z.string().datetime({ offset: true }).nullable(),
    to: z.string().datetime({ offset: true }).nullable(),
  }),
  sampleSize: z.number().int().nonnegative(),
  datedSampleSize: z.number().int().nonnegative(),
  topics: z.array(TopicScoreSchema),
  trends: z.array(TrendPointSchema),
  learningPath: z.array(LearningStepSchema),
  redactedTopics: z.array(z.string().min(1).max(80)).default([]),
});

export type InterestPassport = z.infer<typeof InterestPassportSchema>;

/** Public, privacy-safe wire format. It intentionally mirrors only aggregates. */
export const InterestPassportExportSchema = InterestPassportSchema.extend({
  exportVersion: z.literal("sovereign-lens/1"),
  privacy: z.object({
    containsRawHistory: z.literal(false),
    containsWalletAddress: z.literal(false),
  }),
});

export type InterestPassportExport = z.infer<
  typeof InterestPassportExportSchema
>;
