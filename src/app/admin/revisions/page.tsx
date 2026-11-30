import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { diffLines, htmlLines, wordDiff, type DiffPart } from "@/lib/diff";
import { listRevisions } from "@/lib/revisions";
import { canEditPost, requireContributor } from "@/lib/session";
import { restoreRevision } from "./actions";

export const metadata = { title: "Revisions" };

function ago(d: Date) {
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  const units: [number, string][] = [[31536000, "year"], [2592000, "month"], [86400, "day"], [3600, "hour"], [60, "min"]];
  for (const [size, name] of units) {
    const n = Math.floor(s / size);
    if (n >= 1) return `${n} ${name}${n === 1 ? "" : "s"} ago`;
  }
  return "just now";
}
const when = (d: Date) => d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

function Parts({ parts }: { parts: DiffPart[] | null }) {
  if (!parts) return null;
  return (
    <>
      {parts.map((p, i) =>
        p.type === "same" ? <span key={i}>{p.text}</span> : p.type === "add" ? <ins key={i}>{p.text}</ins> : <del key={i}>{p.text}</del>,
      )}
    </>
  );
}

function FieldDiff({ label, a, b }: { label: string; a: string; b: string }) {
  if (a === b) return null;
  const w = wordDiff(a, b);
  return (
    <>
      <h3 className="rev-field">{label}</h3>
      <table className="rev-diff">
        <tbody>
          <tr>
            <td className={a ? "del" : "empty"}><Parts parts={w.left} /></td>
            <td className={b ? "add" : "empty"}><Parts parts={w.right} /></td>
          </tr>
        </tbody>
      </table>
    </>
  );
}

export default async function Revisions({ searchParams }: PageProps<"/admin/revisions">) {
  const session = await requireContributor();
  const sp = await searchParams;
  const postId = Number(sp.post);
  const [post] = postId ? await db.select().from(schema.post).where(eq(schema.post.id, postId)).limit(1) : [];
  if (!post || !canEditPost(session, post)) notFound();

  const all = await listRevisions(post.id);
  // Other people's autosaves are private to them
  const revisions = all.filter((r) => r.kind === "revision" || r.userId === session.user.id);
  const editHref = `/admin/${post.type === "page" ? "pages" : "posts"}/${post.id}/`;
  const selectedId = Number(sp.revision) || revisions.find((r) => r.kind === "revision")?.id;
  const selected = revisions.find((r) => r.id === selectedId);
  const savedOnly = revisions.filter((r) => r.kind === "revision");
  const currentId = savedOnly[0]?.id;
  // Compare with the revision saved just before it (or an explicit ?from=)
  const fromId = Number(sp.from);
  const older = fromId
    ? revisions.find((r) => r.id === fromId)
    : selected && savedOnly.find((r) => r.kind === "revision" && (r.createdAt < selected.createdAt || (r.createdAt.getTime() === selected.createdAt.getTime() && r.id < selected.id)));

  const rows = selected ? diffLines(htmlLines(older?.content ?? ""), htmlLines(selected.content)) : [];
  const changed = rows.filter((r) => r.kind === "change").length;
  // Show unchanged lines only next to changes, like WordPress
  const near = new Set<number>();
  rows.forEach((r, i) => {
    if (r.kind === "change") for (let k = i - 1; k <= i + 1; k++) near.add(k);
  });

  return (
    <div className="wp-wrap">
      <div className="wp-heading">
        <h1>
          Compare Revisions of “<Link href={editHref}>{post.title}</Link>”
        </h1>
      </div>
      <p>
        <Link href={editHref}>← Go to editor</Link>
      </p>

      {!revisions.length ? (
        <div className="wp-notice info"><p>No revisions yet. A revision is saved every time you update this {post.type}.</p></div>
      ) : (
        <div className="rev-layout">
          <ol className="rev-list" aria-label="Revisions">
            {revisions.map((r) => (
              <li key={r.id} className={r.id === selected?.id ? "current" : ""}>
                <Link href={`/admin/revisions/?post=${post.id}&revision=${r.id}`} aria-current={r.id === selected?.id ? "true" : undefined}>
                  <strong>{r.userName || "Imported"}</strong>
                  <span>
                    {ago(r.createdAt)} ({when(r.createdAt)})
                  </span>
                  {r.kind === "autosave" ? <em className="rev-tag autosave">Autosave</em> : r.id === currentId ? <em className="rev-tag">Current Revision</em> : null}
                </Link>
              </li>
            ))}
          </ol>

          {selected && (
            <div className="rev-main">
              <div className="rev-meta">
                <div>
                  <span className="rev-label">From</span>
                  {older ? (
                    <>
                      <strong>{older.userName || "Imported"}</strong> {when(older.createdAt)}
                    </>
                  ) : (
                    <em>The first saved version</em>
                  )}
                </div>
                <div>
                  <span className="rev-label">To</span>
                  <strong>{selected.userName || "Imported"}</strong> {when(selected.createdAt)}
                  {selected.kind === "autosave" ? " (autosave)" : selected.id === currentId ? " (current)" : ""}
                </div>
                {selected.id !== currentId && (
                  <form action={restoreRevision}>
                    <input type="hidden" name="revision" value={selected.id} />
                    <button className="wp-btn wp-btn-primary">{selected.kind === "autosave" ? "Restore This Autosave" : "Restore This Revision"}</button>
                  </form>
                )}
              </div>

              <FieldDiff label="Title" a={older?.title ?? ""} b={selected.title} />
              <h3 className="rev-field">Content {changed ? <span className="rev-count">({changed} changed {changed === 1 ? "block" : "blocks"})</span> : <span className="rev-count">(no changes)</span>}</h3>
              <div style={{ overflowX: "auto" }}>
                <table className="rev-diff">
                  <tbody>
                    {rows.map((r, i) =>
                      r.kind === "same" ? (
                        near.has(i) ? (
                          <tr key={i}>
                            <td>{r.left}</td>
                            <td>{r.right}</td>
                          </tr>
                        ) : near.has(i - 1) ? (
                          <tr key={i} className="rev-gap"><td colSpan={2}>…</td></tr>
                        ) : null
                      ) : (
                        <tr key={i}>
                          <td className={r.left ? "del" : "empty"}><Parts parts={r.left} /></td>
                          <td className={r.right ? "add" : "empty"}><Parts parts={r.right} /></td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
              <FieldDiff label="Excerpt" a={older?.excerpt ?? ""} b={selected.excerpt ?? ""} />
              <FieldDiff label="SEO title" a={older?.seoTitle ?? ""} b={selected.seoTitle ?? ""} />
              <FieldDiff label="Meta description" a={older?.seoDescription ?? ""} b={selected.seoDescription ?? ""} />
              <FieldDiff label="Focus keyword" a={older?.focusKeyword ?? ""} b={selected.focusKeyword ?? ""} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
