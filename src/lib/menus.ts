import "server-only";
import { desc, eq } from "drizzle-orm";
import { cache } from "react";
import { db, schema } from "@/db";
import { mainNav } from "@/components/nav";
import { getOptions, OPTION_DEFAULTS } from "./options";
import { sanitizeArticleHtml } from "./sanitize";

export type MenuItem = {
  id: string;
  label: string;
  url: string;
  /** Where it came from in the admin ("custom" links, or a post/page/category picked from the list) */
  kind: "custom" | "post" | "page" | "category";
  newTab?: boolean;
};

export const MENU_LOCATIONS = {
  primary: "Header menu",
  footer: "Footer menu",
} as const;
export type MenuLocation = keyof typeof MENU_LOCATIONS;

/** What the site showed before menus were editable, used until a menu is saved for the location */
const defaultItems = (): MenuItem[] => mainNav.map((n, i) => ({ id: `d${i}`, label: n.label, url: n.href, kind: "custom" }));

export function parseItems(json: string | null | undefined): MenuItem[] {
  try {
    const arr = JSON.parse(json || "[]");
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x.label === "string" && typeof x.url === "string")
      .map((x, i) => ({
        id: String(x.id ?? i),
        label: x.label.slice(0, 120),
        url: safeUrl(x.url),
        kind: ["post", "page", "category"].includes(x.kind) ? x.kind : "custom",
        newTab: !!x.newTab,
      }));
  } catch {
    return [];
  }
}

/** Only relative paths, http(s) and mailto links */
export function safeUrl(url: string) {
  const u = String(url).trim();
  if (/^(https?:\/\/|mailto:|\/|#)/i.test(u)) return u;
  return `/${u.replace(/^\/+/, "")}`;
}

export function parseLocations(json: string): Partial<Record<MenuLocation, number>> {
  try {
    const data = JSON.parse(json || "{}");
    const out: Partial<Record<MenuLocation, number>> = {};
    for (const loc of Object.keys(MENU_LOCATIONS) as MenuLocation[]) if (data[loc] !== undefined) out[loc] = Number(data[loc]) || 0;
    return out;
  } catch {
    return {};
  }
}

export const getLocationMenu = cache(async (location: MenuLocation): Promise<MenuItem[]> => {
  const locations = parseLocations((await getOptions()).nav_menu_locations);
  const id = locations[location];
  // Until a menu is assigned to a location, the site keeps its original links
  if (id === undefined) return defaultItems();
  if (!id) return [];
  try {
    const [row] = await db.select().from(schema.menu).where(eq(schema.menu.id, id)).limit(1);
    return row ? parseItems(row.items) : [];
  } catch {
    return defaultItems();
  }
});

export { defaultItems };

export async function listMenus() {
  return db.select().from(schema.menu).orderBy(desc(schema.menu.updatedAt));
}

export async function getMenuById(id: number) {
  const [row] = await db.select().from(schema.menu).where(eq(schema.menu.id, id)).limit(1);
  return row ? { ...row, parsed: parseItems(row.items) } : null;
}

/* ------------------------------------------------------------------ */
/* Widgets                                                             */
/* ------------------------------------------------------------------ */

export const WIDGET_AREAS = {
  footer_about: { label: "Footer – About", hint: "Under the logo in the first footer column." },
  footer_2: { label: "Footer – Column 2", hint: "Second footer column." },
  footer_3: { label: "Footer – Column 3", hint: "Third footer column." },
  footer_bottom: { label: "Footer – Bottom bar", hint: "The small print under the footer. {year} and {site} are filled in." },
} as const;
export type WidgetArea = keyof typeof WIDGET_AREAS;

export const WIDGET_TYPES = {
  text: "Text",
  menu: "Navigation Menu",
  recent_posts: "Recent Posts",
  categories: "Categories",
  meta: "Search & Account links",
} as const;
export type WidgetType = keyof typeof WIDGET_TYPES;

export type Widget = {
  id: string;
  type: WidgetType;
  title: string;
  /** text: HTML */
  content?: string;
  /** menu: a menu id, or "location:footer" for whatever menu is in that location */
  menu?: string;
  /** recent_posts: how many */
  count?: number;
};
export type Widgets = Record<WidgetArea, Widget[]>;

export function defaultWidgets(description: string): Widgets {
  return {
    footer_about: [{ id: "w1", type: "text", title: "", content: `<p>${description}</p>` }],
    footer_2: [{ id: "w2", type: "menu", title: "Explore", menu: "location:footer" }],
    footer_3: [{ id: "w3", type: "meta", title: "Site" }],
    footer_bottom: [
      {
        id: "w4",
        type: "text",
        title: "",
        content:
          "<p>As an Amazon Associate we earn from qualifying purchases. Some links on this site are affiliate links, which means we may earn a small commission at no extra cost to you. © {year} {site}.</p>",
      },
    ],
  };
}

export function parseWidgets(json: string, description: string): Widgets {
  const out = defaultWidgets(description);
  if (!json) return out;
  try {
    const data = JSON.parse(json) as Partial<Widgets>;
    for (const area of Object.keys(WIDGET_AREAS) as WidgetArea[]) {
      const list = data[area];
      if (!Array.isArray(list)) continue;
      out[area] = list
        .filter((w) => w && w.type in WIDGET_TYPES)
        .map((w, i) => ({
          id: String(w.id ?? `${area}-${i}`),
          type: w.type,
          title: String(w.title ?? "").slice(0, 120),
          content: w.type === "text" ? sanitizeArticleHtml(String(w.content ?? "")) : undefined,
          menu: w.type === "menu" ? String(w.menu ?? "location:footer") : undefined,
          count: w.type === "recent_posts" ? Math.min(10, Math.max(1, Number(w.count) || 5)) : undefined,
        }));
    }
  } catch {}
  return out;
}

export const getWidgets = cache(async (): Promise<Widgets> => {
  const options = await getOptions();
  return parseWidgets(options.widgets, options.site_description || OPTION_DEFAULTS.site_description);
});
