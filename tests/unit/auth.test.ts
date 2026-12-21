import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { clientIp, rateLimit, resetRateLimit } from "@/lib/auth/ratelimit";
import { SESSION_COOKIE, SESSION_DAYS, authConfigured, createSessionToken, sessionCookieOptions, verifySessionToken } from "@/lib/auth/session";

const SECRET = "secret-de-test-".repeat(4); // 60 caractères, propre aux tests
const PHRASE = "Tulipe verte sur la colline 42"; // valeur de test, sans rapport avec un vrai mot de passe

describe("mot de passe", () => {
  it("produit une empreinte scrypt lisible dans un .env, sans le mot de passe en clair", async () => {
    const hash = await hashPassword(PHRASE);
    expect(hash).toMatch(/^scrypt\.16384\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{86}$/);
    expect(hash).not.toContain(PHRASE);
    expect(hash).not.toMatch(/[$\s"'#=]/);
  });

  it("vérifie le bon mot de passe et refuse les autres", async () => {
    const hash = await hashPassword(PHRASE);
    expect(await verifyPassword(PHRASE, hash)).toBe(true);
    expect(await verifyPassword(`${PHRASE} `, hash)).toBe(false);
    expect(await verifyPassword(PHRASE.toLowerCase(), hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("utilise un sel aléatoire : deux empreintes du même mot de passe diffèrent", async () => {
    const [a, b] = await Promise.all([hashPassword(PHRASE), hashPassword(PHRASE)]);
    expect(a).not.toBe(b);
    expect(await verifyPassword(PHRASE, a)).toBe(true);
    expect(await verifyPassword(PHRASE, b)).toBe(true);
  });

  it("normalise l'Unicode (NFKC) : même mot de passe saisi sous deux formes", async () => {
    const hash = await hashPassword("caf\u00e9-du-matin-2026");
    expect(await verifyPassword("cafe\u0301-du-matin-2026", hash)).toBe(true);
  });

  it("refuse une empreinte absente, vide, tronquée ou d'un autre format sans lever d'erreur", async () => {
    const hash = await hashPassword(PHRASE);
    const [scheme, n, salt, key] = hash.split(".");
    expect(await verifyPassword(PHRASE, undefined)).toBe(false);
    expect(await verifyPassword(PHRASE, "")).toBe(false);
    expect(await verifyPassword(PHRASE, PHRASE)).toBe(false);
    expect(await verifyPassword(PHRASE, `bcrypt.${n}.${salt}.${key}`)).toBe(false);
    expect(await verifyPassword(PHRASE, `${scheme}.${n}.${salt}`)).toBe(false);
    expect(await verifyPassword(PHRASE, `${scheme}.${n}.${salt}.${key.slice(0, 40)}`)).toBe(false);
    expect(await verifyPassword(PHRASE, `${scheme}.abc.${salt}.${key}`)).toBe(false);
    expect(await verifyPassword(PHRASE, `${scheme}.3.${salt}.${key}`)).toBe(false);
    expect(await verifyPassword(PHRASE, `${scheme}.${n}.${salt}.${key.slice(0, -2)}AA`)).toBe(false);
  });
});

describe("jeton de session", () => {
  beforeEach(() => {
    process.env.DAILY_SESSION_SECRET = SECRET;
  });
  afterEach(() => {
    vi.useRealTimers();
    delete process.env.DAILY_SESSION_SECRET;
    delete process.env.DAILY_PASSWORD_HASH;
  });

  it("accepte un jeton qu'il vient d'émettre", async () => {
    const token = await createSessionToken();
    expect(token.split(".")).toHaveLength(3);
    expect(await verifySessionToken(token)).toBe(true);
  });

  it("refuse un jeton absent ou vide", async () => {
    expect(await verifySessionToken(undefined)).toBe(false);
    expect(await verifySessionToken("")).toBe(false);
    expect(await verifySessionToken("pas-un-jeton")).toBe(false);
  });

  it("refuse un jeton altéré (signature, contenu ou en-tête)", async () => {
    const token = await createSessionToken();
    const [header, payload, signature] = token.split(".");
    const flip = (s: string) => (s[5] === "A" ? `${s.slice(0, 5)}B${s.slice(6)}` : `${s.slice(0, 5)}A${s.slice(6)}`);
    expect(await verifySessionToken(`${header}.${payload}.${flip(signature)}`)).toBe(false);
    expect(await verifySessionToken(`${header}.${flip(payload)}.${signature}`)).toBe(false);
    const forgedPayload = Buffer.from(JSON.stringify({ role: "owner", sub: "owner", iss: "daily", exp: 4102444800 })).toString("base64url");
    expect(await verifySessionToken(`${header}.${forgedPayload}.${signature}`)).toBe(false);
    const noneHeader = Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url");
    expect(await verifySessionToken(`${noneHeader}.${payload}.`)).toBe(false);
  });

  it("refuse un jeton signé avec un autre secret, un autre émetteur ou un autre sujet", async () => {
    const key = new TextEncoder().encode(SECRET);
    const sign = (sub: string, iss: string, k: Uint8Array = key) => new SignJWT({ role: "owner" }).setProtectedHeader({ alg: "HS256" }).setSubject(sub).setIssuer(iss).setIssuedAt().setExpirationTime("1d").sign(k);
    expect(await verifySessionToken(await sign("owner", "daily"))).toBe(true);
    expect(await verifySessionToken(await sign("owner", "daily", new TextEncoder().encode("autre-secret-".repeat(4))))).toBe(false);
    expect(await verifySessionToken(await sign("owner", "autre-site"))).toBe(false);
    expect(await verifySessionToken(await sign("visiteur", "daily"))).toBe(false);
  });

  it("refuse tout quand le secret est absent ou trop court (moins de 32 caractères)", async () => {
    const token = await createSessionToken();
    for (const value of [undefined, "", "trop-court", "x".repeat(31)]) {
      if (value === undefined) delete process.env.DAILY_SESSION_SECRET;
      else process.env.DAILY_SESSION_SECRET = value;
      expect(await verifySessionToken(token)).toBe(false);
      await expect(createSessionToken()).rejects.toThrow(/DAILY_SESSION_SECRET manquant ou trop court/);
      process.env.DAILY_PASSWORD_HASH = "scrypt.x.y.z";
      expect(authConfigured()).toBe(false);
    }
    process.env.DAILY_SESSION_SECRET = "x".repeat(32);
    expect(await verifySessionToken(await createSessionToken())).toBe(true);
  });

  it("expire au bout de 180 jours", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-21T09:00:00+01:00"));
    const token = await createSessionToken();
    vi.setSystemTime(new Date(Date.now() + (SESSION_DAYS - 1) * 86_400_000));
    expect(await verifySessionToken(token)).toBe(true);
    vi.setSystemTime(new Date(Date.now() + 2 * 86_400_000));
    expect(await verifySessionToken(token)).toBe(false);
  });

  it("authConfigured exige le secret et l'empreinte du mot de passe", () => {
    expect(authConfigured()).toBe(false);
    process.env.DAILY_PASSWORD_HASH = "scrypt.16384.sel.empreinte";
    expect(authConfigured()).toBe(true);
  });

  it("pose un cookie HttpOnly, SameSite=Lax, limité à 180 jours", () => {
    expect(SESSION_COOKIE).toBe("daily_session");
    expect(sessionCookieOptions()).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 180 * 86400 });
  });
});

describe("limiteur de débit", () => {
  let n = 0;
  const key = () => `test:${Date.now()}:${n++}`;

  it("autorise N appels puis bloque en indiquant le délai d'attente", () => {
    const k = key();
    const t0 = 1_000_000;
    for (let i = 0; i < 5; i++) expect(rateLimit(k, 5, 60_000, t0 + i)).toEqual({ allowed: true, retryAfter: 0 });
    expect(rateLimit(k, 5, 60_000, t0 + 10_000)).toEqual({ allowed: false, retryAfter: 50 });
    expect(rateLimit(k, 5, 60_000, t0 + 59_999)).toEqual({ allowed: false, retryAfter: 1 });
  });

  it("se remet à zéro une fois la fenêtre écoulée", () => {
    const k = key();
    const t0 = 2_000_000;
    for (let i = 0; i < 4; i++) rateLimit(k, 3, 60_000, t0);
    expect(rateLimit(k, 3, 60_000, t0 + 1).allowed).toBe(false);
    expect(rateLimit(k, 3, 60_000, t0 + 60_000)).toEqual({ allowed: true, retryAfter: 0 });
    expect(rateLimit(k, 3, 60_000, t0 + 60_001).allowed).toBe(true);
    expect(rateLimit(k, 3, 60_000, t0 + 60_002).allowed).toBe(true);
    expect(rateLimit(k, 3, 60_000, t0 + 60_003).allowed).toBe(false);
  });

  it("les tentatives bloquées ne prolongent pas le blocage (fenêtre fixe)", () => {
    const k = key();
    const t0 = 3_000_000;
    for (let i = 0; i < 50; i++) rateLimit(k, 2, 60_000, t0 + i * 1000);
    expect(rateLimit(k, 2, 60_000, t0 + 60_000).allowed).toBe(true);
  });

  it("compte chaque clé séparément et resetRateLimit libère une clé", () => {
    const a = key();
    const b = key();
    rateLimit(a, 1, 60_000, 0);
    expect(rateLimit(a, 1, 60_000, 1).allowed).toBe(false);
    expect(rateLimit(b, 1, 60_000, 1).allowed).toBe(true);
    resetRateLimit(a);
    expect(rateLimit(a, 1, 60_000, 2).allowed).toBe(true);
  });

  it("une limite à zéro bloque dès le deuxième appel de la fenêtre", () => {
    const k = key();
    expect(rateLimit(k, 0, 60_000, 0).allowed).toBe(true);
    expect(rateLimit(k, 0, 60_000, 1).allowed).toBe(false);
  });

  it("clientIp lit l'adresse fournie par le proxy", () => {
    expect(clientIp(new Headers({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-forwarded-for": " 198.51.100.1 , 10.0.0.1" }))).toBe("198.51.100.1");
    expect(clientIp(new Headers())).toBe("local");
  });
});
