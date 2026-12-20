import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/login/actions";
import { createClient } from "@/lib/supabase/server";

const LINKS = [
  { href: "/dashboard", label: "Home" },
  { href: "/events", label: "Events" },
  { href: "/recipes", label: "Recipes" },
  { href: "/prices", label: "Prices" },
];

// The bar across the top of every signed-in page. On phones the links sit on
// their own row under the app name, so nothing gets squashed.
export function AppHeader() {
  return (
    <header className="border-b border-gray-200 bg-white print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 pt-3 sm:flex-nowrap sm:py-3 sm:px-6">
        <Link href="/dashboard" className="whitespace-nowrap font-semibold text-gray-900">
          UJ-Cook
        </Link>
        <nav className="order-last -mx-2 flex w-full text-sm sm:order-none sm:mx-0 sm:w-auto sm:gap-4">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="flex-1 px-2 py-2.5 text-center text-gray-600 hover:text-gray-900 sm:flex-none sm:p-0 sm:text-left"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <Suspense>
            <AccountLinks />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

// Demo guests have no password and signing out would lose the recipes they
// added, so they get "Switch JSoc" instead. Signed-in accounts keep the old links.
async function AccountLinks() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user?.is_anonymous) {
    return (
      <Link href="/" className="whitespace-nowrap text-gray-600 hover:underline">
        Switch JSoc
      </Link>
    );
  }
  return (
    <>
      <Link href="/account/password" className="whitespace-nowrap text-gray-600 hover:underline">
        Set password
      </Link>
      <form action={signOut}>
        <button className="whitespace-nowrap text-gray-600 hover:underline">Sign out</button>
      </form>
    </>
  );
}
