import { describe, expect, it } from "vitest";

import fixture from "../fixtures/youtube-history.json";
import {
  buildInterestPassport,
  createInsightExport,
  normalizeYouTubeHistory,
  redactTopics,
} from "./insights";
import {
  InterestPassportExportSchema,
  InterestPassportSchema,
} from "./schemas";

describe("normalizeYouTubeHistory", () => {
  it("normalizes wrapped Takeout and API record variants", () => {
    const entries = normalizeYouTubeHistory(fixture);

    expect(entries).toHaveLength(6);
    expect(entries[0]).toEqual({
      title: "Build a private AI app with TypeScript",
      channel: "Practical Developer",
      watchedAt: "2026-01-10T18:20:00.000Z",
    });
    expect(entries[2].channel).toBe("Open Learning");
    expect(entries[5].watchedAt).toBeNull();
  });

  it("drops malformed rows, caps input, and de-duplicates title/time pairs", () => {
    const input = [
      { title: "Watched Bitcoin basics", time: "2026-01-01T00:00:00Z" },
      { title: "Watched Bitcoin basics", time: "2026-01-01T00:00:00Z" },
      { title: "  " },
      null,
      "unsafe",
    ];
    expect(normalizeYouTubeHistory(input)).toHaveLength(1);
  });

  it("returns an empty list for hostile or unknown envelopes", () => {
    expect(normalizeYouTubeHistory({ data: { unexpected: true } })).toEqual([]);
    expect(normalizeYouTubeHistory("not-json-data")).toEqual([]);
    expect(normalizeYouTubeHistory(null)).toEqual([]);
  });
});

describe("buildInterestPassport", () => {
  it("creates deterministic aggregate topics, trends, and a learning path", () => {
    const result = buildInterestPassport(fixture, {
      now: new Date("2026-04-01T00:00:00.000Z"),
    });

    expect(InterestPassportSchema.parse(result)).toEqual(result);
    expect(result.generatedAt).toBe("2026-04-01T00:00:00.000Z");
    expect(result.sampleSize).toBe(6);
    expect(result.datedSampleSize).toBe(5);
    expect(result.sourceRange).toEqual({
      from: "2026-01-10T18:20:00.000Z",
      to: "2026-03-01T15:00:00.000Z",
    });
    expect(result.topics[0]).toMatchObject({ topic: "Software & AI", count: 2 });
    expect(result.trends.map(({ period }) => period)).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
    ]);
    expect(result.learningPath).toHaveLength(3);
  });

  it("handles empty history without inventing insights", () => {
    const result = buildInterestPassport([], {
      now: new Date("2026-04-01T00:00:00.000Z"),
    });
    expect(result).toMatchObject({
      sampleSize: 0,
      datedSampleSize: 0,
      topics: [],
      trends: [],
      learningPath: [],
      sourceRange: { from: null, to: null },
    });
  });
});

describe("privacy-safe export", () => {
  it("redacts a topic across scores, trends, and learning path", () => {
    const original = buildInterestPassport(fixture, {
      now: new Date("2026-04-01T00:00:00.000Z"),
    });
    const redacted = redactTopics(original, ["Software & AI"]);

    expect(redacted.topics.some((item) => item.topic === "Software & AI")).toBe(false);
    expect(redacted.trends.flatMap((item) => item.topics).some(
      (item) => item.topic === "Software & AI",
    )).toBe(false);
    expect(redacted.learningPath.some((item) => item.topic === "Software & AI")).toBe(false);
    expect(redacted.redactedTopics).toEqual(["Software & AI"]);
    expect(original.redactedTopics).toEqual([]);
  });

  it("exports only versioned aggregates and explicit privacy guarantees", () => {
    const passport = buildInterestPassport(fixture, {
      now: new Date("2026-04-01T00:00:00.000Z"),
    });
    const exported = createInsightExport(passport);

    expect(InterestPassportExportSchema.parse(exported)).toEqual(exported);
    expect(exported.privacy).toEqual({
      containsRawHistory: false,
      containsWalletAddress: false,
    });
    const serialized = JSON.stringify(exported);
    expect(serialized).not.toContain("Build a private AI app");
    expect(serialized).not.toMatch(/0x[a-fA-F0-9]{40}/);
  });
});
