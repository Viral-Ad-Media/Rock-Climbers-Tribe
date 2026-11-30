import "server-only";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { recordRevision } from "@/lib/revisions";
import { getOptions, OPTION_DEFAULTS, setOptions, type Options } from "./options";
import { sanitizeArticleHtml } from "./sanitize";
import { fold, parseKeywords, slugify } from "./seo/analyze";
import { computeSeoScore } from "./seo/score";
import type { TransferData, TransferPost, TransferTerm } from "./transfer";

export type ExportWhat = "all" | "post" | "page";

export async function buildExport(what: ExportWhat): Promise<TransferData> {
  const types = what === "all" ? ["post", "page"] : [what];
  const posts = await db.select().from(schema.post).where(and(inArray(schema.post.type, types), ne(schema.post.status, "trash"))).orderBy(asc(schema.post.id));
  const ids = posts.map((p) => p.id);
  const [cats, tags, comments, allCats, allTags] = await Promise.all([
    ids.length ? db.select({ postId: schema.postCategory.postId, slug: schema.category.slug, name: schema.category.name }).from(schema.postCategory).innerJoin(schema.category, eq(schema.category.id, schema.postCategory.categoryId)).where(inArray(schema.postCategory.postId, ids)) : [],
    ids.length ? db.select({ postId: schema.postTag.postId, slug: schema.tag.slug, name: schema.tag.name }).from(schema.postTag).innerJoin(schema.tag, eq(schema.tag.id, schema.postTag.tagId)).where(inArray(schema.postTag.postId, ids)) : [],
    ids.length ? db.select().from(schema.comment).where(and(inArray(schema.comment.postId, ids), ne(schema.comment.status, "trash"))).orderBy(asc(schema.comment.createdAt)) : [],
    db.select({ slug: schema.category.slug, name: schema.category.name, description: schema.category.description }).from(schema.category),
    db.select({ slug: schema.tag.slug, name: schema.tag.name, description: schema.tag.description }).from(schema.tag),
  ]);

  const data: TransferData = {
    format: "rock-climbers-tribe-export",
    version: 1,
    exportedAt: new Date().toISOString(),
    posts: posts.map(
      (p): TransferPost => ({
        slug: p.slug,
        type: p.type === "page" ? "page" : "post",
        title: p.title,
        content: p.content,
        excerpt: p.excerpt,
        status: p.status,
        lang: p.lang,
        author: p.author,
        coverImage: p.coverImage,
        coverImageAlt: p.coverImageAlt,
        seoTitle: p.seoTitle,
        seoDescription: p.seoDescription,
        focusKeyword: p.focusKeyword,
        canonicalUrl: p.canonicalUrl,
        robotsNoindex: p.robotsNoindex,
        commentStatus: p.commentStatus,
        publishedAt: p.publishedAt?.toISOString() ?? null,
        updatedAt: p.updatedAt.toISOString(),
        wpId: p.wpId,
        categories: cats.filter((c) => c.postId === p.id).map(({ slug, name }) => ({ slug, name })),
        tags: tags.filter((t) => t.postId === p.id).map(({ slug, name }) => ({ slug, name })),
        comments: comments
          .filter((c) => c.postId === p.id)
          .map((c) => ({ authorName: c.authorName, authorEmail: c.authorEmail, authorUrl: c.authorUrl, content: c.content, status: c.status, createdAt: c.createdAt.toISOString() })),
      }),
    ),
    categories: allCats,
    tags: allTags,
  };
  if (what === "all") {
    const [products, redirects, menus, options] = await Promise.all([
      db.select().from(schema.product).orderBy(asc(schema.product.id)),
      db.select({ source: schema.redirect.source, destination: schema.redirect.destination, type: schema.redirect.type, matchType: schema.redirect.matchType, enabled: schema.redirect.enabled }).from(schema.redirect),
      db.select({ id: schema.menu.id, name: schema.menu.name, items: schema.menu.items }).from(schema.menu),
      getOptions(),
    ]);
    data.products = products.map(({ id: _id, clicks: _c, createdAt: _cr, updatedAt: _u, ...p }) => p);
    data.redirects = redirects;
    data.menus = menus;
    data.options = options;
  }
  return data;
}

