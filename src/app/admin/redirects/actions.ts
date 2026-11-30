"use server";

import { eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { isValidRegex, normalizeSource, REDIRECT_TYPES } from "@/lib/redirects";
import { requireAdmin } from "@/lib/session";

/** Tells the deploy-time seo-sync to stop re-adding the seed redirects (the admin owns them now) */
async function markManaged() {
  await db.insert(schema.option).values({ key: "redirects_managed", value: "1" }).onConflictDoNothing();
}

const back = (msg: string, extra = "") => redirect(`/admin/redirects/?message=${encodeURIComponent(msg)}${extra}`);
const fail = (msg: string, original: string) =>
  redirect(`/admin/redirects/?error=${encodeURIComponent(msg)}${original ? `&edit=${encodeURIComponent(original)}` : "&new=1"}`);

export async function saveRedirect(form: FormData) {
  await requireAdmin();
  const original = String(form.get("original") ?? "");
  const matchType = form.get("matchType") === "regex" ? "regex" : "exact";
  const rawSource = String(form.get("source") ?? "").trim();
  const source = matchType === "regex" ? rawSource : normalizeSource(rawSource);
  const type = Number(form.get("type"));
  const destination = String(form.get("destination") ?? "").trim();
  const enabled = form.get("enabled") !== "0";

  if (!source) fail("Add the source URL to redirect from.", original);
  if (matchType === "regex" && !isValidRegex(source)) fail("That regular expression isn't valid.", original);
  if (!(type in REDIRECT_TYPES)) fail("Choose a redirection type.", original);
  if (type < 400 && !destination) fail("Add the destination URL.", original);
  if (type < 400 && matchType === "exact" && normalizeSource(destination) === source && !/^https?:/i.test(destination)) {
    fail("The source and destination are the same, which would loop forever.", original);
  }
  if (source !== original) {
    const [clash] = await db.select({ s: schema.redirect.source }).from(schema.redirect).where(eq(schema.redirect.source, source)).limit(1);
    if (clash) fail(`A redirect from “${source}” already exists. Edit that one instead.`, original);
  }

  const values = { source, destination: type >= 400 ? "" : destination, type, matchType, enabled };
  await markManaged();
  if (original) await db.update(schema.redirect).set(values).where(eq(schema.redirect.source, original));
  else await db.insert(schema.redirect).values(values);
  back(original ? "Redirect updated. It goes live within 30 seconds." : "Redirect added. It goes live within 30 seconds.");
}

export async function bulkRedirectAction(form: FormData) {
  await requireAdmin();
  const action = String(form.get("action") || form.get("action2") || "");
  const ids = form.getAll("ids").map(String).filter(Boolean);
  if (!ids.length || !action) back("Nothing was selected.");
  await markManaged();
  const where = inArray(schema.redirect.source, ids);
  if (action === "delete") await db.delete(schema.redirect).where(where);
  else if (action === "activate") await db.update(schema.redirect).set({ enabled: true }).where(where);
  else if (action === "deactivate") await db.update(schema.redirect).set({ enabled: false }).where(where);
  else if (action === "reset") await db.update(schema.redirect).set({ hits: 0, lastHitAt: null }).where(where);
  const label: Record<string, string> = { delete: "deleted", activate: "activated", deactivate: "deactivated", reset: "hit counts reset" };
  back(`${ids.length} redirect(s) ${label[action] ?? "updated"}.`);
}

export async function deleteRedirect(form: FormData) {
  await requireAdmin();
  const source = String(form.get("source") ?? "");
  await markManaged();
  await db.delete(schema.redirect).where(eq(schema.redirect.source, source));
  back("Redirect deleted.");
}
