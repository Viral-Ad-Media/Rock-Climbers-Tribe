import { and, count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getOptions } from "@/lib/options";
import { requireContributor } from "@/lib/session";
import { AdminShell } from "./_components/admin-shell";
import "./admin.css";

export const metadata = { title: { default: "Dashboard", template: "%s ‹ Admin" }, robots: { index: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireContributor();
  const [options, [{ pending }]] = await Promise.all([
    getOptions(),
    db.select({ pending: count() }).from(schema.comment).where(and(eq(schema.comment.status, "pending"))),
  ]);
  return (
    <AdminShell
      siteName={options.blogname}
      userName={session.user.name || session.user.email}
      role={session.role}
      pendingComments={pending}
    >
      {children}
    </AdminShell>
  );
}
