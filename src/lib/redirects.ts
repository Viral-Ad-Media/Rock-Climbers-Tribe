/**
 * Redirect matching shared by the proxy (src/proxy.ts) and the admin screen.
 * No server-only imports, so it can run anywhere.
 */

export type RedirectRule = {
  source: string;
  destination: string;
  type: number;
  matchType: string;
  enabled: boolean;
};

export const REDIRECT_TYPES: Record<number, string> = {
  301: "301 Permanent Move",
  302: "302 Temporary Move",
  307: "307 Temporary Redirect",
  410: "410 Content Deleted",
  451: "451 Unavailable For Legal Reasons",
};

/** Redirect rules that stay in next.config.ts because they are patterns, shown read-only in the admin */
export const BUILT_IN_REDIRECTS = [
  { source: "/YYYY/MM/DD/post-slug/", destination: "/post-slug/", note: "Old WordPress date permalinks" },
  { source: "/category/slug/", destination: "/slug/", note: "Old WordPress category URLs" },
  { source: "/feed/", destination: "/blog/", note: "RSS feed (temporary)" },
];

/** "/Old-Slug/" -> "old-slug", "https://site.com/a/b/?x=1" -> "a/b" */
export function normalizeSource(input: string) {
  let s = input.trim();
  try {
    if (/^https?:\/\//i.test(s)) s = new URL(s).pathname;
  } catch {}
  s = s.split(/[?#]/)[0];
  try {
    s = decodeURIComponent(s);
  } catch {}
  return s.replace(/^\/+|\/+$/g, "").toLowerCase();
}

/** Turns a stored destination into a URL path or absolute URL */
export function destinationUrl(dest: string) {
  const d = dest.trim();
  if (/^https?:\/\//i.test(d)) return d;
  if (d === "" || d === "/") return "/";
  const [path, rest = ""] = d.split(/(?=[?#])/);
  const clean = path.replace(/^\/+|\/+$/g, "");
  // Keep file-like paths ("/sitemap.xml") without a trailing slash
  return `/${clean}${/\.[a-z0-9]{2,5}$/i.test(clean) ? "" : "/"}${rest}`;
}

export function isValidRegex(source: string) {
  try {
    new RegExp(source, "i");
    return true;
  } catch {
    return false;
  }
}

/** Finds the rule for a request path. Exact rules win over regex rules. */
export function matchRedirect(rules: RedirectRule[], pathname: string): { rule: RedirectRule; location: string | null } | null {
  const path = normalizeSource(pathname);
  for (const rule of rules) {
    if (!rule.enabled || rule.matchType === "regex") continue;
    if (rule.source === path) return { rule, location: rule.type >= 400 ? null : destinationUrl(rule.destination) };
  }
  for (const rule of rules) {
    if (!rule.enabled || rule.matchType !== "regex") continue;
    let re: RegExp;
    try {
      re = new RegExp(rule.source, "i");
    } catch {
      continue;
    }
    const m = path.match(re);
    if (m) {
      const dest = rule.destination.replace(/\$(\d)/g, (_x, n: string) => m[Number(n)] ?? "");
      return { rule, location: rule.type >= 400 ? null : destinationUrl(dest) };
    }
  }
  return null;
}
