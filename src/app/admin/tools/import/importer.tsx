"use client";

import Link from "next/link";
import { useState } from "react";
import { parseWxr, type TransferData, type TransferPost } from "@/lib/transfer";
import { importPostBatch, importSiteExtras } from "./actions";

type Parsed = { kind: "wxr" | "json"; posts: TransferPost[]; data?: TransferData };
type Totals = { created: number; updated: number; skipped: number; comments: number; errors: string[] };

const MAX_BATCH_BYTES = 2_500_000;
const MAX_BATCH_POSTS = 25;

/** Splits posts into batches that stay under the upload limit for one request */
function batches(posts: TransferPost[]) {
  const out: TransferPost[][] = [];
  let cur: TransferPost[] = [];
  let size = 0;
  for (const p of posts) {
    const n = JSON.stringify(p).length;
    if (cur.length && (size + n > MAX_BATCH_BYTES || cur.length >= MAX_BATCH_POSTS)) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(p);
    size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

async function readFile(file: File): Promise<Parsed> {
  const text = await file.text();
  const head = text.trimStart().slice(0, 200);
  if (head.startsWith("{")) {
    const data = JSON.parse(text) as TransferData;
    if (data.format !== "rock-climbers-tribe-export" || !Array.isArray(data.posts)) throw new Error("This JSON file isn’t a backup from this site.");
    return { kind: "json", posts: data.posts, data };
  }
  if (head.startsWith("<")) {
    const posts = parseWxr(text, new DOMParser());
    return { kind: "wxr", posts };
  }
  throw new Error("Choose a WordPress export (.xml) or a site backup (.json).");
}

export function Importer() {
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [update, setUpdate] = useState(false);
  const [extras, setExtras] = useState(true);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [extraResult, setExtraResult] = useState<Awaited<ReturnType<typeof importSiteExtras>> | null>(null);
  const busy = !!progress && !totals;

  async function onFile(file: File | undefined) {
    setParsed(null);
    setTotals(null);
    setExtraResult(null);
    setProgress(null);
    setError("");
    if (!file) return;
    setFileName(file.name);
    try {
      setParsed(await readFile(file));
    } catch (err) {
      setError((err as Error).message || "That file couldn’t be read.");
    }
  }

  async function run() {
    if (!parsed) return;
    const t: Totals = { created: 0, updated: 0, skipped: 0, comments: 0, errors: [] };
    setTotals(null);
    setExtraResult(null);
    setError("");
    setProgress({ done: 0, total: parsed.posts.length });
    try {
      if (parsed.kind === "json" && extras && parsed.data) {
        const d = parsed.data;
        setExtraResult(await importSiteExtras({ products: d.products, redirects: d.redirects, menus: d.menus, options: d.options, categories: d.categories }));
      }
      let done = 0;
      for (const batch of batches(parsed.posts)) {
        const r = await importPostBatch(batch, update);
        t.created += r.created;
        t.updated += r.updated;
        t.skipped += r.skipped;
        t.comments += r.comments;
        t.errors.push(...r.errors);
        done += batch.length;
        setProgress({ done, total: parsed.posts.length });
      }
      setTotals(t);
    } catch (err) {
      setError(`The import stopped: ${(err as Error).message}. Posts imported so far were kept; run it again to continue.`);
      setTotals(t);
    }
  }

  const posts = parsed?.posts.filter((p) => p.type === "post").length ?? 0;
  const pages = parsed?.posts.filter((p) => p.type === "page").length ?? 0;
  const comments = parsed?.posts.reduce((n, p) => n + (p.comments?.length ?? 0), 0) ?? 0;

  return (
    <div className="postbox" style={{ maxWidth: 720 }}>
      <div className="inside">
        <label htmlFor="import-file" style={{ fontWeight: 600 }}>Choose a file to import</label>
        <p className="description" style={{ marginTop: 2 }}>
          A WordPress export (.xml, from Tools → Export in WordPress) or a site backup (.json, from <Link href="/admin/tools/export/">Tools → Export</Link> here).
        </p>
        <input id="import-file" type="file" accept=".xml,.json,application/xml,text/xml,application/json" disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />

        {error && <div className="wp-notice error" role="alert" style={{ marginTop: 12 }}><p>{error}</p></div>}

        {parsed && (
          <div style={{ marginTop: 14 }}>
            <p>
              <strong>{fileName}</strong> ({parsed.kind === "wxr" ? "WordPress export" : "site backup"}): {posts} {posts === 1 ? "post" : "posts"}, {pages} {pages === 1 ? "page" : "pages"}, {comments}{" "}
              {comments === 1 ? "comment" : "comments"}
              {parsed.kind === "json" && parsed.data && (
                <>
                  , {parsed.data.products?.length ?? 0} products, {parsed.data.redirects?.length ?? 0} redirects, {parsed.data.menus?.length ?? 0} menus
                </>
              )}
              .
            </p>
            <label style={{ display: "block", margin: "6px 0" }}>
              <input type="checkbox" checked={update} onChange={(e) => setUpdate(e.target.checked)} disabled={busy} /> Update posts and pages that already exist (matched by URL slug)
            </label>
            <p className="description" style={{ margin: "0 0 6px 24px" }}>Otherwise they’re skipped. Existing posts keep their revisions, so an update can be undone.</p>
            {parsed.kind === "json" && (
              <label style={{ display: "block", margin: "6px 0" }}>
                <input type="checkbox" checked={extras} onChange={(e) => setExtras(e.target.checked)} disabled={busy} /> Also import products, redirects, menus, widgets and settings
              </label>
            )}
            {parsed.kind === "wxr" && (
              <p className="description">Images stay where they are; posts keep linking to them on the old site. Authors become the name shown on each post.</p>
            )}
            <button type="button" className="wp-btn wp-btn-primary" onClick={run} disabled={busy || !parsed.posts.length} style={{ marginTop: 8 }}>
              {busy ? "Importing…" : "Run Importer"}
            </button>
          </div>
        )}

        {progress && (
          <div style={{ marginTop: 14 }} aria-live="polite">
            <progress max={progress.total || 1} value={progress.done} style={{ width: "100%" }} />
            <p className="description">
              {progress.done} of {progress.total} imported
            </p>
          </div>
        )}

        {totals && (
          <div className={`wp-notice ${totals.errors.length ? "warning" : "success"}`} style={{ marginTop: 12 }}>
            <p>
              <strong>Import finished.</strong> {totals.created} created, {totals.updated} updated, {totals.skipped} skipped (already here), {totals.comments} comments added.
              {extraResult && (
                <>
                  {" "}
                  Also {extraResult.products} products, {extraResult.redirects} new redirects and {extraResult.menus} menus{extraResult.settings ? ", plus settings and widgets" : ""}.
                </>
              )}{" "}
              <Link href="/admin/posts/">View posts</Link>
            </p>
            {!!totals.errors.length && (
              <ul style={{ margin: "4px 0 8px 18px", listStyle: "disc" }}>
                {totals.errors.slice(0, 20).map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
                {totals.errors.length > 20 && <li>…and {totals.errors.length - 20} more</li>}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
