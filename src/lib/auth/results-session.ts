import { cookies } from "next/headers";

const COOKIE_NAME = "results_session";
const SESSION_MINUTES = 30;

async function hmacKey() {
  // A dedicated secret, not SUPABASE_SERVICE_ROLE_KEY — this is re-verified
  // on every /dashboard/report-cards and /dashboard/receipts request from
  // Edge Middleware, so it shouldn't be coupled to a secret that might be
  // restricted to the Node runtime or rotated for unrelated reasons.
  const secret = process.env.RESULTS_SESSION_SECRET;
  if (!secret) throw new Error("RESULTS_SESSION_SECRET is not set.");
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function sign(payload: string): Promise<string> {
  const key = await hmacKey();
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export type ResultsSession = { studentId: string; termId: string };

export const RESULTS_SESSION_COOKIE = COOKIE_NAME;

/** Signs and stores a short-lived guest session for one pupil's results bundle. */
export async function createResultsSession({ studentId, termId }: ResultsSession) {
  const expires = Date.now() + SESSION_MINUTES * 60_000;
  const payload = `${studentId}.${termId}.${expires}`;
  const signature = await sign(payload);
  const token = `${payload}.${signature}`;

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_MINUTES * 60,
    path: "/",
  });
}

/**
 * Verifies a raw results-session token value — no dependency on next/headers,
 * so this also works in middleware (Edge runtime), given the cookie's raw
 * value via `request.cookies`. Null if missing, tampered with, or expired.
 */
export async function verifyResultsToken(token: string | undefined): Promise<ResultsSession | null> {
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [studentId, termId, expiresRaw, signature] = parts;

  const payload = `${studentId}.${termId}.${expiresRaw}`;
  const expected = await sign(payload);
  if (expected !== signature) return null;

  const expires = Number(expiresRaw);
  if (!expires || Date.now() > expires) return null;

  return { studentId, termId };
}

/** Reads and verifies the guest session cookie — null if missing, tampered with, or expired. */
export async function getResultsSession(): Promise<ResultsSession | null> {
  const cookieStore = await cookies();
  return verifyResultsToken(cookieStore.get(COOKIE_NAME)?.value);
}

export async function clearResultsSession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}
