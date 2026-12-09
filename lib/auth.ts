import "server-only";
import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { cookies } from "next/headers";
import { readJSON, writeJSON } from "./storage";

const scrypt = promisify(scryptCb) as (pw: string, salt: string, len: number) => Promise<Buffer>;

export const COOKIE = "hv_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export type User = { id: string; email: string; salt: string; hash: string; createdAt: string };

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set");
  return "dev-only-secret-dev-only-secret-dev-only";
}

export const normEmail = (e: string) => String(e || "").trim().toLowerCase();
const userKey = (email: string) => `users/${createHash("sha256").update(normEmail(email)).digest("hex")}.json`;

export async function findUser(email: string) {
  return readJSON<User>(userKey(email));
}

export async function createUser(email: string, password: string): Promise<User> {
  const salt = randomBytes(16).toString("hex");
  const hash = (await scrypt(password, salt, 64)).toString("hex");
  const user: User = { id: randomBytes(12).toString("hex"), email: normEmail(email), salt, hash, createdAt: new Date().toISOString() };
  await writeJSON(userKey(email), user);
  return user;
}

export async function checkPassword(user: User, password: string) {
  const h = await scrypt(password, user.salt, 64);
  const stored = Buffer.from(user.hash, "hex");
  return stored.length === h.length && timingSafeEqual(stored, h);
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function makeToken(user: User) {
  const payload = Buffer.from(JSON.stringify({ uid: user.id, email: user.email, exp: Date.now() + MAX_AGE * 1000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export async function setSession(user: User) {
  const jar = await cookies();
  jar.set(COOKIE, makeToken(user), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<{ uid: string; email: string } | null> {
  const jar = await cookies();
  const tok = jar.get(COOKIE)?.value;
  if (!tok) return null;
  const [payload, sig] = tok.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!p.uid || typeof p.exp !== "number" || p.exp < Date.now()) return null;
    return { uid: String(p.uid), email: String(p.email || "") };
  } catch {
    return null;
  }
}
