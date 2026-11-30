import { UploadScreen } from "../../_components/upload-screen";
import { PageHeading } from "../../_components/ui";
import { requireAuthor } from "@/lib/session";

export const metadata = { title: "Upload New Media" };

export default async function NewMedia() {
  await requireAuthor();
  return (
    <div className="wp-wrap">
      <PageHeading title="Upload New Media" />
      <UploadScreen />
    </div>
  );
}
