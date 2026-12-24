import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "daily_session";
export const SESSION_DAYS = 180;

function secret(): Uint8Array | null {
  const value = process.env.DAILY_SESSION_SECRET;
  if (!value || value.length < 32) return null;
  return new TextEncoder().encode(value);
}

export function authConfigured(): boolean {
  return secret() !== null && !!process.env.DAILY_PASSWORD_HASH;
}

export async function createSessionToken(lifetime = `${SESSION_DAYS}d`): Promise<string> {
  const key = secret();
  if (!key) throw new Error("DAILY_SESSION_SECRET manquant ou trop court (32 caractères minimum)");
  return new SignJWT({ role: "owner" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("owner")
    .setIssuer("daily")
    .setIssuedAt()
    .setExpirationTime(lifetime)
    .sign(key);
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  const key = secret();
  if (!key || !token) return false;
  try {
    const { payload } = await jwtVerify(token, key, { issuer: "daily", algorithms: ["HS256"] });
    return payload.sub === "owner";
  } catch {
    return false;
  }
}

export function sessionCookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: SESSION_DAYS * 86400 };
}
