"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteMenu, saveMenu } from "../menus/actions";

type Item = { id: string; label: string; url: string; kind: "custom" | "post" | "page" | "category"; newTab?: boolean };
type Source = { label: string; url: string };
const LOCATIONS = { primary: "Header menu", footer: "Footer menu" } as const;
type Loc = keyof typeof LOCATIONS;

const uid = () => Math.random().toString(36).slice(2, 9);

function SourceBox({ title, items, kind, onAdd, open, onToggle }: { title: string; items: Source[]; kind: Item["kind"]; onAdd: (items: Item[]) => void; open: boolean; onToggle: () => void }) {
  const [checked, setChecked] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const shown = items.filter((i) => i.label.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className={`menu-source ${open ? "open" : ""}`}>
      <button type="button" className="menu-source-head" onClick={onToggle} aria-expanded={open}>
        {title} <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="menu-source-body">
          {items.length > 8 && <input type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={`Search ${title}`} style={{ width: "100%", marginBottom: 6 }} />}
          <div className="menu-source-list">
            {shown.length ? (
              shown.map((i) => (
                <label key={i.url}>
                  <input type="checkbox" checked={checked.includes(i.url)} onChange={(e) => setChecked((c) => (e.target.checked ? [...c, i.url] : c.filter((x) => x !== i.url)))} /> {i.label}
                </label>
              ))
            ) : (
              <p className="description">Nothing to add.</p>
            )}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
            <button type="button" className="edit-link link-btn" onClick={() => setChecked(shown.map((i) => i.url))}>Select All</button>
            <button
              type="button"
              className="wp-btn"
              disabled={!checked.length}
              onClick={() => {
                onAdd(items.filter((i) => checked.includes(i.url)).map((i) => ({ id: uid(), label: i.label, url: i.url, kind })));
                setChecked([]);
              }}
            >
              Add to Menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function MenuEditor({
  menus,
  initial,
  initialLocations,
  locationUse,
  usingDefaults,
  sources,
  message,
}: {
  menus: { id: number; name: string }[];
  initial: { id: number | null; name: string; items: Item[] };
  initialLocations: Loc[];
  locationUse: Record<string, string | null>;
  usingDefaults: Loc[];
  sources: { pages: Source[]; posts: Source[]; categories: Source[] };
  message?: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [items, setItems] = useState<Item[]>(initial.items);
  const [locations, setLocations] = useState<Loc[]>(initialLocations);
  const [openBox, setOpenBox] = useState("pages");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [custom, setCustom] = useState({ url: "https://", label: "" });
  const [notice, setNotice] = useState<{ type: "ok" | "error"; text: string } | null>(message ? { type: "ok", text: message } : null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [pending, start] = useTransition();

  const update = (id: string, patch: Partial<Item>) => setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const move = (from: number, to: number) =>
    setItems((cur) => {
      if (to < 0 || to >= cur.length) return cur;
      const next = [...cur];
      const [x] = next.splice(from, 1);
      next.splice(to, 0, x);
      return next;
    });

  const save = () =>
    start(async () => {
      const res = await saveMenu({ id: initial.id, name, items, locations });
      if ("error" in res) setNotice({ type: "error", text: res.error! });
      else if (!initial.id) router.push(`/admin/menus/?menu=${res.id}&message=${encodeURIComponent(res.message)}`);
      else {
        setNotice({ type: "ok", text: res.message });
        router.refresh();
      }
    });

  return (
    <>
      <div className="wp-heading">
        <h1>Menus</h1>
      </div>
      {notice && (
        <div className={`wp-notice ${notice.type === "error" ? "error" : ""}`} role="status">
          <p>{notice.text}</p>
        </div>
      )}
      {usingDefaults.length > 0 && (
        <div className="wp-notice info">
          <p>
            {usingDefaults.map((l) => LOCATIONS[l]).join(" and ")} still {usingDefaults.length > 1 ? "show" : "shows"} the site’s original links. Save a menu with
            that display location ticked to manage {usingDefaults.length > 1 ? "them" : "it"} here.
          </p>
        </div>
      )}

      <div className="manage-menus">
        {menus.length > 0 ? (
          <>
            <label htmlFor="select-menu">Select a menu to edit:</label>
            <select id="select-menu" defaultValue={initial.id ?? ""} onChange={(e) => router.push(`/admin/menus/?menu=${e.target.value}`)}>
              {!initial.id && <option value="">— New menu —</option>}
              {menus.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {Object.entries(locationUse).filter(([, n]) => n === m.name).map(([l]) => ` (${LOCATIONS[l as Loc]})`).join("")}
                </option>
              ))}
            </select>
            <span>
              or <Link href="/admin/menus/?menu=new">create a new menu</Link>.
            </span>
          </>
        ) : (
          <span>Create your first menu below. It starts with the links the site shows today.</span>
        )}
      </div>

      <div className="menus-layout">
        <div>
          <h2 className="menus-col-title">Add menu items</h2>
          <SourceBox title="Pages" kind="page" items={sources.pages} onAdd={(n) => setItems((c) => [...c, ...n])} open={openBox === "pages"} onToggle={() => setOpenBox(openBox === "pages" ? "" : "pages")} />
          <SourceBox title="Posts" kind="post" items={sources.posts} onAdd={(n) => setItems((c) => [...c, ...n])} open={openBox === "posts"} onToggle={() => setOpenBox(openBox === "posts" ? "" : "posts")} />
          <SourceBox title="Categories" kind="category" items={sources.categories} onAdd={(n) => setItems((c) => [...c, ...n])} open={openBox === "cats"} onToggle={() => setOpenBox(openBox === "cats" ? "" : "cats")} />
          <div className={`menu-source ${openBox === "custom" ? "open" : ""}`}>
            <button type="button" className="menu-source-head" onClick={() => setOpenBox(openBox === "custom" ? "" : "custom")} aria-expanded={openBox === "custom"}>
              Custom Links <span aria-hidden="true">{openBox === "custom" ? "▴" : "▾"}</span>
            </button>
            {openBox === "custom" && (
              <div className="menu-source-body">
                <label className="stack">
                  URL
                  <input type="text" value={custom.url} onChange={(e) => setCustom({ ...custom, url: e.target.value })} />
                </label>
                <label className="stack">
                  Link Text
                  <input type="text" value={custom.label} onChange={(e) => setCustom({ ...custom, label: e.target.value })} />
                </label>
                <div style={{ textAlign: "right", marginTop: 8 }}>
                  <button
                    type="button"
                    className="wp-btn"
                    disabled={!custom.label.trim() || custom.url === "https://" || !custom.url.trim()}
                    onClick={() => {
                      setItems((c) => [...c, { id: uid(), label: custom.label.trim(), url: custom.url.trim(), kind: "custom" }]);
                      setCustom({ url: "https://", label: "" });
                    }}
                  >
                    Add to Menu
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="menu-structure">
          <div className="menu-structure-head">
            <label>
              Menu Name <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <button type="button" className="wp-btn wp-btn-primary" onClick={save} disabled={pending}>
              {pending ? "Saving…" : initial.id ? "Save Menu" : "Create Menu"}
            </button>
          </div>
          <div className="menu-structure-body">
            <h3>Menu Structure</h3>
            <p className="description">Drag the items into the order you prefer, or use the arrows. Click an item to change its label or link.</p>
            {!items.length && <p className="description"><em>Add menu items from the column on the left.</em></p>}
            <ul className="menu-items">
              {items.map((item, i) => (
                <li
                  key={item.id}
                  draggable
                  onDragStart={() => setDragging(i)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragging !== null && dragging !== i) {
                      move(dragging, i);
                      setDragging(i);
                    }
                  }}
                  onDragEnd={() => setDragging(null)}
                  className={dragging === i ? "dragging" : ""}
                >
                  <div className="menu-item-bar">
                    <span className="drag-handle" aria-hidden="true">⋮⋮</span>
                    <button type="button" className="menu-item-title" onClick={() => setExpanded(expanded === item.id ? null : item.id)} aria-expanded={expanded === item.id}>
                      {item.label || <em>(no label)</em>}
                    </button>
                    <span className="menu-item-kind">{item.kind === "custom" ? "Custom Link" : item.kind === "category" ? "Category" : item.kind === "page" ? "Page" : "Post"}</span>
                    <button type="button" className="icon-btn" aria-label={`Move ${item.label} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>↑</button>
                    <button type="button" className="icon-btn" aria-label={`Move ${item.label} down`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>↓</button>
                  </div>
                  {expanded === item.id && (
                    <div className="menu-item-settings">
                      <label className="stack">
                        Navigation Label
                        <input type="text" value={item.label} onChange={(e) => update(item.id, { label: e.target.value })} />
                      </label>
                      <label className="stack">
                        URL
                        <input type="text" value={item.url} onChange={(e) => update(item.id, { url: e.target.value })} />
                      </label>
                      <label style={{ display: "flex", gap: 6, alignItems: "center", margin: "6px 0" }}>
                        <input type="checkbox" checked={!!item.newTab} onChange={(e) => update(item.id, { newTab: e.target.checked })} /> Open link in a new tab
                      </label>
                      <button type="button" className="wp-link-delete" onClick={() => setItems((c) => c.filter((x) => x.id !== item.id))}>Remove</button>
                      {" | "}
                      <button type="button" className="edit-link link-btn" onClick={() => setExpanded(null)}>Done</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <h3 style={{ marginTop: 24 }}>Menu Settings</h3>
            <fieldset className="menu-settings">
              <legend>Display location</legend>
              {(Object.keys(LOCATIONS) as Loc[]).map((l) => (
                <label key={l}>
                  <input type="checkbox" checked={locations.includes(l)} onChange={(e) => setLocations((c) => (e.target.checked ? [...c, l] : c.filter((x) => x !== l)))} />{" "}
                  {LOCATIONS[l]}
                  {locationUse[l] && locationUse[l] !== name && <span className="description"> (Currently set to: {locationUse[l]})</span>}
                </label>
              ))}
            </fieldset>
          </div>
          <div className="menu-structure-head">
            {initial.id ? (
              <button
                type="button"
                className="wp-link-delete"
                onClick={() => {
                  if (!confirm(`You are about to permanently delete “${name}”.`)) return;
                  start(async () => {
                    await deleteMenu(initial.id!);
                    router.push(`/admin/menus/?message=${encodeURIComponent("The menu has been deleted.")}`);
                  });
                }}
              >
                Delete Menu
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="wp-btn wp-btn-primary" onClick={save} disabled={pending}>
              {pending ? "Saving…" : initial.id ? "Save Menu" : "Create Menu"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
