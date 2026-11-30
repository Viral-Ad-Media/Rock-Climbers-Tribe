import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

/** Files at or under this size are sent in one piece; bigger ones are streamed in parts */
const ONE_PIECE = 3 * 1024 * 1024;
const PART = 1024 * 1024;

/** Serves files uploaded through the admin Media Library (stored in Postgres). */
export async function GET(_req: Request, { params }: RouteContext<"/media/[id]/[name]">) {
  const { id } = await params;
  const mediaId = Number(id);
  const [file] = await db
    .select({
      mimeType: schema.media.mimeType,
      filename: schema.media.filename,
      url: schema.media.url,
      size: sql<number | null>`octet_length(${schema.media.data})`,
    })
    .from(schema.media)
    .where(eq(schema.media.id, mediaId))
    .limit(1);
  if (!file?.size || file.url.startsWith("uploading-")) return new Response("Not found", { status: 404 });
  const size = Number(file.size);
  const headers = {
    "Content-Type": file.mimeType,
    "Content-Length": String(size),
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Disposition": `inline; filename="${file.filename}"`,
    ...(file.mimeType === "image/svg+xml" ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } : {}),
  };

  if (size <= ONE_PIECE) {
    const [row] = await db.select({ data: schema.media.data }).from(schema.media).where(eq(schema.media.id, mediaId));
    return new Response(new Uint8Array(row.data!), { headers });
  }

  // Large files are read and sent 1 MB at a time, which keeps memory low and lets the response stream
  let offset = 0;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (offset >= size) return controller.close();
      const [row] = await db
        .select({ part: sql<string>`encode(substring(${schema.media.data} from ${offset + 1} for ${PART}), 'hex')` })
        .from(schema.media)
        .where(eq(schema.media.id, mediaId));
      const bytes = Buffer.from(row?.part ?? "", "hex");
      if (!bytes.length) return controller.close();
      offset += bytes.length;
      controller.enqueue(new Uint8Array(bytes));
    },
  });
  return new Response(stream, { headers });
}
