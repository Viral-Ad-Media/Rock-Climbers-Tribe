import { getWidgets, listMenus, WIDGET_AREAS, WIDGET_TYPES } from "@/lib/menus";
import { requireAdmin } from "@/lib/session";
import { WidgetsEditor } from "../_components/widgets-editor";

export const metadata = { title: "Widgets" };

export default async function WidgetsPage() {
  await requireAdmin();
  const [widgets, menus] = await Promise.all([getWidgets(), listMenus()]);
  return (
    <div className="wp-wrap">
      <WidgetsEditor
        initial={widgets}
        areas={WIDGET_AREAS}
        types={WIDGET_TYPES}
        menus={[
          { value: "location:primary", label: "Whatever is in the Header menu location" },
          { value: "location:footer", label: "Whatever is in the Footer menu location" },
          ...menus.map((m) => ({ value: String(m.id), label: m.name })),
        ]}
      />
    </div>
  );
}
