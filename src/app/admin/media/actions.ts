"use server";

import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { slugify } from "@/lib/seo/analyze";
import { requireAuthor, roleAtLeast } from "@/lib/session";

export type MediaItem = {
  id: number;
  url: string;
  filename: string;
  mimeType: string;
  size: number | null;
  width: number | null;
  height: number | null;
  title: string | null;
  alt: string | null;
  caption: string | null;
  createdAt: Date;
};

/** One request: kept under Vercel's 4.5 MB request limit (see serverActions.bodySizeLimit in next.config.ts) */
const MAX_BYTES = 3 * 1024 * 1024;
/** Bigger files are sent in chunks of up to MAX_BYTES */
const MAX_UPLOAD_MB = 20;
const MAX_TOTAL = MAX_UPLOAD_MB * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif", "image/svg+xml", "application/pdf"];

const fields = {
  id: schema.media.id,
  url: schema.media.url,
  filename: schema.media.filename,
  mimeType: schema.media.mimeType,
  size: schema.media.size,
  width: schema.media.width,
  height: schema.media.height,
  title: schema.media.title,
  alt: schema.media.alt,
  caption: schema.media.caption,
  createdAt: schema.media.createdAt,
};

export async function listMedia(search = "", limit = 200): Promise<MediaItem[]> {
  await requireAuthor();
  const q = search.trim();
  return db
    .select(fields)
    .from(schema.media)
    .where(
      and(
        sql`${schema.media.url} not like 'uploading-%'`,
        q ? or(ilike(schema.media.filename, `%${q}%`), ilike(schema.media.title, `%${q}%`), ilike(schema.media.alt, `%${q}%`)) : undefined,
      ),
    )
    .orderBy(desc(schema.media.createdAt), desc(schema.media.id))
    .limit(limit);
}

/** Reads width/height from PNG, GIF, WebP (VP8X) and JPEG headers without extra dependencies. */
function imageSize(buf: Buffer): { width: number; height: number } | null {
  try {
    if (buf.subarray(1, 4).toString() === "PNG") return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (buf.subarray(0, 3).toString() === "GIF") return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
    if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(12, 16).toString() === "VP8X") {
      return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    }
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let i = 2;
      while (i < buf.length) {
        if (buf[i] !== 0xff) return null;
        const marker = buf[i + 1];
        const len = buf.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        i += 2 + len;
      }
    }
  } catch {}
  return null;
}

