import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../login/actions";

// The signed-in home page. For now it shows which JSocs you belong to;
// events, recipes and shopping lists hang off this in the coming weeks.
// Pages that read the login cookie render per request, so they stream inside <Suspense>.
export default function DashboardPage() {
  return (
    <Suspense fallback={<main className="p-8 text-gray-600">Loading…</main>}>
      <Dashboard />
    </Suspense>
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
    <main className="mx-auto max-w-3xl p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Your JSocs</h1>
        <div className="flex items-center gap-4">
          <Link href="/account/password" className="text-sm text-gray-600 hover:underline">
            Set password
          </Link>
          <form action={signOut}>
            <button className="text-sm text-gray-600 hover:underline">Sign out</button>
          </form>
        </div>
      </div>

      {memberships && memberships.length > 0 ? (
        <ul className="mt-6 divide-y rounded-md border">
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
