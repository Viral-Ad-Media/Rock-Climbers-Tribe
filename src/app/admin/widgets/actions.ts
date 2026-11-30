"use server";

import { revalidatePath } from "next/cache";
import { parseWidgets, type Widgets } from "@/lib/menus";
import { getOptions, setOptions } from "@/lib/options";
import { requireAdmin } from "@/lib/session";

export async function saveWidgets(widgets: Widgets) {
  await requireAdmin();
  const options = await getOptions();
  // Re-parse to validate and sanitize every widget before storing it
  const clean = parseWidgets(JSON.stringify(widgets), options.site_description);
  await setOptions({ widgets: JSON.stringify(clean) });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function resetWidgets() {
  await requireAdmin();
  await setOptions({ widgets: "" });
  revalidatePath("/", "layout");
}
