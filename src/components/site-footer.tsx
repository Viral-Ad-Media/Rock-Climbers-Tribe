import Link from "next/link";
import { getCategories, getLatestPosts } from "@/lib/content";
import { getLocationMenu, getMenuById, getWidgets, type Widget } from "@/lib/menus";
import { site } from "@/lib/site";
import { AccountLink } from "./account-link";
import { LogoMark } from "./logo";
import { MenuLink } from "./menu-link";

const fill = (html: string) => html.replace(/\{year\}/g, String(new Date().getFullYear())).replace(/\{site\}/g, site.name);

async function WidgetView({ widget, small }: { widget: Widget; small?: boolean }) {
  const heading = widget.title ? <h2 className="text-sm font-semibold uppercase tracking-wider text-white">{widget.title}</h2> : null;
  const list = "mt-4 space-y-2 text-sm";
  switch (widget.type) {
    case "text":
      return (
        <div>
          {heading}
          <div
            className={small ? "footer-text text-xs leading-relaxed text-granite-500" : `footer-text ${widget.title ? "mt-4 " : ""}max-w-md text-sm leading-relaxed text-granite-300`}
            dangerouslySetInnerHTML={{ __html: fill(widget.content ?? "") }}
          />
        </div>
      );
    case "menu": {
      const items = widget.menu?.startsWith("location:")
        ? await getLocationMenu(widget.menu.slice(9) === "primary" ? "primary" : "footer")
        : ((await getMenuById(Number(widget.menu)))?.parsed ?? []);
      return (
        <div>
          {heading}
          <ul className={list}>
            {items.map((item) => (
              <li key={item.id}>
                <MenuLink item={item} className="hover:text-white" />
              </li>
            ))}
          </ul>
        </div>
      );
    }
    case "recent_posts": {
      const posts = await getLatestPosts(widget.count ?? 5);
      return (
        <div>
          {heading}
          <ul className={list}>
            {posts.map((p) => (
              <li key={p.id}>
                <Link href={`/${p.slug}/`} className="hover:text-white">
                  {p.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      );
    }
    case "categories": {
      const cats = (await getCategories()).filter((c) => c.count > 0);
      return (
        <div>
          {heading}
          <ul className={list}>
            {cats.map((c) => (
              <li key={c.id}>
                <Link href={`/${c.slug}/`} className="hover:text-white">
                  {c.name} <span className="text-granite-500">({c.count})</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      );
    }
    case "meta":
      return (
        <div>
          {heading}
          <ul className={list}>
            <li>
              <Link href="/search/" className="hover:text-white">
                Search
              </Link>
            </li>
            <li>
              <AccountLink />
            </li>
          </ul>
        </div>
      );
  }
}

export async function SiteFooter() {
  const widgets = await getWidgets();
  return (
    <footer className="mt-20 bg-granite-900 text-granite-200">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-[2fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <LogoMark />
            <span className="font-display text-lg font-bold text-white">{site.name}</span>
          </div>
          <div className="mt-4 space-y-6">
            {widgets.footer_about.map((w) => (
              <WidgetView key={w.id} widget={w} />
            ))}
          </div>
        </div>
        {[widgets.footer_2, widgets.footer_3].map((area, i) => (
          <div key={i} className="space-y-8">
            {area.map((w) => (
              <WidgetView key={w.id} widget={w} />
            ))}
          </div>
        ))}
      </div>
      {widgets.footer_bottom.length > 0 && (
        <div className="border-t border-granite-800">
          <div className="mx-auto max-w-6xl space-y-2 px-4 py-6">
            {widgets.footer_bottom.map((w) => (
              <WidgetView key={w.id} widget={w} small />
            ))}
          </div>
        </div>
      )}
    </footer>
  );
}
