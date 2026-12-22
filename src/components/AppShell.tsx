import Link from "next/link";
import { Suspense } from "react";
import { getUserAndJsocs } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { AccountMenu } from "./AccountMenu";
import { Logo } from "./Icons";
import { CurrentNavLinks, NavLinks } from "./NavLinks";

// The frame around every signed-in page: the bar across the top, and on phones
// a tab bar along the bottom.
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col pb-(--tab-bar) sm:pb-0 print:pb-0">
      <header className="border-b border-gray-200 bg-white pt-[env(safe-area-inset-top)] print:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:h-16 sm:px-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 whitespace-nowrap text-lg font-semibold"
          >
            <Logo />
            UJ-Cook
          </Link>
          <nav aria-label="Main" className="hidden gap-1 sm:flex">
            <Suspense fallback={<NavLinks where="top" path="" />}>
              <CurrentNavLinks where="top" />
            </Suspense>
          </nav>
          <div className="ml-auto">
            <Suspense>
              <Account />
            </Suspense>
          </div>
        </div>
      </header>

      {children}

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden print:hidden"
      >
        <Suspense fallback={<NavLinks where="bottom" path="" />}>
          <CurrentNavLinks where="bottom" />
        </Suspense>
      </nav>
    </div>
  );
}

async function Account() {
  const { user, jsocs, isGuest, isAdmin } = await getUserAndJsocs(await createClient());
  if (!user) return null;
  const label = isAdmin ? "UJS admin" : jsocs.length === 1 ? jsocs[0].name : "Account";
  return <AccountMenu label={label} email={user.email ?? ""} isGuest={isGuest} />;
}