/* ------------------------------------------------------------------ */
/* Import                                                              */
/* ------------------------------------------------------------------ */

async function termIds(table: typeof schema.category | typeof schema.tag, terms: TransferTerm[]) {
  const ids: number[] = [];
  for (const t of terms) {
    const slug = slugify(t.slug || t.name);
    if (!slug) continue;
    const [existing] = await db.select({ id: table.id }).from(table).where(eq(table.slug, slug)).limit(1);
    if (existing) ids.push(existing.id);
    else ids.push((await db.insert(table).values({ slug, name: t.name || slug, description: t.description ?? null }).returning({ id: table.id }))[0].id);
  }
  return ids;
}

export type ImportResult = { created: number; updated: number; skipped: number; comments: number; errors: string[] };

export async function importPosts(posts: TransferPost[], opts: { update: boolean; userId: string; userName: string }): Promise<ImportResult> {
  const result: ImportResult = { created: 0, updated: 0, skipped: 0, comments: 0, errors: [] };
  const others = await db.select({ id: schema.post.id, kw: schema.post.focusKeyword }).from(schema.post).where(ne(schema.post.status, "trash"));
  for (const p of posts) {
    try {
      const slug = slugify(p.slug || p.title);
      if (!slug || !p.title) {
        result.skipped++;
        continue;
      }
      const [existing] = await db.select().from(schema.post).where(eq(schema.post.slug, slug)).limit(1);
      if (existing && !opts.update) {
        result.skipped++;
        continue;
      }
      if (!existing) {
        const [cat] = await db.select({ id: schema.category.id }).from(schema.category).where(eq(schema.category.slug, slug)).limit(1);
        if (cat) {
          result.errors.push(`“${p.title}”: /${slug}/ is already used by a category.`);
          continue;
        }
      }
      const values = {
        slug,
        type: p.type === "page" ? "page" : "post",
        title: String(p.title).slice(0, 500),
        content: sanitizeArticleHtml(p.content ?? ""),
        excerpt: p.excerpt || null,
        status: ["publish", "draft", "pending", "private"].includes(p.status) ? p.status : "draft",
        lang: p.lang === "es" ? "es" : "en",
        author: p.author || opts.userName,
        coverImage: p.coverImage || null,
        coverImageAlt: p.coverImageAlt || null,
        seoTitle: p.seoTitle || null,
        seoDescription: p.seoDescription || null,
        focusKeyword: p.focusKeyword ? parseKeywords(p.focusKeyword).slice(0, 5).join(", ") : null,
        canonicalUrl: p.canonicalUrl || null,
        robotsNoindex: !!p.robotsNoindex,
        commentStatus: p.commentStatus === "closed" ? "closed" : "open",
        publishedAt: p.publishedAt ? new Date(p.publishedAt) : p.status === "publish" ? new Date() : null,
        updatedAt: new Date(),
      };
      const seoScore = computeSeoScore(values, others.filter((o) => o.id !== existing?.id).map((o) => fold(parseKeywords(o.kw)[0] ?? "")));
      let id: number;
      if (existing) {
        await db.update(schema.post).set({ ...values, seoScore }).where(eq(schema.post.id, existing.id));
        id = existing.id;
        // Keep the version that was replaced, so an import can be undone from Revisions
        await recordRevision(id, existing, values, { id: opts.userId, name: opts.userName });
        result.updated++;
      } else {
        id = (await db.insert(schema.post).values({ ...values, seoScore, authorId: opts.userId }).returning({ id: schema.post.id }))[0].id;
        result.created++;
      }
      if (values.type === "post") {
        const catIds = await termIds(schema.category, p.categories ?? []);
        const tagIds = await termIds(schema.tag, p.tags ?? []);
        await db.delete(schema.postCategory).where(eq(schema.postCategory.postId, id));
        if (catIds.length) await db.insert(schema.postCategory).values([...new Set(catIds)].map((categoryId) => ({ postId: id, categoryId })));
        await db.delete(schema.postTag).where(eq(schema.postTag.postId, id));
        if (tagIds.length) await db.insert(schema.postTag).values([...new Set(tagIds)].map((tagId) => ({ postId: id, tagId })));
      }
      // Comments only come along with posts that are new here, so re-importing never duplicates them
      if (!existing && p.comments?.length) {
        await db.insert(schema.comment).values(
          p.comments.map((c) => ({
            postId: id,
            authorName: String(c.authorName).slice(0, 200),
            authorEmail: c.authorEmail || null,
            authorUrl: c.authorUrl || null,
            content: String(c.content).slice(0, 20000),
            status: ["approved", "pending", "spam"].includes(c.status) ? c.status : "pending",
            createdAt: c.createdAt && !Number.isNaN(Date.parse(c.createdAt)) ? new Date(c.createdAt) : new Date(),
          })),
        );
        result.comments += p.comments.length;
      }
    } catch (err) {
      result.errors.push(`“${p.title}”: ${(err as Error).message}`);
    }
  }
  return result;
}

