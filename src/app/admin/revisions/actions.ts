"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { sanitizeArticleHtml } from "@/lib/sanitize";
import { fold, parseKeywords } from "@/lib/seo/analyze";
import { computeSeoScore } from "@/lib/seo/score";
import { recordRevision, snapshotOf } from "@/lib/revisions";
import { canEditPost, requireContributor } from "@/lib/session";

async function editablePost(id: number) {
  const session = await requireContributor();
  const [post] = await db.select().from(schema.post).where(eq(schema.post.id, id)).limit(1);
  if (!post || !canEditPost(session, post)) return null;
  return { session, post };
}

/**
 * Saves unsaved editor work every minute (like WordPress autosave). It never changes the post
 * itself: the editor offers to restore it the next time the post is opened.
 */
export async function autosavePost(id: number, fields: { title: string; content: string; excerpt: string }) {
  const found = await editablePost(id);
  if (!found) return { ok: false as const };
  const { session, post } = found;
  const values = {
    title: fields.title.slice(0, 500),
    content: sanitizeArticleHtml(fields.content),
    excerpt: fields.excerpt || null,
    seoTitle: post.seoTitle,
    seoDescription: post.seoDescription,
    focusKeyword: post.focusKeyword,
  };
  const where = and(eq(schema.postRevision.postId, id), eq(schema.postRevision.kind, "autosave"), eq(schema.postRevision.userId, session.user.id));
  const [existing] = await db.select({ id: schema.postRevision.id }).from(schema.postRevision).where(where).limit(1);
  if (existing) await db.update(schema.postRevision).set({ ...values, createdAt: new Date() }).where(eq(schema.postRevision.id, existing.id));
  else await db.insert(schema.postRevision).values({ postId: id, kind: "autosave", ...values, userId: session.user.id, userName: session.user.name || session.user.email });
  return { ok: true as const, at: Date.now() };
}

export async function discardAutosave(id: number) {
  const found = await editablePost(id);
  if (!found) return;
  await db
    .delete(schema.postRevision)
    .where(and(eq(schema.postRevision.postId, id), eq(schema.postRevision.kind, "autosave"), eq(schema.postRevision.userId, found.session.user.id)));
}

/** "Restore This Revision": copies a saved version back into the post and records it as a new revision. */
export async function restoreRevision(form: FormData) {
  const revisionId = Number(form.get("revision"));
  const [rev] = await db.select().from(schema.postRevision).where(eq(schema.postRevision.id, revisionId)).limit(1);
  if (!rev) redirect("/admin/?error=forbidden");
  const found = await editablePost(rev.postId);
  if (!found) redirect("/admin/?error=forbidden");
  const { session, post } = found;

  const values = { ...snapshotOf(rev), updatedAt: new Date() };
  const others = await db
    .select({ id: schema.post.id, kw: schema.post.focusKeyword })
    .from(schema.post)
    .where(ne(schema.post.status, "trash"));
  const seoScore = computeSeoScore(
    { ...post, ...values },
    others.filter((o) => o.id !== post.id).map((o) => fold(parseKeywords(o.kw)[0] ?? "")),
  );
  await db.update(schema.post).set({ ...values, seoScore }).where(eq(schema.post.id, post.id));
  await recordRevision(post.id, post, snapshotOf(values), { id: session.user.id, name: session.user.name || session.user.email });
  revalidatePath("/", "layout");

  const when = rev.createdAt.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  const kind = rev.kind === "autosave" ? "the autosave" : "revision";
  redirect(`/admin/${post.type === "page" ? "pages" : "posts"}/${post.id}/?message=${encodeURIComponent(`${post.type === "page" ? "Page" : "Post"} restored to ${kind} from ${when}.`)}`);
}
