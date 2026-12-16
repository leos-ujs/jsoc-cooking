import Link from "next/link";
import { signOut } from "@/app/login/actions";

// The bar across the top of every signed-in page.
export function AppHeader() {
  return (
    <header className="border-b bg-white print:hidden">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3 sm:px-6">
        <Link href="/dashboard" className="font-semibold text-gray-900">
          JSoc Cooking
        </Link>
        <nav className="flex gap-3 text-sm sm:gap-4">
          <Link href="/dashboard" className="text-gray-600 hover:text-gray-900">
            Home
          </Link>
          <Link href="/events" className="text-gray-600 hover:text-gray-900">
            Events
          </Link>
          <Link href="/recipes" className="text-gray-600 hover:text-gray-900">
            Recipes
          </Link>
          <Link href="/prices" className="text-gray-600 hover:text-gray-900">
            Prices
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <Link href="/account/password" className="hidden text-gray-600 hover:underline sm:inline">
            Set password
          </Link>
          <form action={signOut}>
            <button className="text-gray-600 hover:underline">Sign out</button>
          </form>
        </div>
      </div>
    </header>
  );
}
