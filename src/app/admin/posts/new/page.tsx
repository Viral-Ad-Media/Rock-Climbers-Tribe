import { EditorPage } from "../../_components/editor-page";
import { requireContributor } from "@/lib/session";

export const metadata = { title: "Add New Post" };

export default async function NewPost() {
  await requireContributor();
  return <EditorPage type="post" />;
}
