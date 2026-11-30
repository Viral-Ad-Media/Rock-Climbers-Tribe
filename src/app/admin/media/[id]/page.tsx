import { and, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { ImageEditor } from "../../_components/image-editor";
import { AttachmentDetails } from "../../_components/media-modal";
import { Notice } from "../../_components/ui";
import { PageHeading } from "../../_components/ui";
import { requireAuthor, roleAtLeast } from "@/lib/session";

export const metadata = { title: "Edit Media" };

export default async function EditMedia({ params, searchParams }: PageProps<"/admin/media/[id]">) {
  const session = await requireAuthor();
  const [{ id }, { message }] = await Promise.all([params, searchParams]);
  const [m] = await db
    .select({
      id: schema.media.id, url: schema.media.url, filename: schema.media.filename, mimeType: schema.media.mimeType, size: schema.media.size,
      width: schema.media.width, height: schema.media.height, title: schema.media.title, alt: schema.media.alt, caption: schema.media.caption, createdAt: schema.media.createdAt,
      hasData: sql<boolean>`${schema.media.data} is not null`, hasOriginal: sql<boolean>`${schema.media.originalData} is not null`,
    })
    .from(schema.media)
    .where(and(eq(schema.media.id, Number(id)), roleAtLeast(session.role, "editor") ? undefined : eq(schema.media.uploadedBy, session.user.id)))
    .limit(1);
  if (!m) notFound();
  return (
    <div className="wp-wrap">
      <PageHeading title="Edit Media" action={{ label: "Add New Media File", href: "/admin/media/new/" }} />
      {typeof message === "string" && <Notice>{message}</Notice>}
      <div className="editor-layout">
        <div style={{ background: "#fff", border: "1px solid #c3c4c7", padding: 16, textAlign: "center" }}>
          {["image/jpeg", "image/png", "image/webp"].includes(m.mimeType) ? (
            <ImageEditor key={m.url} id={m.id} url={m.url} mimeType={m.mimeType} hasOriginal={m.hasOriginal} isImported={!m.hasData}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.url} alt={m.alt ?? ""} style={{ maxWidth: "100%", maxHeight: "70vh" }} />
            </ImageEditor>
          ) : m.mimeType.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.url} alt={m.alt ?? ""} style={{ maxWidth: "100%", maxHeight: "70vh" }} />
          ) : (
            <p>
              <a href={m.url} target="_blank">{m.filename}</a>
            </p>
          )}
        </div>
        <div className="postbox">
          <div className="inside">
            <AttachmentDetails item={m} />
            <p><Link href="/admin/media/">← Back to Media Library</Link></p>
          </div>
        </div>
      </div>
    </div>
  );
}
