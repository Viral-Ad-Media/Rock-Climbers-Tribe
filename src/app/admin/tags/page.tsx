import { TermsPage } from "../_components/terms-page";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Tags" };

export default async function Tags({ searchParams }: PageProps<"/admin/tags">) {
  await requireStaff();
  return <TermsPage taxonomy="tag" params={(await searchParams) as Record<string, string>} />;
}
