/**
 * Import/export format shared by Tools > Export, Tools > Import and the browser-side
 * WordPress (WXR) reader. No server-only imports.
 */

export type TransferTerm = { slug: string; name: string; description?: string | null };
export type TransferComment = {
  authorName: string;
  authorEmail?: string | null;
  authorUrl?: string | null;
  content: string;
  status: string;
  createdAt: string;
};
export type TransferPost = {
  slug: string;
  type: "post" | "page";
  title: string;
  content: string;
  excerpt?: string | null;
  status: string;
  lang?: string;
  author?: string | null;
  coverImage?: string | null;
  coverImageAlt?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  focusKeyword?: string | null;
  canonicalUrl?: string | null;
  robotsNoindex?: boolean;
  commentStatus?: string;
  publishedAt?: string | null;
  updatedAt?: string | null;
  wpId?: number | null;
  categories: TransferTerm[];
  tags: TransferTerm[];
  comments?: TransferComment[];
};
export type TransferData = {
  format: "rock-climbers-tribe-export";
  version: 1;
  exportedAt: string;
  posts: TransferPost[];
  categories?: TransferTerm[];
  tags?: TransferTerm[];
  products?: Record<string, unknown>[];
  redirects?: { source: string; destination: string; type?: number; matchType?: string; enabled?: boolean }[];
  menus?: { id: number; name: string; items: string }[];
  options?: Record<string, string>;
};

const BLOCK =
  "table|thead|tfoot|caption|col|colgroup|tbody|tr|td|th|div|dl|dd|dt|ul|ol|li|pre|blockquote|address|p|h[1-6]|hr|section|article|aside|header|footer|nav|figure|figcaption|details|summary|iframe";

/** WordPress's wpautop(): wraps loose text in paragraphs (WXR content is stored without them) */
export function wpautop(text: string): string {
  if (!text.trim()) return "";
  let s = text.replace(/\r\n|\r/g, "\n");
  s = s.replace(new RegExp(`(<(?:${BLOCK})[\\s/>])`, "gi"), "\n\n$1");
  s = s.replace(new RegExp(`(</(?:${BLOCK})>)`, "gi"), "$1\n\n");
  s = s.replace(/\n\s*\n+/g, "\n\n");
  return s
    .split(/\n\s*\n/)
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => (new RegExp(`^</?(?:${BLOCK})[\\s/>]`, "i").test(c) ? c : `<p>${c.replace(/\n/g, "<br />\n")}</p>`))
    .join("\n");
}

/** Block-editor comments and shortcodes out, paragraphs in */
export function cleanWordPressContent(raw: string) {
  return wpautop(raw.replace(/<!--\s*\/?wp:[\s\S]*?-->/g, "").replace(/\[\/?[a-z][\w-]*[^\]]*\]/gi, ""));
}

const STATUS_MAP: Record<string, string> = { publish: "publish", draft: "draft", pending: "pending", private: "private", future: "publish", trash: "trash" };

/**
 * Reads a WordPress export file (Tools > Export in WordPress, a .xml "WXR" file).
 * Runs in the browser with DOMParser so big files never have to be uploaded whole.
 */
export function parseWxr(xml: string, parser: DOMParser): TransferPost[] {
  const doc = parser.parseFromString(xml, "text/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("This doesn't look like a valid WordPress export file.");
  const text = (el: Element, tag: string) => el.getElementsByTagName(tag)[0]?.textContent ?? "";
  const posts: TransferPost[] = [];
  for (const item of Array.from(doc.getElementsByTagName("item"))) {
    const type = text(item, "wp:post_type");
    if (type !== "post" && type !== "page") continue;
    const status = STATUS_MAP[text(item, "wp:status")];
    if (!status || status === "trash") continue;
    const cats: TransferTerm[] = [];
    const tags: TransferTerm[] = [];
    for (const c of Array.from(item.getElementsByTagName("category"))) {
      const term = { slug: c.getAttribute("nicename") ?? "", name: c.textContent ?? "" };
      if (!term.slug) continue;
      if (c.getAttribute("domain") === "category") cats.push(term);
      if (c.getAttribute("domain") === "post_tag") tags.push(term);
    }
    const meta: Record<string, string> = {};
    for (const m of Array.from(item.getElementsByTagName("wp:postmeta"))) meta[text(m, "wp:meta_key")] = text(m, "wp:meta_value");
    const comments: TransferComment[] = Array.from(item.getElementsByTagName("wp:comment"))
      .filter((c) => text(c, "wp:comment_type") === "" || text(c, "wp:comment_type") === "comment")
      .map((c) => ({
        authorName: text(c, "wp:comment_author") || "Anonymous",
        authorEmail: text(c, "wp:comment_author_email") || null,
        authorUrl: text(c, "wp:comment_author_url") || null,
        content: text(c, "wp:comment_content"),
        status: text(c, "wp:comment_approved") === "1" ? "approved" : text(c, "wp:comment_approved") === "spam" ? "spam" : "pending",
        createdAt: (text(c, "wp:comment_date_gmt") || text(c, "wp:comment_date")).replace(" ", "T") + "Z",
      }));
    const date = text(item, "wp:post_date_gmt");
    const slug = text(item, "wp:post_name") || text(item, "title").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!slug) continue;
    posts.push({
      slug: decodeURIComponent(slug),
      type,
      title: text(item, "title") || "(no title)",
      content: cleanWordPressContent(text(item, "content:encoded")),
      excerpt: text(item, "excerpt:encoded") || null,
      status,
      author: text(item, "dc:creator") || null,
      publishedAt: date && !date.startsWith("0000") ? date.replace(" ", "T") + "Z" : null,
      seoTitle: meta.rank_math_title || meta._yoast_wpseo_title || null,
      seoDescription: meta.rank_math_description || meta._yoast_wpseo_metadesc || null,
      focusKeyword: meta.rank_math_focus_keyword || meta._yoast_wpseo_focuskw || null,
      commentStatus: text(item, "wp:comment_status") === "open" ? "open" : "closed",
      wpId: Number(text(item, "wp:post_id")) || null,
      categories: cats,
      tags,
      comments,
    });
  }
  return posts;
}

