import { PostsList } from "../_components/posts-list";
import { requireContributor, roleAtLeast } from "@/lib/session";

export const metadata = { title: "Posts" };

export default async function PostsPage({ searchParams }: PageProps<"/admin/posts">) {
  const session = await requireContributor();
  return (
    <PostsList
      type="post"
      params={(await searchParams) as Record<string, string>}
      ownerId={roleAtLeast(session.role, "editor") ? undefined : session.user.id}
      canPublish={session.role !== "contributor"}
    />
  );
}