export async function uploadMedia(form: FormData): Promise<{ items: MediaItem[]; errors: string[] }> {
  const session = await requireAuthor();
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  const items: MediaItem[] = [];
  const errors: string[] = [];
  for (const file of files) {
    if (!ALLOWED.includes(file.type)) {
      errors.push(`${file.name}: this file type is not allowed.`);
      continue;
    }
    if (file.size > MAX_BYTES) {
      errors.push(`${file.name}: too large to send in one go. Try again; big files are sent in parts.`);
      continue;
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const ext = (file.name.match(/\.[a-z0-9]+$/i)?.[0] ?? "").toLowerCase();
    const stem = slugify(file.name.replace(/\.[a-z0-9]+$/i, "")) || "file";
    const filename = `${stem}${ext}`;
    const dims = imageSize(buf);
    const title = file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");
    // Insert first to get an id, then set the URL that includes it
    const [row] = await db
      .insert(schema.media)
      .values({
        url: `pending-${Date.now()}-${Math.random()}`,
        filename,
        mimeType: file.type,
        size: file.size,
        width: dims?.width ?? null,
        height: dims?.height ?? null,
        title,
        data: buf,
        uploadedBy: session.user.id,
      })
      .returning({ id: schema.media.id });
    const url = `/media/${row.id}/${filename}`;
    await db.update(schema.media).set({ url }).where(eq(schema.media.id, row.id));
    const [item] = await db.select(fields).from(schema.media).where(eq(schema.media.id, row.id));
    items.push(item);
  }
  revalidatePath("/admin/media/");
  return { items, errors };
}

/** Editors manage every file; authors only the files they uploaded */
async function mediaScope() {
  const session = await requireAuthor();
  const mine = roleAtLeast(session.role, "editor") ? undefined : eq(schema.media.uploadedBy, session.user.id);
  return { session, mine };
}

export async function updateMedia(id: number, values: { title?: string; alt?: string; caption?: string }) {
  const { mine } = await mediaScope();
  await db
    .update(schema.media)
    .set({ title: values.title ?? null, alt: values.alt ?? null, caption: values.caption ?? null })
    .where(and(eq(schema.media.id, id), mine));
  revalidatePath("/admin/media/");
}

export async function deleteMedia(ids: number[]) {
  const { mine } = await mediaScope();
  if (ids.length) await db.delete(schema.media).where(and(inArray(schema.media.id, ids), mine));
  revalidatePath("/admin/media/");
}

export async function bulkDeleteMedia(form: FormData) {
  await requireAuthor();
  const ids = form.getAll("ids").map(Number).filter(Boolean);
  if (form.get("action") === "delete") await deleteMedia(ids);
  redirect(`/admin/media/?mode=list${ids.length ? `&message=${encodeURIComponent(`${ids.length} media file(s) permanently deleted.`)}` : ""}`);
}

/* ------------------------------------------------------------------ */
/* Large files: sent in parts so each request stays under the limit    */
/* ------------------------------------------------------------------ */

export async function startUpload(file: { name: string; type: string; size: number }): Promise<{ id?: number; error?: string }> {
  const session = await requireAuthor();
  if (!ALLOWED.includes(file.type)) return { error: `${file.name}: this file type is not allowed.` };
  if (file.size > MAX_TOTAL) return { error: `${file.name}: larger than ${MAX_UPLOAD_MB} MB.` };
  // Clear out uploads that were abandoned halfway
  await db.delete(schema.media).where(and(sql`${schema.media.url} like 'uploading-%'`, sql`${schema.media.createdAt} < now() - interval '1 hour'`));
  const ext = (file.name.match(/\.[a-z0-9]+$/i)?.[0] ?? "").toLowerCase();
  const stem = slugify(file.name.replace(/\.[a-z0-9]+$/i, "")) || "file";
  const [row] = await db
    .insert(schema.media)
    .values({
      // Not listed or served until finishUpload sets the real URL
      url: `uploading-${Date.now()}-${Math.random()}`,
      filename: `${stem}${ext}`,
      mimeType: file.type,
      size: file.size,
      title: file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " "),
      data: Buffer.alloc(0),
      uploadedBy: session.user.id,
    })
    .returning({ id: schema.media.id });
  return { id: row.id };
}

export async function uploadChunk(id: number, form: FormData): Promise<{ ok: boolean }> {
  const session = await requireAuthor();
  const chunk = form.get("chunk");
  if (!(chunk instanceof Blob) || chunk.size > MAX_BYTES) return { ok: false };
  const hex = Buffer.from(await chunk.arrayBuffer()).toString("hex");
  const res = await db
    .update(schema.media)
    .set({ data: sql`${schema.media.data} || decode(${hex}, 'hex')` })
    .where(and(eq(schema.media.id, id), eq(schema.media.uploadedBy, session.user.id), sql`${schema.media.url} like 'uploading-%'`, sql`octet_length(${schema.media.data}) + ${chunk.size} <= ${MAX_TOTAL}`))
    .returning({ id: schema.media.id });
  return { ok: res.length > 0 };
}

export async function finishUpload(id: number): Promise<{ item?: MediaItem; error?: string }> {
  const session = await requireAuthor();
  const [row] = await db
    .select({ filename: schema.media.filename, size: sql<number>`octet_length(${schema.media.data})`, head: sql<string>`encode(substring(${schema.media.data} from 1 for 262144), 'hex')` })
    .from(schema.media)
    .where(and(eq(schema.media.id, id), eq(schema.media.uploadedBy, session.user.id), sql`${schema.media.url} like 'uploading-%'`));
  if (!row) return { error: "Upload not found." };
  const dims = imageSize(Buffer.from(row.head, "hex"));
  const url = `/media/${id}/${row.filename}`;
  await db
    .update(schema.media)
    .set({ url, size: Number(row.size), width: dims?.width ?? null, height: dims?.height ?? null })
    .where(eq(schema.media.id, id));
  const [item] = await db.select(fields).from(schema.media).where(eq(schema.media.id, id));
  revalidatePath("/admin/media/");
  return { item };
}

/* ------------------------------------------------------------------ */
/* Image editor: crop, rotate, flip, scale                             */
/* ------------------------------------------------------------------ */

/** Replaces every use of a file's URL in posts, pages and products */
async function replaceUrlEverywhere(from: string, to: string) {
  await db.execute(sql`update post set content = replace(content, ${from}, ${to}) where content like ${"%" + from + "%"}`);
  await db.update(schema.post).set({ coverImage: to }).where(eq(schema.post.coverImage, from));
  await db.update(schema.product).set({ image: to }).where(eq(schema.product.image, from));
}