const x = (s: string | null | undefined) => (s ?? "").replace(/]]>/g, "]]]]><![CDATA[>");
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const wpDate = (iso: string | null | undefined) => (iso ? new Date(iso).toISOString().slice(0, 19).replace("T", " ") : "0000-00-00 00:00:00");

/** Writes a WordPress eXtended RSS file that WordPress's own importer can read */
export function toWxr(data: TransferData, site: { name: string; url: string }) {
  const items = data.posts
    .map((p, i) => {
      const terms = [
        ...p.categories.map((c) => `<category domain="category" nicename="${esc(c.slug)}"><![CDATA[${x(c.name)}]]></category>`),
        ...p.tags.map((t) => `<category domain="post_tag" nicename="${esc(t.slug)}"><![CDATA[${x(t.name)}]]></category>`),
      ].join("\n\t\t");
      const comments = (p.comments ?? [])
        .map(
          (c, j) => `<wp:comment>
\t\t\t<wp:comment_id>${i * 1000 + j + 1}</wp:comment_id>
\t\t\t<wp:comment_author><![CDATA[${x(c.authorName)}]]></wp:comment_author>
\t\t\t<wp:comment_author_email><![CDATA[${x(c.authorEmail)}]]></wp:comment_author_email>
\t\t\t<wp:comment_author_url>${esc(c.authorUrl ?? "")}</wp:comment_author_url>
\t\t\t<wp:comment_date_gmt>${wpDate(c.createdAt)}</wp:comment_date_gmt>
\t\t\t<wp:comment_content><![CDATA[${x(c.content)}]]></wp:comment_content>
\t\t\t<wp:comment_approved>${c.status === "approved" ? "1" : c.status === "spam" ? "spam" : "0"}</wp:comment_approved>
\t\t\t<wp:comment_type>comment</wp:comment_type>
\t\t</wp:comment>`,
        )
        .join("\n\t\t");
      const meta = [
        ["rank_math_title", p.seoTitle],
        ["rank_math_description", p.seoDescription],
        ["rank_math_focus_keyword", p.focusKeyword],
      ]
        .filter(([, v]) => v)
        .map(([k, v]) => `<wp:postmeta><wp:meta_key><![CDATA[${k}]]></wp:meta_key><wp:meta_value><![CDATA[${x(v)}]]></wp:meta_value></wp:postmeta>`)
        .join("\n\t\t");
      return `\t<item>
\t\t<title><![CDATA[${x(p.title)}]]></title>
\t\t<link>${esc(`${site.url}/${p.slug}/`)}</link>
\t\t<dc:creator><![CDATA[${x(p.author ?? "admin")}]]></dc:creator>
\t\t<content:encoded><![CDATA[${x(p.content)}]]></content:encoded>
\t\t<excerpt:encoded><![CDATA[${x(p.excerpt)}]]></excerpt:encoded>
\t\t<wp:post_id>${p.wpId ?? i + 1}</wp:post_id>
\t\t<wp:post_date_gmt>${wpDate(p.publishedAt)}</wp:post_date_gmt>
\t\t<wp:comment_status>${p.commentStatus === "open" ? "open" : "closed"}</wp:comment_status>
\t\t<wp:post_name><![CDATA[${x(p.slug)}]]></wp:post_name>
\t\t<wp:status>${p.status}</wp:status>
\t\t<wp:post_type>${p.type}</wp:post_type>
\t\t${terms}
\t\t${meta}
\t\t${comments}
\t</item>`;
    })
    .join("\n");
  const cats = (data.categories ?? [])
    .map((c) => `\t<wp:category><wp:category_nicename>${esc(c.slug)}</wp:category_nicename><wp:cat_name><![CDATA[${x(c.name)}]]></wp:cat_name></wp:category>`)
    .join("\n");
  const tags = (data.tags ?? [])
    .map((t) => `\t<wp:tag><wp:tag_slug>${esc(t.slug)}</wp:tag_slug><wp:tag_name><![CDATA[${x(t.name)}]]></wp:tag_name></wp:tag>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:wfw="http://wellformedweb.org/CommentAPI/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:wp="http://wordpress.org/export/1.2/">
<channel>
\t<title>${esc(site.name)}</title>
\t<link>${esc(site.url)}</link>
\t<wp:wxr_version>1.2</wp:wxr_version>
\t<wp:base_site_url>${esc(site.url)}</wp:base_site_url>
\t<wp:base_blog_url>${esc(site.url)}</wp:base_blog_url>
${cats}
${tags}
${items}
</channel>
</rss>
`;
}
