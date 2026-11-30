import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { defaultItems, getMenuById, listMenus, MENU_LOCATIONS, parseLocations, type MenuLocation } from "@/lib/menus";
import { getOptions } from "@/lib/options";
import { requireAdmin } from "@/lib/session";
import { MenuEditor } from "../_components/menu-editor";

export const metadata = { title: "Menus" };

export default async function Menus({ searchParams }: PageProps<"/admin/menus">) {
  await requireAdmin();
  const params = (await searchParams) as Record<string, string | undefined>;
  const [menus, options, pages, posts, categories] = await Promise.all([
    listMenus(),
    getOptions(),
    db.select({ id: schema.post.id, title: schema.post.title, slug: schema.post.slug }).from(schema.post).where(and(eq(schema.post.type, "page"), eq(schema.post.status, "publish"))).orderBy(schema.post.title),
    db.select({ id: schema.post.id, title: schema.post.title, slug: schema.post.slug }).from(schema.post).where(and(eq(schema.post.type, "post"), eq(schema.post.status, "publish"))).orderBy(desc(schema.post.publishedAt)).limit(100),
    db.select({ id: schema.category.id, name: schema.category.name, slug: schema.category.slug }).from(schema.category).orderBy(schema.category.name),
  ]);
  const locations = parseLocations(options.nav_menu_locations);
  const isNew = params.menu === "new" || !menus.length;
  const selected = isNew ? null : await getMenuById(Number(params.menu) || menus[0].id);

  const initial = selected
    ? { id: selected.id, name: selected.name, items: selected.parsed }
    : // First menu: start from the links the site shows today
      { id: null, name: menus.length ? "" : "Main Menu", items: menus.length ? [] : defaultItems() };
  const initialLocations = (Object.keys(MENU_LOCATIONS) as MenuLocation[]).filter((l) =>
    selected ? locations[l] === selected.id : !menus.length && locations[l] === undefined,
  );

  return (
    <div className="wp-wrap">
      <MenuEditor
        key={selected?.id ?? "new"}
        menus={menus.map((m) => ({ id: m.id, name: m.name }))}
        initial={initial}
        initialLocations={initialLocations}
        locationUse={Object.fromEntries((Object.keys(MENU_LOCATIONS) as MenuLocation[]).map((l) => [l, menus.find((m) => m.id === locations[l])?.name ?? null]))}
        usingDefaults={(Object.keys(MENU_LOCATIONS) as MenuLocation[]).filter((l) => locations[l] === undefined)}
        sources={{
          pages: pages.map((p) => ({ label: p.title, url: `/${p.slug}/` })),
          posts: posts.map((p) => ({ label: p.title, url: `/${p.slug}/` })),
          categories: [{ label: "Blog", url: "/blog/" }, ...categories.map((c) => ({ label: c.name, url: `/${c.slug}/` }))],
        }}
        message={params.message}
      />
    </div>
  );
}
