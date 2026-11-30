import Link from "next/link";
import type { MenuItem } from "@/lib/menus";

export function MenuLink({ item, className }: { item: Pick<MenuItem, "url" | "label" | "newTab">; className?: string }) {
  const external = /^(https?:|mailto:)/i.test(item.url);
  if (external) {
    return (
      <a href={item.url} className={className} target={item.newTab ? "_blank" : undefined} rel={item.newTab ? "noopener" : undefined}>
        {item.label}
      </a>
    );
  }
  return (
    <Link href={item.url} className={className} target={item.newTab ? "_blank" : undefined}>
      {item.label}
    </Link>
  );
}
