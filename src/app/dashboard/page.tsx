import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getUserAndJsocs } from "@/lib/data";
import { AppHeader } from "@/components/AppHeader";

// The signed-in home page: which JSocs you belong to, and a way into the recipe book.
// Shopping lists and cooking schedules hang off events in the coming weeks.
// Pages that read the login cookie render per request, so they stream inside <Suspense>.
export default function DashboardPage() {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50 text-gray-900">
      <AppHeader />
      <Suspense fallback={<main className="p-4 text-gray-600 sm:p-8">Loading…</main>}>
        <Dashboard />
      </Suspense>
    </div>
  );
}

async function Dashboard() {
  const supabase = await createClient();
  // Your memberships (or, for UJS admins, every JSoc).
  const { user, jsocs, isGuest, isAdmin } = await getUserAndJsocs(supabase);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:p-8">
      <Link
        href="/events"
        className="mb-4 block rounded-lg border border-gray-200 bg-white p-5 shadow-sm transition hover:border-blue-400 hover:shadow"
      >
        <h2 className="text-lg font-semibold">Events and menus →</h2>
        <p className="mt-1 text-sm text-gray-600">
          Plan an FND or Shabbat lunch: pick dishes course by course and see the cost a head against
          your budget.
        </p>
      </Link>
      <Link
        href="/recipes"
        className="block rounded-lg border border-gray-200 bg-white p-5 shadow-sm transition hover:border-blue-400 hover:shadow"
      >
        <h2 className="text-lg font-semibold">Recipe book →</h2>
        <p className="mt-1 text-sm text-gray-600">
          Browse your JSoc&apos;s recipes and ones other JSocs have shared, scaled to your headcount.
        </p>
      </Link>

      <h1 className="mt-8 text-xl font-semibold">
        {isGuest ? "Your JSoc" : isAdmin ? "All JSocs (you're a UJS admin)" : "Your JSocs"}
      </h1>
      {jsocs.length > 0 ? (
        <ul className="mt-3 divide-y rounded-md border bg-white">
          {jsocs.map((j) => (
            <li key={j.id} className="flex justify-between p-4">
              <span className="font-medium">{j.name}</span>
              <span className="text-sm text-gray-600">{isGuest ? "demo" : j.role}</span>
            </li>
          ))}
        </ul>
      ) : isGuest ? (
        <p className="mt-6 text-gray-600">
          You haven&apos;t picked a JSoc yet.{" "}
          <Link href="/" className="text-blue-700 hover:underline">
            Pick one
          </Link>
          .
        </p>
      ) : (
        <p className="mt-6 text-gray-600">
          You are signed in as {user?.email} but not yet part of a JSoc. Ask UJS or your JSoc
          admin to add you.
        </p>
      )}
      {isGuest && jsocs.length > 0 && (
        <p className="mt-3 text-sm text-gray-600">
          You&apos;re signed in to the demo as {user?.email}. You can add recipes, and edit or
          delete the ones you added.{" "}
          <Link href="/" className="text-blue-700 hover:underline">
            Switch JSoc
          </Link>
        </p>
      )}
    </main>
  );
}
