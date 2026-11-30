import { PostsList } from "../_components/posts-list";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Pages" };

export default async function PagesPage({ searchParams }: PageProps<"/admin/pages">) {
  await requireStaff();
  return <PostsList type="page" params={(await searchParams) as Record<string, string>} />;
}
