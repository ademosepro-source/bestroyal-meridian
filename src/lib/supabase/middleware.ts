import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { ROLE_ACCESS, isRole } from "@/lib/auth/roles";
import { RESULTS_SESSION_COOKIE, verifyResultsToken } from "@/lib/auth/results-session";

// Routes a /results access-code guest (no Supabase session at all) may also
// reach, each re-checked for ownership by the page itself — this only lets
// the request past the "no user, bounce to /login" rule below.
const GUEST_ACCESSIBLE_PREFIXES = ["/dashboard/report-cards/", "/dashboard/receipts/"];

async function hasValidGuestSession(request: NextRequest) {
  const session = await verifyResultsToken(request.cookies.get(RESULTS_SESSION_COOKIE)?.value);
  return session !== null;
}

/**
 * Refreshes the Supabase auth session on every request and enforces
 * role-based access to /dashboard/* routes before any page code runs.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  // Supabase hasn't been configured yet (see docs/SETUP.md) — let the public
  // site render, but there is no session to refresh or role to check.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return supabaseResponse;
  }

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isDashboardRoute = pathname.startsWith("/dashboard");

  if (isDashboardRoute) {
    if (!user) {
      const isGuestAccessible = GUEST_ACCESSIBLE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
      if (isGuestAccessible && (await hasValidGuestSession(request))) {
        return supabaseResponse;
      }

      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }

    if (user.app_metadata?.must_change_password && pathname !== "/dashboard/change-password") {
      return NextResponse.redirect(new URL("/dashboard/change-password", request.url));
    }

    const role = user.app_metadata?.role as string | undefined;
    // Longest matching prefix wins, so a specific sub-path (e.g.
    // "/dashboard/admin/fees") overrides the bare "/dashboard/admin" entry.
    const matchedSection = Object.keys(ROLE_ACCESS)
      .filter((section) => pathname.startsWith(section))
      .sort((a, b) => b.length - a.length)[0];

    if (matchedSection && (!isRole(role) || !ROLE_ACCESS[matchedSection].includes(role))) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  }

  return supabaseResponse;
}
