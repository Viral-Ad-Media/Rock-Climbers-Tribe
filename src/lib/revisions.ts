import "server-only";
import { and, desc, eq, inArray, notInArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Post } from "@/db/schema";

/** How many saved versions to keep per post (oldest are pruned) */
export const MAX_REVISIONS = 50;

type Snapshot = Pick<Post, "title" | "content" | "excerpt" | "seoTitle" | "seoDescription" | "focusKeyword">;

export const snapshotOf = (p: Snapshot): Snapshot => ({
  title: p.title,
  content: p.content,
  excerpt: p.excerpt ?? null,
  seoTitle: p.seoTitle ?? null,
  seoDescription: p.seoDescription ?? null,
  focusKeyword: p.focusKeyword ?? null,
});

const same = (a: Snapshot, b: Snapshot) =>
  a.title === b.title &&
  a.content === b.content &&
  (a.excerpt ?? null) === (b.excerpt ?? null) &&
  (a.seoTitle ?? null) === (b.seoTitle ?? null) &&
  (a.seoDescription ?? null) === (b.seoDescription ?? null) &&
  (a.focusKeyword ?? null) === (b.focusKeyword ?? null);

/**
 * Stores the version that was just saved. The first time a post is saved after this feature
 * shipped, its previous state is stored too, so every existing post can be rolled back.
 */
export async function recordRevision(
  postId: number,
  before: (Snapshot & { updatedAt: Date; author: string | null }) | null,
  after: Snapshot,
  user: { id: string; name: string },
) {
  const [latest] = await db
    .select()
    .from(schema.postRevision)
    .where(and(eq(schema.postRevision.postId, postId), eq(schema.postRevision.kind, "revision")))
    .orderBy(desc(schema.postRevision.createdAt), desc(schema.postRevision.id))
    .limit(1);

  if (!latest && before && !same(before, after)) {
    await db.insert(schema.postRevision).values({
      postId,
      kind: "revision",
      ...snapshotOf(before),
      userName: before.author,
      createdAt: before.updatedAt,
    });
  }
  if (!latest || !same(latest, after)) {
    await db.insert(schema.postRevision).values({ postId, kind: "revision", ...snapshotOf(after), userId: user.id, userName: user.name });
  }
  // The user's autosave is now stale
  await db
    .delete(schema.postRevision)
    .where(and(eq(schema.postRevision.postId, postId), eq(schema.postRevision.kind, "autosave"), eq(schema.postRevision.userId, user.id)));
  await prune(postId);
}

async function prune(postId: number) {
  const keep = await db
    .select({ id: schema.postRevision.id })
    .from(schema.postRevision)
    .where(and(eq(schema.postRevision.postId, postId), eq(schema.postRevision.kind, "revision")))
    .orderBy(desc(schema.postRevision.createdAt), desc(schema.postRevision.id))
    .limit(MAX_REVISIONS);
  if (keep.length < MAX_REVISIONS) return;
  await db.delete(schema.postRevision).where(
    and(
      eq(schema.postRevision.postId, postId),
      eq(schema.postRevision.kind, "revision"),
      notInArray(
        schema.postRevision.id,
        keep.map((k) => k.id),
      ),
    ),
  );
}

export async function listRevisions(postId: number) {
  return db
    .select()
    .from(schema.postRevision)
    .where(and(eq(schema.postRevision.postId, postId), inArray(schema.postRevision.kind, ["revision", "autosave"])))
    .orderBy(desc(schema.postRevision.createdAt), desc(schema.postRevision.id));
}

export async function revisionCount(postId: number) {
  const rows = await db
    .select({ id: schema.postRevision.id })
    .from(schema.postRevision)
    .where(and(eq(schema.postRevision.postId, postId), eq(schema.postRevision.kind, "revision")));
  return rows.length;
}

/** This user's autosave, if it is newer than the saved post and different from it */
export async function newerAutosave(post: Post, userId: string) {
  const [auto] = await db
    .select()
    .from(schema.postRevision)
    .where(and(eq(schema.postRevision.postId, post.id), eq(schema.postRevision.kind, "autosave"), eq(schema.postRevision.userId, userId)))
    .limit(1);
  if (!auto || auto.createdAt <= post.updatedAt || same(auto, post)) return null;
  return auto;
}
