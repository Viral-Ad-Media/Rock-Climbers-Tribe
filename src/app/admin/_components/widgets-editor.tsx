"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Widget, WidgetArea, Widgets, WidgetType } from "@/lib/menus";
import { resetWidgets, saveWidgets } from "../widgets/actions";

const uid = () => `w${Math.random().toString(36).slice(2, 9)}`;

export function WidgetsEditor({
  initial,
  areas,
  types,
  menus,
}: {
  initial: Widgets;
  areas: Record<WidgetArea, { label: string; hint: string }>;
  types: Record<WidgetType, string>;
  menus: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [widgets, setWidgets] = useState<Widgets>(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<Record<string, WidgetType>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pending, start] = useTransition();

  const change = (fn: (w: Widgets) => Widgets) => {
    setWidgets(fn);
    setDirty(true);
    setNotice(null);
  };
  const patch = (area: WidgetArea, id: string, p: Partial<Widget>) => change((w) => ({ ...w, [area]: w[area].map((x) => (x.id === id ? { ...x, ...p } : x)) }));
  const move = (area: WidgetArea, from: number, to: number) =>
    change((w) => {
      const list = [...w[area]];
      if (to < 0 || to >= list.length) return w;
      const [x] = list.splice(from, 1);
      list.splice(to, 0, x);
      return { ...w, [area]: list };
    });
  const moveArea = (from: WidgetArea, id: string, to: WidgetArea) =>
    change((w) => {
      const item = w[from].find((x) => x.id === id);
      if (!item || from === to) return w;
      return { ...w, [from]: w[from].filter((x) => x.id !== id), [to]: [...w[to], item] };
    });

  return (
    <>
      <div className="wp-heading">
        <h1>Widgets</h1>
        <button
          type="button"
          className="wp-btn wp-btn-primary"
          disabled={pending || !dirty}
          onClick={() =>
            start(async () => {
              await saveWidgets(widgets);
              setDirty(false);
              setNotice("Widgets saved. The site footer is updated.");
              router.refresh();
            })
          }
        >
          {pending ? "Saving…" : dirty ? "Update" : "Saved"}
        </button>
      </div>
      {notice && <div className="wp-notice" role="status"><p>{notice}</p></div>}
      <p className="description">Widgets fill the site footer. Text widgets accept the same HTML as posts (links, bold, lists).</p>

      <div className="widgets-layout">
        {(Object.keys(areas) as WidgetArea[]).map((area) => (
          <section key={area} className="widget-area" aria-label={areas[area].label}>
            <header>
              <h2>{areas[area].label}</h2>
              <p>{areas[area].hint}</p>
            </header>
            <div className="widget-area-body">
              {!widgets[area].length && <p className="description"><em>No widgets. This part of the footer is empty.</em></p>}
              <ul className="menu-items">
                {widgets[area].map((w, i) => (
                  <li key={w.id}>
                    <div className="menu-item-bar">
                      <button type="button" className="menu-item-title" onClick={() => setOpen(open === w.id ? null : w.id)} aria-expanded={open === w.id}>
                        {types[w.type]}
                        {w.title ? (
                          <span style={{ fontWeight: 400 }}>: {w.title}</span>
                        ) : w.type === "text" ? (
                          <span style={{ fontWeight: 400, color: "#646970" }}>: {(w.content ?? "").replace(/<[^>]+>/g, "").slice(0, 50)}…</span>
                        ) : null}
                      </button>
                      <button type="button" className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => move(area, i, i - 1)}>↑</button>
                      <button type="button" className="icon-btn" aria-label="Move down" disabled={i === widgets[area].length - 1} onClick={() => move(area, i, i + 1)}>↓</button>
                    </div>
                    {open === w.id && (
                      <div className="menu-item-settings">
                        <label className="stack">
                          Title
                          <input type="text" value={w.title} onChange={(e) => patch(area, w.id, { title: e.target.value })} />
                        </label>
                        {w.type === "text" && (
                          <label className="stack">
                            Content (HTML)
                            <textarea rows={5} value={w.content ?? ""} onChange={(e) => patch(area, w.id, { content: e.target.value })} />
                          </label>
                        )}
                        {w.type === "menu" && (
                          <label className="stack">
                            Menu
                            <select value={w.menu ?? "location:footer"} onChange={(e) => patch(area, w.id, { menu: e.target.value })}>
                              {menus.map((m) => (
                                <option key={m.value} value={m.value}>{m.label}</option>
                              ))}
                            </select>
                          </label>
                        )}
                        {w.type === "recent_posts" && (
                          <label className="stack">
                            Number of posts to show
                            <input type="number" min={1} max={10} value={w.count ?? 5} onChange={(e) => patch(area, w.id, { count: Number(e.target.value) })} />
                          </label>
                        )}
                        {w.type === "meta" && <p className="description">Shows a Search link and Sign in / Your account.</p>}
                        <label className="stack">
                          Move to
                          <select value={area} onChange={(e) => moveArea(area, w.id, e.target.value as WidgetArea)}>
                            {(Object.keys(areas) as WidgetArea[]).map((a) => (
                              <option key={a} value={a}>{areas[a].label}</option>
                            ))}
                          </select>
                        </label>
                        <button type="button" className="wp-link-delete" onClick={() => change((x) => ({ ...x, [area]: x[area].filter((y) => y.id !== w.id) }))}>
                          Delete
                        </button>
                        {" | "}
                        <button type="button" className="edit-link link-btn" onClick={() => setOpen(null)}>Done</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <div className="add-widget">
                <select aria-label={`Widget to add to ${areas[area].label}`} value={adding[area] ?? "text"} onChange={(e) => setAdding({ ...adding, [area]: e.target.value as WidgetType })}>
                  {(Object.keys(types) as WidgetType[]).map((t) => (
                    <option key={t} value={t}>{types[t]}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="wp-btn"
                  onClick={() => {
                    const type = adding[area] ?? "text";
                    const w: Widget = { id: uid(), type, title: type === "text" ? "" : types[type], content: type === "text" ? "<p></p>" : undefined, menu: type === "menu" ? "location:footer" : undefined, count: type === "recent_posts" ? 5 : undefined };
                    change((x) => ({ ...x, [area]: [...x[area], w] }));
                    setOpen(w.id);
                  }}
                >
                  Add Widget
                </button>
              </div>
            </div>
          </section>
        ))}
      </div>
      <p style={{ marginTop: 20 }}>
        <button
          type="button"
          className="wp-link-delete"
          onClick={() => {
            if (!confirm("Put the footer back to the original widgets?")) return;
            start(async () => {
              await resetWidgets();
              window.location.reload();
            });
          }}
        >
          Reset to the original footer
        </button>
      </p>
    </>
  );
}
