/** WordPress user roles, lowest to highest. Shared by server and client code. */
export const ROLES = {
  admin: "Administrator",
  editor: "Editor",
  author: "Author",
  contributor: "Contributor",
  member: "Subscriber",
} as const;
export type Role = keyof typeof ROLES;

const RANK: Record<Role, number> = { member: 0, contributor: 1, author: 2, editor: 3, admin: 4 };

export const roleOf = (user: unknown): Role => {
  const r = (user as { role?: string })?.role;
  return r && r in RANK ? (r as Role) : "member";
};

export function roleAtLeast(role: Role, min: Role) {
  return RANK[role] >= RANK[min];
}

/** What each role can do, shown on the Users screen */
export const ROLE_SUMMARY: Record<Role, string> = {
  admin: "Everything, including users, settings, menus, widgets, redirects and import/export.",
  editor: "All posts, pages, media, categories, comments and affiliate products.",
  author: "Writes, publishes and edits their own posts, and uploads media.",
  contributor: "Writes and edits their own drafts and submits them for review. Can't publish or upload.",
  member: "Can comment and manage their own account. No admin access.",
};
