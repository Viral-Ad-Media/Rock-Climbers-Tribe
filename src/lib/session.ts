import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { ROLES, roleAtLeast, roleOf, type Role } from "./roles";

export { ROLES, roleAtLeast, roleOf, type Role };

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

async function requireRole(min: Role) {
  const session = await getSession();
  if (!session) redirect("/sign-in/?next=/admin/");
  const role = roleOf(session.user);
  if (!roleAtLeast(role, "contributor")) redirect("/?error=forbidden");
  if (!roleAtLeast(role, min)) redirect("/admin/?error=forbidden");
  return { ...session, role };
}

/** Anyone allowed into the admin: contributors and up. They write posts but can only touch their own. */
export async function requireContributor() {
  return requireRole("contributor");
}

/** Authors and up: can publish their own posts and upload media. */
export async function requireAuthor() {
  return requireRole("author");
}

/** Editors and admins: can manage every post, page, category, comment and product. */
export async function requireStaff() {
  return requireRole("editor");
}

/** Administrators only: users, settings, menus, widgets, redirects and tools. */
export async function requireAdmin() {
  return requireRole("admin");
}

/** Whether this user may edit the given post (editors can edit everything, authors and contributors only their own). */
export function canEditPost(session: { user: { id: string }; role: Role }, post: { authorId: string | null; status: string; type: string }) {
  if (roleAtLeast(session.role, "editor")) return true;
  if (post.type !== "post" || post.authorId !== session.user.id) return false;
  // Contributors can't edit a post once it has been published
  if (session.role === "contributor" && (post.status === "publish" || post.status === "private")) return false;
  return true;
}
