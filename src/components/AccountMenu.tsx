"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/login/actions";
import { Icon } from "./Icons";

// The button at the top right: who you're signed in as, and the things you
// rarely need (switching JSoc, passwords, signing out).
export function AccountMenu({ label, email, isGuest }: { label: string; email: string; isGuest: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const item = "block w-full rounded-lg px-3 py-2.5 text-left text-sm hover:bg-gray-50";
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-gray-700 hover:text-gray-900"
      >
        {label}
        <Icon name="down" className="h-4 w-4 text-gray-400" />
      </button>
      {open && (
        <div className="card absolute right-0 top-full z-40 w-64 p-1.5 shadow-lg shadow-gray-900/10">
          <p className="truncate px-3 py-2 text-xs text-gray-500">Signed in as {email}</p>
          {/* Demo guests have no password, so they get "Switch JSoc" instead. */}
          <Link href={isGuest ? "/" : "/account/password"} onClick={() => setOpen(false)} className={item}>
            {isGuest ? "Switch JSoc" : "Set password"}
          </Link>
          <form action={signOut}>
            <button className={item}>Sign out</button>
          </form>
        </div>
      )}
    </div>
  );
}
