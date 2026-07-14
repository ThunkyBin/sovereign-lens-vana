import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { env, isProduction } from "@/lib/env";

const SESSION_COOKIE = isProduction ? "__Host-sl_session" : "sl_session";
const key = new TextEncoder().encode(env.SESSION_SECRET);
const claimsSchema = z.object({ userId: z.string().min(8).max(128), demo: z.boolean().optional() });

export type AppSession = z.infer<typeof claimsSchema>;

export async function issueSession(session: AppSession) {
  const token = await new SignJWT(session)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setIssuer("sovereign-lens")
    .setAudience("sovereign-lens-web")
    .setExpirationTime("24h")
    .sign(key);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export async function readSession(): Promise<AppSession | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const verified = await jwtVerify(token, key, { algorithms: ["HS256"], issuer: "sovereign-lens", audience: "sovereign-lens-web" });
    return claimsSchema.parse(verified.payload);
  } catch {
    return null;
  }
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
