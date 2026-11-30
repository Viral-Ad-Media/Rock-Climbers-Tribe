"use client";

import { useEffect, useState } from "react";
import { buttonHtml, columnsHtml, embedHtml } from "./blocks";

export type BlockKind = "gallery" | "columns" | "button" | "embed";

/** Small settings dialog for blocks that need input before they are inserted. */
export function BlockDialog({
  kind,
  onClose,
  onInsert,
  onChooseImages,
}: {
  kind: BlockKind;
  onClose: () => void;
  onInsert: (html: string) => void;
  onChooseImages: (columns: number) => void;
}) {
  const [text, setText] = useState("Check Price");
  const [url, setUrl] = useState("");
  const [style, setStyle] = useState<"fill" | "outline">("fill");
  const [align, setAlign] = useState<"center" | "left">("center");
  const [cols, setCols] = useState(kind === "gallery" ? 3 : 2);
  const [error, setError] = useState("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const title = { gallery: "Gallery", columns: "Columns", button: "Button", embed: "Embed a video" }[kind];
  const submit = () => {
    if (kind === "gallery") return onChooseImages(cols);
    if (kind === "columns") return onInsert(columnsHtml(cols));
    if (kind === "button") {
      if (!text.trim() || !url.trim()) return setError("Add the button text and link.");
      return onInsert(buttonHtml(text.trim(), url.trim(), style, align));
    }
    const html = embedHtml(url);
    if (!html) return setError("Paste a YouTube or Vimeo link.");
    onInsert(html);
  };

  return (
    <>
      <div className="media-modal-backdrop" onClick={onClose} />
      <div className="block-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {(kind === "gallery" || kind === "columns") && (
          <fieldset className="block-choice">
            <legend>{kind === "gallery" ? "Images per row" : "Number of columns"}</legend>
            {[2, 3, 4].map((n) => (
              <label key={n} className={cols === n ? "on" : ""}>
                <input type="radio" name="cols" checked={cols === n} onChange={() => setCols(n)} />
                <span className="cols-preview" aria-hidden="true">
                  {Array.from({ length: n }, (_, i) => (
                    <i key={i} />
                  ))}
                </span>
                {n}
              </label>
            ))}
          </fieldset>
        )}
        {kind === "button" && (
          <>
            <label className="stack">
              Button text
              <input type="text" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
            </label>
            <label className="stack">
              Link (a /slug/, a full URL, or an affiliate /go/product/ link)
              <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
            </label>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <label className="stack">
                Style
                <select value={style} onChange={(e) => setStyle(e.target.value as "fill")}>
                  <option value="fill">Fill</option>
                  <option value="outline">Outline</option>
                </select>
              </label>
              <label className="stack">
                Alignment
                <select value={align} onChange={(e) => setAlign(e.target.value as "center")}>
                  <option value="center">Center</option>
                  <option value="left">Left</option>
                </select>
              </label>
            </div>
            <div className="article" style={{ padding: "8px 0" }}>
              <p className={align === "left" ? "cta-left" : "cta"} style={{ margin: 0 }}>
                <span className={`btn${style === "outline" ? " btn-outline" : ""}`}>{text || "Button"}</span>
              </p>
            </div>
          </>
        )}
        {kind === "embed" && (
          <label className="stack">
            YouTube or Vimeo link
            <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" autoFocus />
          </label>
        )}
        {error && <p style={{ color: "#d63638", margin: "4px 0" }}>{error}</p>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
          <button type="button" className="wp-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="wp-btn wp-btn-primary" onClick={submit}>
            {kind === "gallery" ? "Choose Images" : "Insert"}
          </button>
        </div>
      </div>
    </>
  );
}
