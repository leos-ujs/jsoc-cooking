"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icons";

const LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/events", label: "Events", icon: "calendar" },
  { href: "/recipes", label: "Recipes", icon: "book" },
  { href: "/prices", label: "Prices", icon: "tag" },
];

type Where = "top" | "bottom";

// The main links, with the section you're in marked. Laptops show them across
// the top; phones show them as a tab bar along the bottom, in reach of a thumb.
export function CurrentNavLinks({ where }: { where: Where }) {
  return <NavLinks where={where} path={usePathname()} />;
}

export function NavLinks({ where, path }: { where: Where; path: string }) {
  return LINKS.map((l) => {
    const here = path === l.href || path.startsWith(`${l.href}/`);
    return (
      <Link
        key={l.href}
        href={l.href}
        aria-current={here ? "page" : undefined}
        className={
          where === "bottom"
            ? `flex h-15 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${here ? "text-brand-700" : "text-gray-500"}`
            : `rounded-lg px-3 py-2 text-sm font-medium ${here ? "bg-brand-50 text-brand-800" : "text-gray-600 hover:text-gray-900"}`
        }
      >
        {where === "bottom" && <Icon name={l.icon} className="h-6 w-6" />}
        {l.label}
      </Link>
    );
  });
}
