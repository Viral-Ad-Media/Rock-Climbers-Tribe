import { requireAdmin } from "@/lib/session";
import { PageHeading } from "../../_components/ui";

export const metadata = { title: "Export" };

export default async function ExportPage() {
  await requireAdmin();
  return (
    <div className="wp-wrap">
      <PageHeading title="Export" />
      <p>When you click the button below, a file is downloaded to your computer.</p>
      <form method="get" action="/admin/tools/export/download/" className="postbox" style={{ maxWidth: 640 }}>
        <div className="inside">
          <fieldset className="menu-settings">
            <legend>Choose what to export</legend>
            <label><input type="radio" name="content" value="all" defaultChecked /> All content</label>
            <p className="description" style={{ margin: "0 0 6px 24px" }}>
              Posts, pages, comments, categories and tags. The site backup format also includes affiliate products, redirects, menus, widgets and settings.
            </p>
            <label><input type="radio" name="content" value="post" /> Posts</label>
            <label><input type="radio" name="content" value="page" /> Pages</label>
          </fieldset>
          <fieldset className="menu-settings" style={{ marginTop: 14 }}>
            <legend>Format</legend>
            <label><input type="radio" name="format" value="json" defaultChecked /> Site backup (.json) — for importing back into this site</label>
            <label><input type="radio" name="format" value="wxr" /> WordPress (.xml) — for WordPress’s own importer (posts, pages, comments, terms)</label>
          </fieldset>
          <p className="description">Media files aren’t included; posts keep linking to them by URL.</p>
          <button className="wp-btn wp-btn-primary" style={{ marginTop: 8 }}>Download Export File</button>
        </div>
      </form>
    </div>
  );
}
