"use server";

import { revalidatePath } from "next/cache";
import type { TransferData, TransferPost } from "@/lib/transfer";
import { importExtras, importPosts, type ImportResult } from "@/lib/transfer-server";
import { requireAdmin } from "@/lib/session";

/** One batch of posts from the browser (the file is read client-side so large exports stay under the request limit) */
export async function importPostBatch(posts: TransferPost[], update: boolean): Promise<ImportResult> {
  const session = await requireAdmin();
  if (!Array.isArray(posts) || posts.length > 50) return { created: 0, updated: 0, skipped: 0, comments: 0, errors: ["Batch too large."] };
  const result = await importPosts(posts, { update: !!update, userId: session.user.id, userName: session.user.name });
  revalidatePath("/", "layout");
  return result;
}

export async function importSiteExtras(data: Pick<TransferData, "products" | "redirects" | "menus" | "options" | "categories">) {
  await requireAdmin();
  const result = await importExtras(data);
  revalidatePath("/", "layout");
  return result;
}