export async function saveEditedImage(id: number, form: FormData): Promise<{ item?: MediaItem; copy?: boolean; error?: string }> {
  const { session, mine } = await mediaScope();
  const file = form.get("image");
  if (!(file instanceof Blob) || !file.size) return { error: "The edited image is missing." };
  if (file.size > MAX_BYTES) return { error: "The edited image is too large. Scale it down first." };
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return { error: "Only JPEG, PNG and WebP images can be edited." };
  const [m] = await db
    .select({ id: schema.media.id, url: schema.media.url, filename: schema.media.filename, hasData: sql<boolean>`${schema.media.data} is not null`, hasOriginal: sql<boolean>`${schema.media.originalData} is not null`, title: schema.media.title, alt: schema.media.alt, caption: schema.media.caption })
    .from(schema.media)
    .where(and(eq(schema.media.id, id), mine));
  if (!m) return { error: "That file no longer exists." };
  const buf = Buffer.from(await file.arrayBuffer());
  const dims = imageSize(buf);
  const ext = file.type === "image/png" ? ".png" : file.type === "image/webp" ? ".webp" : ".jpg";
  const stem = m.filename.replace(/\.[a-z0-9]+$/i, "").replace(/-e\d{10,}$/, "");
  const filename = `${stem}-e${Date.now()}${ext}`;

  if (!m.hasData) {
    // Imported WordPress files are static files in /public: keep them and save the edit as a new image
    const [row] = await db
      .insert(schema.media)
      .values({ url: `pending-${Date.now()}`, filename, mimeType: file.type, size: buf.length, width: dims?.width ?? null, height: dims?.height ?? null, title: m.title, alt: m.alt, caption: m.caption, data: buf, uploadedBy: session.user.id })
      .returning({ id: schema.media.id });
    await db.update(schema.media).set({ url: `/media/${row.id}/${filename}` }).where(eq(schema.media.id, row.id));
    const [item] = await db.select(fields).from(schema.media).where(eq(schema.media.id, row.id));
    revalidatePath("/admin/media/");
    return { item, copy: true };
  }

  const url = `/media/${id}/${filename}`;
  await db
    .update(schema.media)
    .set({
      // Keep the very first version so "Restore original image" always works
      originalData: m.hasOriginal ? undefined : sql`${schema.media.data}`,
      data: buf,
      url,
      filename,
      mimeType: file.type,
      size: buf.length,
      width: dims?.width ?? null,
      height: dims?.height ?? null,
    })
    .where(eq(schema.media.id, id));
  await replaceUrlEverywhere(m.url, url);
  revalidatePath("/", "layout");
  const [item] = await db.select(fields).from(schema.media).where(eq(schema.media.id, id));
  return { item };
}

export async function restoreOriginalImage(id: number): Promise<{ item?: MediaItem; error?: string }> {
  const { mine } = await mediaScope();
  const [m] = await db
    .select({ url: schema.media.url, filename: schema.media.filename, head: sql<string>`encode(substring(${schema.media.originalData} from 1 for 262144), 'hex')`, size: sql<number>`octet_length(${schema.media.originalData})` })
    .from(schema.media)
    .where(and(eq(schema.media.id, id), mine, sql`${schema.media.originalData} is not null`));
  if (!m) return { error: "There is no original to restore." };
  const head = Buffer.from(m.head, "hex");
  const dims = imageSize(head);
  const type = head[0] === 0x89 ? "image/png" : head.subarray(0, 4).toString() === "RIFF" ? "image/webp" : "image/jpeg";
  const filename = `${m.filename.replace(/-e\d{10,}(\.[a-z0-9]+)$/i, "$1").replace(/\.[a-z0-9]+$/i, "")}-r${Date.now()}${type === "image/png" ? ".png" : type === "image/webp" ? ".webp" : ".jpg"}`;
  const url = `/media/${id}/${filename}`;
  await db
    .update(schema.media)
    .set({ data: sql`${schema.media.originalData}`, originalData: null, url, filename, mimeType: type, size: Number(m.size), width: dims?.width ?? null, height: dims?.height ?? null })
    .where(eq(schema.media.id, id));
  await replaceUrlEverywhere(m.url, url);
  revalidatePath("/", "layout");
  const [item] = await db.select(fields).from(schema.media).where(eq(schema.media.id, id));
  return { item };
}
