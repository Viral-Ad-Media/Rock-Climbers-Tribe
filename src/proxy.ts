import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { matchRedirect, normalizeSource, type RedirectRule } from "@/lib/redirects";

/**
 * Serves the redirects managed in Admin > Rank Math SEO > Redirections.
 * Rules are read from the database and cached for 30 seconds per server instance,
 * so changes go live within half a minute without a redeploy.
 */
const TTL = 30_000;
let cache: { rules: RedirectRule[]; at: number } | null = null;
let loading: Promise<RedirectRule[]> | null = null;

async function rules(): Promise<RedirectRule[]> {
  if (cache && Date.now() - cache.at < TTL) return cache.rules;
  const r = schema.redirect;
  loading ??= db
    .select({ source: r.source, destination: r.destination, type: r.type, matchType: r.matchType, enabled: r.enabled })
    .from(r)
    .where(eq(r.enabled, true))
    .then((rows) => {
      cache = { rules: rows, at: Date.now() };
      return rows;
    })
    .catch((err) => {
      console.warn("Could not load redirects:", err);
      return cache?.rules ?? [];
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname, search } = request.nextUrl;
  const hit = matchRedirect(await rules(), pathname);
  if (!hit) return NextResponse.next();

  event.waitUntil(
    db
      .update(schema.redirect)
      .set({ hits: sql`${schema.redirect.hits} + 1`, lastHitAt: new Date() })
      .where(eq(schema.redirect.source, hit.rule.source))
      .then(() => undefined)
      .catch(() => undefined),
  );

  if (!hit.location) {
    return new NextResponse(hit.rule.type === 451 ? "Unavailable For Legal Reasons" : "Gone", {
      status: hit.rule.type,
      headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" },
    });
  }
  const target = new URL(hit.location, request.url);
  // Never redirect a page to itself
  if (target.origin === request.nextUrl.origin && normalizeSource(target.pathname) === normalizeSource(pathname)) return NextResponse.next();
  if (!target.search && search) target.search = search;
  return NextResponse.redirect(target, hit.rule.type);
}

export const config = {
  matcher: ["/((?!_next/|api/|admin/|admin$|media/|wp-content/|go/|brand/|favicon\\.ico|icon\\.svg|apple-icon\\.png|manifest\\.webmanifest|robots\\.txt|sitemap\\.xml).*)"],
};
