/** HTML snippets for the editor's "Add Block" menu. Everything here passes sanitizeArticleHtml. */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function galleryHtml(images: { url: string; alt: string | null; width: number | null; height: number | null }[], columns: number) {
  const cols = Math.min(4, Math.max(2, columns || 3));
  const imgs = images
    .map((m) => `<img src="${esc(m.url)}" alt="${esc(m.alt ?? "")}"${m.width ? ` width="${m.width}" height="${m.height}"` : ""} />`)
    .join("");
  return `<figure class="gallery cols-${cols}">${imgs}</figure>`;
}

export function columnsHtml(n: number) {
  const cols = Array.from({ length: n }, (_, i) => `<div class="wp-col"><h3>Column ${i + 1}</h3><p>Write something here.</p></div>`).join("");
  return `<div class="wp-cols">${cols}</div><p></p>`;
}

export function buttonHtml(text: string, url: string, style: "fill" | "outline", align: "center" | "left") {
  return `<p class="${align === "left" ? "cta-left" : "cta"}"><a class="btn${style === "outline" ? " btn-outline" : ""}" href="${esc(url)}">${esc(text)}</a></p>`;
}

/** YouTube or Vimeo link -> privacy-friendly embed, or null if the URL isn't one */
export function embedHtml(url: string) {
  const yt = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) {
    return `<figure class="video"><iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}" title="YouTube video" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></figure>`;
  }
  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) {
    return `<figure class="video"><iframe src="https://player.vimeo.com/video/${vimeo[1]}" title="Vimeo video" allow="fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></figure>`;
  }
  return null;
}

export const faqHtml = () => `<details><summary>Question?</summary><p>Answer.</p></details>`;

export const tableHtml = (rows = 3, cols = 3) =>
  `<div class="table-wrap"><table><thead><tr>${Array.from({ length: cols }, (_, i) => `<th>Heading ${i + 1}</th>`).join("")}</tr></thead><tbody>${Array.from(
    { length: rows - 1 },
    () => `<tr>${Array.from({ length: cols }, () => "<td>—</td>").join("")}</tr>`,
  ).join("")}</tbody></table></div>`;

export const spacerHtml = () => `<div class="spacer"></div>`;
