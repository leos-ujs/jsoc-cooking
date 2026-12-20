import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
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
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Row-level security means this only returns the user's own memberships.
  const { data: memberships } = await supabase
    .from("membership")
    .select("role, jsoc:jsoc_id ( id, name, city )")
    .eq("user_id", user!.id);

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

      <h1 className="mt-8 text-xl font-semibold">Your JSocs</h1>
      {memberships && memberships.length > 0 ? (
        <ul className="mt-3 divide-y rounded-md border bg-white">
          {memberships.map((m) => {
            const jsoc = m.jsoc as unknown as { id: string; name: string; city: string | null };
            return (
              <li key={jsoc.id} className="flex justify-between p-4">
                <span className="font-medium">{jsoc.name}</span>
                <span className="text-sm text-gray-600">
                  {jsoc.city} · {m.role}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-6 text-gray-600">
          You are signed in as {user?.email} but not yet part of a JSoc. Ask UJS or your JSoc
          admin to add you.
        </p>
      )}
    </main>
  );
}
