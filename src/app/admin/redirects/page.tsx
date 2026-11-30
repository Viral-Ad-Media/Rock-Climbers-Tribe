import { and, asc, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import Link from "next/link";
import { db, schema } from "@/db";
import { BUILT_IN_REDIRECTS, destinationUrl, REDIRECT_TYPES } from "@/lib/redirects";
import { requireAdmin } from "@/lib/session";
import { site } from "@/lib/site";
import { Notice, PageHeading, qs, SubSubSub, wpDate } from "../_components/ui";
import { bulkRedirectAction, deleteRedirect, saveRedirect } from "./actions";

export const metadata = { title: "Redirections" };

export default async function Redirections({ searchParams }: PageProps<"/admin/redirects">) {
  await requireAdmin();
  const params = (await searchParams) as Record<string, string | undefined>;
  const r = schema.redirect;
  const s = params.s?.trim();
  const status = params.status ?? "all";
  const where: SQL[] = [];
  if (s) where.push(or(ilike(r.source, `%${s}%`), ilike(r.destination, `%${s}%`))!);
  if (status === "active") where.push(eq(r.enabled, true));
  if (status === "inactive") where.push(eq(r.enabled, false));
  const orderby = params.orderby === "hits" ? desc(r.hits) : params.orderby === "created" ? desc(r.createdAt) : asc(r.source);

  const [rows, counts] = await Promise.all([
    db.select().from(r).where(where.length ? and(...where) : undefined).orderBy(orderby),
    db.select({ enabled: r.enabled, n: count() }).from(r).groupBy(r.enabled),
  ]);
  const editing = params.edit ? (await db.select().from(r).where(eq(r.source, params.edit)).limit(1))[0] : undefined;
  const showForm = !!editing || params.new === "1";
  const active = counts.find((c) => c.enabled)?.n ?? 0;
  const inactive = counts.find((c) => !c.enabled)?.n ?? 0;
  const keep = { s, status: status === "all" ? undefined : status };

  return (
    <div className="wp-wrap">
      <PageHeading title="Redirections" action={showForm ? undefined : { label: "Add New", href: "/admin/redirects/?new=1" }} />
      {params.message && <Notice>{params.message}</Notice>}
      {params.error && <Notice type="error">{params.error}</Notice>}

      {showForm && (
        <form action={saveRedirect} className="postbox redirect-form">
          <div className="postbox-header">
            <h2>{editing ? "Edit Redirect" : "Add Redirect"}</h2>
          </div>
          <div className="inside">
            <input type="hidden" name="original" value={editing?.source ?? ""} />
            <div className="redirect-grid">
              <label>
                <span>Source URL</span>
                <span className="url-input">
                  <span className="url-prefix">{site.url}/</span>
                  <input name="source" required defaultValue={editing?.source ?? ""} placeholder="old-page" />
                </span>
              </label>
              <label>
                <span>Match</span>
                <select name="matchType" defaultValue={editing?.matchType ?? "exact"}>
                  <option value="exact">Exact</option>
                  <option value="regex">Regex</option>
                </select>
              </label>
              <label>
                <span>Destination URL</span>
                <input name="destination" defaultValue={editing?.destination ?? ""} placeholder="new-page, /blog/ or https://…" />
              </label>
              <label>
                <span>Redirection Type</span>
                <select name="type" defaultValue={String(editing?.type ?? 301)}>
                  {Object.entries(REDIRECT_TYPES).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Status</span>
                <select name="enabled" defaultValue={editing?.enabled === false ? "0" : "1"}>
                  <option value="1">Activate</option>
                  <option value="0">Deactivate</option>
                </select>
              </label>
            </div>
            <p className="description">
              Paths are matched without the leading and trailing slash, ignoring case. A regex is tested against that same path, and the
              destination can use <code>$1</code>, <code>$2</code> for its groups. 410 and 451 need no destination.
            </p>
            <p style={{ display: "flex", gap: 8 }}>
              <button className="wp-btn wp-btn-primary">{editing ? "Update Redirection" : "Add Redirection"}</button>
              <Link className="wp-btn" href="/admin/redirects/">Cancel</Link>
            </p>
          </div>
        </form>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <SubSubSub
          items={[
            { label: "All", count: active + inactive, href: "/admin/redirects/", current: status === "all" },
            { label: "Active", count: active, href: "/admin/redirects/?status=active", current: status === "active" },
            { label: "Inactive", count: inactive, href: "/admin/redirects/?status=inactive", current: status === "inactive" },
          ]}
        />
        <form className="search-box" method="get" action="/admin/redirects/" role="search">
          <input type="search" name="s" defaultValue={s} aria-label="Search redirections" />
          <button className="wp-btn">Search</button>
        </form>
      </div>

      <form action={bulkRedirectAction}>
        <div className="tablenav">
          <div className="actions">
            <select name="action" defaultValue="" aria-label="Bulk actions">
              <option value="">Bulk actions</option>
              <option value="activate">Activate</option>
              <option value="deactivate">Deactivate</option>
              <option value="reset">Reset hits</option>
              <option value="delete">Delete</option>
            </select>
            <button className="wp-btn">Apply</button>
          </div>
          <div className="actions">
            Sort:{" "}
            <Link href={`/admin/redirects/${qs(keep, {})}`}>Source</Link> · <Link href={`/admin/redirects/${qs(keep, { orderby: "hits" })}`}>Hits</Link> ·{" "}
            <Link href={`/admin/redirects/${qs(keep, { orderby: "created" })}`}>Newest</Link>
          </div>
          <div className="tablenav-pages">{rows.length} items</div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="wp-list-table">
            <thead>
              <tr>
                <td className="check-column" />
                <th style={{ width: "34%" }}>From</th>
                <th style={{ width: "30%" }}>To</th>
                <th>Type</th>
                <th className="hide-mobile">Hits</th>
                <th className="hide-mobile">Last Accessed</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((row, i) => (
                  <tr key={row.source} style={{ opacity: row.enabled ? 1 : 0.6 }}>
                    <th className="check-column">
                      <input type="checkbox" name="ids" value={row.source} aria-label={`Select ${row.source}`} />
                    </th>
                    <td>
                      <strong>
                        <Link href={`/admin/redirects/${qs(keep, { edit: row.source })}`} className="row-title">
                          {row.matchType === "regex" ? row.source : `/${row.source}/`}
                        </Link>
                      </strong>
                      {row.matchType === "regex" && <span className="post-state"> — Regex</span>}
                      {!row.enabled && <span className="post-state"> — Inactive</span>}
                      <div className="row-actions">
                        <span><Link href={`/admin/redirects/${qs(keep, { edit: row.source })}`}>Edit</Link> | </span>
                        <span className="trash">
                          <button form={`del-${i}`}>Delete</button>
                        </span>
                      </div>
                    </td>
                    <td style={{ wordBreak: "break-all" }}>{row.type >= 400 ? <em>—</em> : <a href={destinationUrl(row.destination)} target="_blank">{destinationUrl(row.destination)}</a>}</td>
                    <td>{row.type}</td>
                    <td className="hide-mobile">{row.hits}</td>
                    <td className="hide-mobile">{row.lastHitAt ? wpDate(row.lastHitAt) : "—"}</td>
                  </tr>
                ))
              ) : (
                <tr className="no-items"><td colSpan={6}>No redirections found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </form>

      {rows.map((row, i) => (
        <form key={row.source} id={`del-${i}`} action={deleteRedirect} hidden>
          <input type="hidden" name="source" value={row.source} />
        </form>
      ))}

      <h2 style={{ fontSize: 16, marginTop: 28 }}>Built-in rules</h2>
      <p className="description">These pattern rules are part of the site code so old WordPress links keep working. They run before the rules above.</p>
      <table className="wp-list-table" style={{ maxWidth: 800 }}>
        <thead>
          <tr><th>From</th><th>To</th><th className="hide-mobile">Why</th></tr>
        </thead>
        <tbody>
          {BUILT_IN_REDIRECTS.map((b) => (
            <tr key={b.source}><td><code>{b.source}</code></td><td><code>{b.destination}</code></td><td className="hide-mobile">{b.note}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
