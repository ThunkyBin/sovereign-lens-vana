import { date, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const accessRequests = pgTable(
  "access_requests",
  {
    sessionHash: text("session_hash").primaryKey(),
    userId: text("user_id").notNull(),
    source: text("source").notNull(),
    scopes: jsonb("scopes").$type<string[]>().notNull(),
    state: text("state").notNull().default("pending"),
    claimToken: text("claim_token"),
    grantCiphertext: text("grant_ciphertext"),
    result: jsonb("result"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    resultExpiresAt: timestamp("result_expires_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("access_requests_user_idx").on(table.userId)],
);

export const dailyReadBudget = pgTable("daily_read_budget", {
  day: date("day").primaryKey(),
  reserved: integer("reserved").notNull().default(0),
});

export const creatorProofs = pgTable("creator_proofs", {
  creatorAddress: text("creator_address").primaryKey(),
  message: text("message").notNull(),
  signature: text("signature").notNull(),
  appUrl: text("app_url").notNull(),
  repositoryUrl: text("repository_url").notNull(),
  builderAddress: text("builder_address").notNull(),
  network: text("network").notNull(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull().defaultNow(),
});
