"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { MENU_LOCATIONS, parseItems, parseLocations, type MenuItem, type MenuLocation } from "@/lib/menus";
import { getOptions, setOptions } from "@/lib/options";
import { requireAdmin } from "@/lib/session";

export async function saveMenu(input: { id: number | null; name: string; items: MenuItem[]; locations: MenuLocation[] }) {
  await requireAdmin();
  const name = input.name.trim().slice(0, 80);
  if (!name) return { error: "Please give the menu a name." };
  const items = JSON.stringify(parseItems(JSON.stringify(input.items)));

  let id = input.id;
  if (id) await db.update(schema.menu).set({ name, items, updatedAt: new Date() }).where(eq(schema.menu.id, id));
  else id = (await db.insert(schema.menu).values({ name, items }).returning({ id: schema.menu.id }))[0].id;

  const locations = parseLocations((await getOptions()).nav_menu_locations);
  for (const loc of Object.keys(MENU_LOCATIONS) as MenuLocation[]) {
    if (input.locations.includes(loc)) locations[loc] = id;
    else if (locations[loc] === id) locations[loc] = 0;
  }
  await setOptions({ nav_menu_locations: JSON.stringify(locations) });
  revalidatePath("/", "layout");
  return { ok: true as const, id, message: `${name} has been updated.` };
}

export async function deleteMenu(id: number) {
  await requireAdmin();
  await db.delete(schema.menu).where(eq(schema.menu.id, id));
  const locations = parseLocations((await getOptions()).nav_menu_locations);
  for (const loc of Object.keys(locations) as MenuLocation[]) if (locations[loc] === id) locations[loc] = 0;
  await setOptions({ nav_menu_locations: JSON.stringify(locations) });
  revalidatePath("/", "layout");
}
