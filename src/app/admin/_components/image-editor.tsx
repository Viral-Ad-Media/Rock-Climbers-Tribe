"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { restoreOriginalImage, saveEditedImage } from "../media/actions";

type Rect = { x: number; y: number; w: number; h: number }; // fractions of the working image
const ASPECTS: Record<string, number | null> = { Free: null, "1:1": 1, "4:3": 4 / 3, "3:2": 3 / 2, "16:9": 16 / 9 };

/** WordPress-style "Edit Image": rotate, flip, crop and scale, all in the browser. */
export function ImageEditor({
  id,
  url,
  mimeType,
  hasOriginal,
  isImported,
  children,
}: {
  id: number;
  url: string;
  mimeType: string;
  hasOriginal: boolean;
  isImported: boolean;
  /** The preview shown while the editor is closed */
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [rot, setRot] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [crop, setCrop] = useState<Rect | null>(null);
  const [aspect, setAspect] = useState("Free");
  const [width, setWidth] = useState(0);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!open || img) return;
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = url;
  }, [open, img, url]);

  const turned = rot % 180 !== 0;
  const fullW = img ? (turned ? img.naturalHeight : img.naturalWidth) : 0;
  const fullH = img ? (turned ? img.naturalWidth : img.naturalHeight) : 0;
  const cropW = Math.round((crop?.w ?? 1) * fullW);
  const cropH = Math.round((crop?.h ?? 1) * fullH);
  const outW = width && width < cropW ? width : cropW;
  const outH = Math.round((outW / Math.max(1, cropW)) * cropH);

  /** Draws the rotated/flipped image onto a canvas at the given scale */
  const paint = (target: HTMLCanvasElement, scale: number) => {
    if (!img) return;
    target.width = Math.round(fullW * scale);
    target.height = Math.round(fullH * scale);
    const ctx = target.getContext("2d")!;
    ctx.save();
    ctx.translate(target.width / 2, target.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(img, (-img.naturalWidth * scale) / 2, (-img.naturalHeight * scale) / 2, img.naturalWidth * scale, img.naturalHeight * scale);
    ctx.restore();
  };

  useEffect(() => {
    if (!img || !canvas.current) return;
    const scale = Math.min(1, 640 / Math.max(fullW, fullH));
    paint(canvas.current, scale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, rot, flipH, flipV]);

  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = point(e);
    setCrop(null);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const p = point(e);
    const a = drag.current;
    let w = Math.abs(p.x - a.x);
    let h = Math.abs(p.y - a.y);
    const ratio = ASPECTS[aspect];
    if (ratio) {
      // Ratio is in pixels, so convert through the image's own shape
      const hFromW = (w * fullW) / ratio / fullH;
      if (hFromW <= h) h = hFromW;
      else w = (h * fullH * ratio) / fullW;
    }
    const x = p.x < a.x ? a.x - w : a.x;
    const y = p.y < a.y ? a.y - h : a.y;
    setCrop({ x: Math.max(0, x), y: Math.max(0, y), w: Math.min(w, 1 - Math.max(0, x)), h: Math.min(h, 1 - Math.max(0, y)) });
  };
  const onUp = () => {
    drag.current = null;
    if (crop && (crop.w < 0.02 || crop.h < 0.02)) setCrop(null);
  };

  const reset = () => {
    setRot(0);
    setFlipH(false);
    setFlipV(false);
    setCrop(null);
    setWidth(0);
  };

  const save = () =>
    start(async () => {
      if (!img) return;
      const full = document.createElement("canvas");
      paint(full, 1);
      const out = document.createElement("canvas");
      out.width = outW;
      out.height = outH;
      out.getContext("2d")!.drawImage(full, (crop?.x ?? 0) * fullW, (crop?.y ?? 0) * fullH, cropW, cropH, 0, 0, outW, outH);
      const type = ["image/jpeg", "image/png", "image/webp"].includes(mimeType) ? mimeType : "image/png";
      const blob = await new Promise<Blob | null>((r) => out.toBlob(r, type, 0.9));
      if (!blob) return setMsg({ ok: false, text: "Could not create the edited image." });
      const fd = new FormData();
      fd.append("image", blob, "edited");
      const res = await saveEditedImage(id, fd);
      if (res.error) return setMsg({ ok: false, text: res.error });
      if (res.copy && res.item) {
        router.push(`/admin/media/${res.item.id}/?message=${encodeURIComponent("Saved as a new image. The original WordPress file is unchanged.")}`);
        return;
      }
      setMsg({ ok: true, text: "Image saved. Posts that use it now show the edited version." });
      setOpen(false);
      setImg(null);
      reset();
      router.refresh();
    });

  if (!open) {
    return (
      <>
      {children}
      <p style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 12 }}>
        <button type="button" className="wp-btn" onClick={() => setOpen(true)}>Edit Image</button>
        {hasOriginal && (
          <button
            type="button"
            className="wp-btn"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await restoreOriginalImage(id);
                setMsg(res.error ? { ok: false, text: res.error } : { ok: true, text: "Original image restored." });
                router.refresh();
              })
            }
          >
            Restore original image
          </button>
        )}
        {msg && <span role="status" style={{ width: "100%", color: msg.ok ? "#00a32a" : "#d63638" }}>{msg.text}</span>}
      </p>
      </>
    );
  }

  const sel = crop ? { left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` } : null;

  return (
    <div className="image-editor">
      <div className="image-editor-toolbar">
        <button type="button" className="wp-btn" onClick={() => { setRot((r) => (r + 270) % 360); setCrop(null); }} title="Rotate left">⟲ Rotate left</button>
        <button type="button" className="wp-btn" onClick={() => { setRot((r) => (r + 90) % 360); setCrop(null); }} title="Rotate right">⟳ Rotate right</button>
        <button type="button" className="wp-btn" onClick={() => { setFlipH((f) => !f); setCrop(null); }}>⇋ Flip horizontal</button>
        <button type="button" className="wp-btn" onClick={() => { setFlipV((f) => !f); setCrop(null); }}>⇵ Flip vertical</button>
        <button type="button" className="wp-btn" onClick={reset}>Undo all</button>
      </div>
      <div className="image-editor-body">
        <div className="image-editor-stage">
          {!img && <p>Loading image…</p>}
          <div className="crop-wrap" style={{ display: img ? "inline-block" : "none" }}>
            <canvas ref={canvas} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} style={{ touchAction: "none" }} aria-label="Drag on the image to select an area to crop" />
            {sel && <div className="crop-sel" style={sel} />}
          </div>
          <p className="description">Drag on the image to choose the part to keep.</p>
        </div>
        <aside className="image-editor-side">
          <h3>Crop</h3>
          <label className="stack">
            Aspect ratio
            <select value={aspect} onChange={(e) => { setAspect(e.target.value); setCrop(null); }}>
              {Object.keys(ASPECTS).map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <p className="description">{crop ? `Selection: ${cropW} × ${cropH}px` : "No selection: the whole image is kept."}</p>
          {crop && <button type="button" className="edit-link link-btn" onClick={() => setCrop(null)}>Clear selection</button>}
          <h3>Scale</h3>
          <label className="stack">
            Width (px), up to {cropW}
            <input type="number" min={16} max={cropW} value={width || cropW} onChange={(e) => setWidth(Math.min(cropW, Number(e.target.value) || 0))} />
          </label>
          <p className="description">New size: {outW} × {outH}px</p>
          {isImported && <p className="description">This is an imported WordPress file, so the edit is saved as a new image and the original stays as it is.</p>}
          {msg && !msg.ok && <p style={{ color: "#d63638" }}>{msg.text}</p>}
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button type="button" className="wp-btn wp-btn-primary" onClick={save} disabled={pending || !img}>{pending ? "Saving…" : "Save"}</button>
            <button type="button" className="wp-btn" onClick={() => { setOpen(false); reset(); }}>Cancel</button>
          </div>
        </aside>
      </div>
    </div>
  );
}
