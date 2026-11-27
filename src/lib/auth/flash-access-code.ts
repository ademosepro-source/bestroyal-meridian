import { cookies } from "next/headers";

const COOKIE_NAME = "flash_access_code";

/** Stashes a just-generated results access code for one read, shown on the very next page load. */
export async function setFlashAccessCode(studentName: string, code: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, JSON.stringify({ studentName, code }), {
    httpOnly: true,
    maxAge: 60,
    path: "/dashboard",
  });
}

export async function getAndClearFlashAccessCode(): Promise<{ studentName: string; code: string } | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(COOKIE_NAME)?.value;
  if (!raw) return null;
  try {
    // Only legal to mutate cookies from a Server Action or the render a
    // redirect lands on; a plain re-render (e.g. a manual reload) can't,
    // so this is best-effort — the cookie's own short maxAge is the backstop.
    cookieStore.delete(COOKIE_NAME);
  } catch {
    // ignore — see above
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
