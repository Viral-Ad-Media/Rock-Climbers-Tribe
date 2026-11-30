import { requireAdmin } from "@/lib/session";
import { PageHeading } from "../../_components/ui";
import { Importer } from "./importer";

export const metadata = { title: "Import" };

export default async function ImportPage() {
  await requireAdmin();
  return (
    <div className="wp-wrap">
      <PageHeading title="Import" />
      <p>Bring posts and pages in from a WordPress export file or from a backup of this site.</p>
      <Importer />
    </div>
  );
}