/** Products, redirects, menus and settings from a full export of this site */
export async function importExtras(data: Pick<TransferData, "products" | "redirects" | "menus" | "options" | "categories">) {
  let products = 0;
  let redirects = 0;
  if (data.categories?.length) await termIds(schema.category, data.categories);
  for (const p of data.products ?? []) {
    const slug = slugify(String(p.slug ?? ""));
    if (!slug || !p.name || !p.url) continue;
    const allowed = ["name", "url", "merchant", "image", "imageAlt", "price", "rating", "badge", "description", "pros", "cons", "buttonText", "design"] as const;
    const values = Object.fromEntries(allowed.map((k) => [k, p[k] == null ? null : String(p[k])])) as Record<(typeof allowed)[number], string | null>;
    await db
      .insert(schema.product)
      .values({ ...values, slug, name: values.name!, url: values.url! })
      .onConflictDoUpdate({ target: schema.product.slug, set: { ...values, name: values.name!, url: values.url!, updatedAt: new Date() } });
    products++;
  }
  for (const r of data.redirects ?? []) {
    if (!r.source) continue;
    const res = await db
      .insert(schema.redirect)
      .values({ source: r.source, destination: r.destination ?? "", type: r.type ?? 301, matchType: r.matchType === "regex" ? "regex" : "exact", enabled: r.enabled !== false })
      .onConflictDoNothing()
      .returning({ s: schema.redirect.source });
    redirects += res.length;
  }
  // Imported redirects count as edited in the admin, so deploys don't overwrite them
  if (redirects) await db.insert(schema.option).values({ key: "redirects_managed", value: "1" }).onConflictDoNothing();
  // Menus get new ids here, so menu locations are remapped
  const idMap = new Map<number, number>();
  for (const m of data.menus ?? []) {
    // A menu with the same name is updated rather than duplicated
    const [same] = await db.select({ id: schema.menu.id }).from(schema.menu).where(eq(schema.menu.name, m.name)).limit(1);
    if (same) {
      await db.update(schema.menu).set({ items: m.items, updatedAt: new Date() }).where(eq(schema.menu.id, same.id));
      idMap.set(m.id, same.id);
    } else {
      const [row] = await db.insert(schema.menu).values({ name: m.name, items: m.items }).returning({ id: schema.menu.id });
      idMap.set(m.id, row.id);
    }
  }
  if (data.options) {
    const opts: Partial<Options> = {};
    for (const [k, v] of Object.entries(data.options)) if (k in OPTION_DEFAULTS && typeof v === "string") opts[k as keyof Options] = v;
    if (opts.nav_menu_locations) {
      try {
        const loc = JSON.parse(opts.nav_menu_locations) as Record<string, number>;
        for (const k of Object.keys(loc)) loc[k] = idMap.get(loc[k]) ?? 0;
        opts.nav_menu_locations = JSON.stringify(loc);
      } catch {
        delete opts.nav_menu_locations;
      }
    }
    await setOptions(opts);
  }
  return { products, redirects, menus: idMap.size, settings: !!data.options };
}
