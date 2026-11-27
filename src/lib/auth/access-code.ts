const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no O/0 or I/1 — easy to misread when handwritten

/** A random, printable code for a pupil's end-of-term results access. */
export function generateAccessCode(): string {
  let raw = "";
  for (let i = 0; i < 10; i++) {
    raw += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return `${raw.slice(0, 5)}-${raw.slice(5)}`;
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** SHA-256 of the normalized code — only the hash is ever stored. */
export async function hashAccessCode(code: string): Promise<string> {
  const data = new TextEncoder().encode(normalizeCode(code));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
