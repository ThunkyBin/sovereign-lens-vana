import { z } from "zod";

import {
  InterestPassportExportSchema,
  InterestPassportSchema,
  NormalizedYouTubeEntrySchema,
  type InterestPassport,
  type InterestPassportExport,
  type NormalizedYouTubeEntry,
} from "./schemas";

const RawRecordSchema = z
  .object({
    title: z.unknown().optional(),
    name: z.unknown().optional(),
    videoTitle: z.unknown().optional(),
    channel: z.unknown().optional(),
    channelTitle: z.unknown().optional(),
    author: z.unknown().optional(),
    subtitles: z.unknown().optional(),
    time: z.unknown().optional(),
    timestamp: z.unknown().optional(),
    watchedAt: z.unknown().optional(),
    watched_at: z.unknown().optional(),
    date: z.unknown().optional(),
    publishedAt: z.unknown().optional(),
    snippet: z.unknown().optional(),
  })
  .passthrough();

type TopicDefinition = { topic: string; keywords: readonly string[] };

const TOPICS: readonly TopicDefinition[] = [
  {
    topic: "Software & AI",
    keywords: [
      "ai", "artificial intelligence", "machine learning", "chatgpt", "openai",
      "llm", "coding", "programming", "developer", "javascript", "typescript",
      "python", "react", "next.js", "yapay zeka", "yazılım", "kodlama",
    ],
  },
  {
    topic: "Web3 & Finance",
    keywords: [
      "web3", "crypto", "bitcoin", "ethereum", "blockchain", "airdrop", "defi",
      "wallet", "token", "trading", "investing", "finance", "kripto", "borsa",
      "yatırım", "cüzdan",
    ],
  },
  {
    topic: "Science & Technology",
    keywords: [
      "science", "physics", "space", "nasa", "biology", "chemistry", "quantum",
      "engineering", "technology", "bilim", "fizik", "uzay", "mühendislik",
    ],
  },
  {
    topic: "Business & Career",
    keywords: [
      "business", "startup", "entrepreneur", "marketing", "productivity", "career",
      "leadership", "management", "iş", "girişim", "kariyer", "pazarlama", "verimlilik",
    ],
  },
  {
    topic: "Health & Fitness",
    keywords: [
      "health", "fitness", "workout", "gym", "nutrition", "sleep", "running",
      "meditation", "sağlık", "spor", "antrenman", "beslenme", "uyku",
    ],
  },
  {
    topic: "Arts & Culture",
    keywords: [
      "art", "music", "film", "movie", "cinema", "design", "photography",
      "history", "culture", "sanat", "müzik", "sinema", "tasarım", "tarih", "kültür",
    ],
  },
  {
    topic: "Gaming",
    keywords: [
      "game", "gaming", "gameplay", "playstation", "xbox", "nintendo", "steam",
      "oyun", "oyuncu",
    ],
  },
  {
    topic: "Education & Languages",
    keywords: [
      "learn", "course", "tutorial", "lesson", "language", "english", "education",
      "öğren", "eğitim", "ders", "kurs", "ingilizce", "dil",
    ],
  },
] as const;

const WRAPPER_KEYS = [
  "history",
  "items",
  "records",
  "activities",
  "entries",
  "youtubeHistory",
  "youtube_history",
  "youtubeWatchHistory",
  "youtube_watch_history",
] as const;

function stringValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > 0 ? clean : null;
}
function nestedString(value: unknown, keys: readonly string[]): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  for (const key of keys) {
    const found = stringValue(record[key]);
    if (found) return found;
  }
  return null;
}

function normalizeDate(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function unwrapRecords(input: unknown, depth = 0): unknown[] {
  if (depth > 5) return [];
  if (Array.isArray(input)) return input;
  if (!input || typeof input !== "object") return [];

  const object = input as Record<string, unknown>;
  for (const key of WRAPPER_KEYS) {
    if (key in object) {
      const found = unwrapRecords(object[key], depth + 1);
      if (found.length > 0 || Array.isArray(object[key])) return found;
    }
  }

  for (const key of ["data", "youtube", "result", "payload", "content"] as const) {
    if (key in object) {
      const found = unwrapRecords(object[key], depth + 1);
      if (found.length > 0) return found;
    }
  }

  return RawRecordSchema.safeParse(object).success ? [object] : [];
}

function normalizeRecord(value: unknown): NormalizedYouTubeEntry | null {
  const parsed = RawRecordSchema.safeParse(value);
  if (!parsed.success) return null;
  const row = parsed.data;
  const snippet = row.snippet && typeof row.snippet === "object"
    ? (row.snippet as Record<string, unknown>)
    : {};

  const rawTitle =
    stringValue(row.title) ??
    stringValue(row.videoTitle) ??
    stringValue(row.name) ??
    stringValue(snippet.title);
  if (!rawTitle) return null;

  const title = rawTitle
    .replace(/^watched\s+/i, "")
    .replace(/^izlendi:\s*/i, "")
    .trim();
  if (!title || title.toLowerCase() === "youtube") return null;

  const subtitles = Array.isArray(row.subtitles) ? row.subtitles[0] : row.subtitles;
  const channel =
    stringValue(row.channelTitle) ??
    stringValue(row.channel) ??
    nestedString(row.author, ["name", "title"]) ??
    nestedString(subtitles, ["name", "title"]) ??
    stringValue(snippet.channelTitle) ??
    null;

  const watchedAt = normalizeDate(
    row.watchedAt ??
      row.watched_at ??
      row.time ??
      row.timestamp ??
      row.date ??
      row.publishedAt ??
      snippet.publishedAt,
  );

  const result = NormalizedYouTubeEntrySchema.safeParse({ title, channel, watchedAt });
  return result.success ? result.data : null;
}

/** Accepts Google Takeout, Personal Server wrappers, API envelopes, or a raw array. */
export function normalizeYouTubeHistory(input: unknown): NormalizedYouTubeEntry[] {
  const seen = new Set<string>();
  const normalized: NormalizedYouTubeEntry[] = [];

  for (const value of unwrapRecords(input).slice(0, 50_000)) {
    const entry = normalizeRecord(value);
    if (!entry) continue;
    const fingerprint = `${entry.title.toLocaleLowerCase("en-US")}\u0000${entry.watchedAt ?? ""}`;
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    normalized.push(entry);
  }

  return normalized;
}

function includesKeyword(haystack: string, keyword: string): boolean {
  if (keyword.length <= 3 && /^[a-z0-9.]+$/i.test(keyword)) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(haystack);
  }
  return haystack.includes(keyword);
}

