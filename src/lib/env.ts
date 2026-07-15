import { z } from "zod";

const envSchema = z.object({
  APP_URL: z.string().url().default("http://localhost:3000"),
  SESSION_SECRET: z.string().min(32).default("local-development-secret-change-before-production"),
  USER_ID_PEPPER: z.string().min(16).default("local-user-pepper-change-me"),
  DATABASE_URL: z.string().url().optional(),
  CRON_SECRET: z.string().min(32).optional(),
  VANA_APP_PRIVATE_KEY: z.string().regex(/^0x[0-9a-fA-F]{64}$/).optional(),
  CREATOR_WALLET_ADDRESS: z.string().regex(/^0x[0-9a-fA-F]{40}$/).default("0x078C759c7ca71F9b402f6A8344a03100341fA188"),
  VANA_ENV: z.enum(["dev", "prod"]).default("dev"),
  VANA_NETWORK: z.enum(["moksha", "mainnet"]).default("moksha"),
  OPENAI_API_KEY: z.string().min(20).optional(),
  OPENAI_MODEL: z.string().default("gpt-5.6-luna"),
  ALLOW_DEMO_MODE: z.enum(["true", "false"]).default("true"),
  FIXTURE_MODE: z.enum(["true", "false"]).default("false"),
  MAINNET_CANARY: z.enum(["true", "false"]).default("false"),
  CANARY_USER_ID: z.string().optional(),
  RESULT_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  DAILY_READ_LIMIT: z.coerce.number().int().positive().default(100),
});

export const env = envSchema.parse({
  APP_URL: process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL,
  SESSION_SECRET: process.env.SESSION_SECRET,
  USER_ID_PEPPER: process.env.USER_ID_PEPPER,
  DATABASE_URL: process.env.DATABASE_URL,
  CRON_SECRET: process.env.CRON_SECRET,
  VANA_APP_PRIVATE_KEY: process.env.VANA_APP_PRIVATE_KEY,
  CREATOR_WALLET_ADDRESS: process.env.CREATOR_WALLET_ADDRESS,
  VANA_ENV: process.env.VANA_ENV,
  VANA_NETWORK: process.env.VANA_NETWORK,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  OPENAI_MODEL: process.env.OPENAI_MODEL,
  ALLOW_DEMO_MODE: process.env.ALLOW_DEMO_MODE,
  FIXTURE_MODE: process.env.FIXTURE_MODE,
  MAINNET_CANARY: process.env.MAINNET_CANARY,
  CANARY_USER_ID: process.env.CANARY_USER_ID,
  RESULT_TTL_HOURS: process.env.RESULT_TTL_HOURS,
  DAILY_READ_LIMIT: process.env.DAILY_READ_LIMIT,
});

export const isProduction = process.env.NODE_ENV === "production";
export const fixtureMode = !isProduction && (env.FIXTURE_MODE === "true" || !env.VANA_APP_PRIVATE_KEY);

export function runtimeConfigurationErrors(requireVana = false) {
  const errors: string[] = [];
  if (isProduction) {
    if (env.FIXTURE_MODE === "true") errors.push("FIXTURE_MODE_PRODUCTION");
    if (env.SESSION_SECRET === "local-development-secret-change-before-production") errors.push("SESSION_SECRET");
    if (env.USER_ID_PEPPER === "local-user-pepper-change-me") errors.push("USER_ID_PEPPER");
    if (!env.APP_URL.startsWith("https://")) errors.push("APP_URL_HTTPS");
    if (!fixtureMode && !env.DATABASE_URL) errors.push("DATABASE_URL");
    if (!fixtureMode && !env.CRON_SECRET) errors.push("CRON_SECRET");
    if (requireVana && !fixtureMode && !env.VANA_APP_PRIVATE_KEY) errors.push("VANA_APP_PRIVATE_KEY");
  }
  const validPair = (env.VANA_NETWORK === "moksha" && env.VANA_ENV === "dev") || (env.VANA_NETWORK === "mainnet" && env.VANA_ENV === "prod");
  if (!validPair) errors.push("VANA_NETWORK_ENV_PAIR");
  if (env.VANA_NETWORK === "mainnet" && env.MAINNET_CANARY !== "true") errors.push("MAINNET_CANARY");
  if (env.VANA_NETWORK === "mainnet" && !env.CANARY_USER_ID) errors.push("CANARY_USER_ID");
  return errors;
}

export function assertRuntimeConfiguration(requireVana = false) {
  const errors = runtimeConfigurationErrors(requireVana);
  if (errors.length) throw new Error(`Runtime configuration is incomplete: ${errors.join(", ")}`);
}
