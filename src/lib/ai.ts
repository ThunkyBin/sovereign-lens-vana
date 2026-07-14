import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { env } from "@/lib/env";
import type { InterestPassport } from "@/lib/schemas";

const AiInsightSchema = z.object({
  summary: z.string().min(1).max(600),
  nextActions: z.array(z.string().min(1).max(180)).min(2).max(4),
  caveat: z.string().min(1).max(240),
});

export type AiInsight = z.infer<typeof AiInsightSchema>;

export async function createAiInsight(passport: InterestPassport, userId: string): Promise<AiInsight | null> {
  if (!env.OPENAI_API_KEY) return null;
  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  const aggregateOnly = {
    sourceRange: passport.sourceRange,
    sampleSize: passport.sampleSize,
    topics: passport.topics,
    trends: passport.trends,
  };
  const response = await client.responses.parse({
    model: env.OPENAI_MODEL,
    store: false,
    safety_identifier: userId,
    reasoning: { effort: "low" },
    input: [
      { role: "system", content: "You create concise, non-judgmental learning insights from aggregate topic counts. Never infer identity, health, politics, financial suitability, proof-of-human status, or airdrop eligibility. Do not claim the source data is complete." },
      { role: "user", content: `Create an actionable interest summary from these aggregate-only signals: ${JSON.stringify(aggregateOnly)}` },
    ],
    text: { format: zodTextFormat(AiInsightSchema, "interest_insight") },
  });
  return response.output_parsed;
}