function classify(entry: NormalizedYouTubeEntry): string {
  const text = `${entry.title} ${entry.channel ?? ""}`.toLocaleLowerCase("en-US");
  let best: { topic: string; matches: number } | null = null;

  for (const definition of TOPICS) {
    const matches = definition.keywords.filter((keyword) =>
      includesKeyword(text, keyword),
    ).length;
    if (matches > 0 && (!best || matches > best.matches)) {
      best = { topic: definition.topic, matches };
    }
  }
  return best?.topic ?? "Other interests";
}

function scoreCounts(counts: Map<string, number>, total: number) {
  return [...counts.entries()]
    .map(([topic, count]) => ({
      topic,
      count,
      score: total === 0 ? 0 : Number(((count / total) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

function learningPath(topics: ReturnType<typeof scoreCounts>) {
  const levels = ["explore", "deepen", "apply"] as const;
  const actions = {
    explore: (topic: string) => `Choose one trustworthy introduction to ${topic} and note three questions.`,
    deepen: (topic: string) => `Compare two independent perspectives on ${topic} and summarize the trade-offs.`,
    apply: (topic: string) => `Build or practice one small project that applies your ${topic} knowledge.`,
  };

  return topics.slice(0, 3).map((item, index) => {
    const level = levels[index];
    return { topic: item.topic, level, action: actions[level](item.topic) };
  });
}

export type BuildInterestPassportOptions = { now?: Date };

/** Produces aggregate-only insights; normalized titles never enter the result. */
export function buildInterestPassport(
  input: unknown,
  options: BuildInterestPassportOptions = {},
): InterestPassport {
  const entries = normalizeYouTubeHistory(input);
  const topicCounts = new Map<string, number>();
  const monthly = new Map<string, Map<string, number>>();
  const dates: string[] = [];

  for (const entry of entries) {
    const topic = classify(entry);
    topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
    if (!entry.watchedAt) continue;
    dates.push(entry.watchedAt);
    const period = entry.watchedAt.slice(0, 7);
    const counts = monthly.get(period) ?? new Map<string, number>();
    counts.set(topic, (counts.get(topic) ?? 0) + 1);
    monthly.set(period, counts);
  }

  dates.sort();
  const topics = scoreCounts(topicCounts, entries.length);
  const trends = [...monthly.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, counts]) => {
      const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
      return { period, total, topics: scoreCounts(counts, total) };
    });

  return InterestPassportSchema.parse({
    schemaVersion: "1.0",
    generatedAt: (options.now ?? new Date()).toISOString(),
    source: "youtube.watch_history",
    sourceRange: {
      from: dates.at(0) ?? null,
      to: dates.at(-1) ?? null,
    },
    sampleSize: entries.length,
    datedSampleSize: dates.length,
    topics,
    trends,
    learningPath: learningPath(topics),
    redactedTopics: [],
  });
}

export function redactTopics(
  passport: InterestPassport,
  topicsToRemove: readonly string[],
): InterestPassport {
  const source = InterestPassportSchema.parse(passport);
  const removed = new Set(topicsToRemove.map((topic) => topic.trim()).filter(Boolean));
  const keptTopics = source.topics.filter(({ topic }) => !removed.has(topic));

  return InterestPassportSchema.parse({
    ...source,
    topics: keptTopics,
    trends: source.trends.map((trend) => ({
      ...trend,
      topics: trend.topics.filter(({ topic }) => !removed.has(topic)),
    })),
    learningPath: source.learningPath.filter(({ topic }) => !removed.has(topic)),
    redactedTopics: [...new Set([...source.redactedTopics, ...removed])].sort(),
  });
}

export function createInsightExport(
  passport: InterestPassport,
): InterestPassportExport {
  const safe = InterestPassportSchema.parse(passport);
  return InterestPassportExportSchema.parse({
    ...safe,
    exportVersion: "sovereign-lens/1",
    privacy: {
      containsRawHistory: false,
      containsWalletAddress: false,
    },
  });
}
