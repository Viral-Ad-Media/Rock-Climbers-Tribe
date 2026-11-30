import { EditorPage } from "../../_components/editor-page";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Add New Page" };

export default async function NewPage() {
  await requireStaff();
  return <EditorPage type="page" />;
}
