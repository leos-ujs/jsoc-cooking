import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { enterDemo } from "./demo";

// Landing page and demo entrance: pick your JSoc and go straight in, no login.
// Admins sign in with their account from the link at the bottom.
type Params = Promise<{ error?: string }>;

export default function Home({ searchParams }: { searchParams: Params }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 p-6 sm:p-8">
      <h1 className="text-4xl font-semibold">UJ-Cook</h1>
      <p className="text-lg text-gray-700">
        Plan Friday night dinners and Shabbat lunches: menus from your own and shared recipes,
        shopping lists sized to attendance and budget, and an optional cooking schedule.
      </p>
      <Suspense fallback={<p className="text-gray-600">Loading JSocs…</p>}>
        <JsocPicker searchParams={searchParams} />
      </Suspense>
      <p className="text-sm text-gray-600">
        UJS admin?{" "}
        <Link href="/login" className="text-blue-700 hover:underline">
          Sign in
        </Link>
      </p>
    </main>
  );
}

async function JsocPicker({ searchParams }: { searchParams: Params }) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { data: jsocs },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("jsoc").select("id, name, city").order("name"),
  ]);

  return (
    <section className="flex flex-col gap-3">
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {user && (
        <Link
          href="/dashboard"
          className="w-fit rounded-md bg-blue-700 px-5 py-2.5 font-medium text-white hover:bg-blue-800"
        >
          Carry on where you left off →
        </Link>
      )}
      <h2 className="text-lg font-semibold">
        {user?.is_anonymous ? "Or switch JSoc" : "Which JSoc are you?"}
      </h2>
      <form action={enterDemo} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(jsocs ?? []).map((j) => (
          <button
            key={j.id}
            name="jsocId"
            value={j.id}
            className="rounded-lg border border-gray-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-400 hover:shadow"
          >
            <span className="block font-medium">{j.name}</span>
            {j.city && <span className="text-sm text-gray-600">{j.city}</span>}
          </button>
        ))}
      </form>
      <p className="text-sm text-gray-600">
        No account needed. You can add recipes, and edit or delete the ones you add.
      </p>
    </section>
  );
}
