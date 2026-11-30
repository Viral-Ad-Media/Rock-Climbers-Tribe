import { TermsPage } from "../_components/terms-page";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Categories" };

export default async function Categories({ searchParams }: PageProps<"/admin/categories">) {
  await requireStaff();
  return <TermsPage taxonomy="category" params={(await searchParams) as Record<string, string>} />;
}
