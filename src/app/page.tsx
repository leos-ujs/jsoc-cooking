import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { enterDemo } from "./demo";

// Landing page and demo entrance: pick your JSoc, type your email, and you're in.
// No password. Admins sign in with their account from the link at the bottom.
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

  const isGuest = user?.app_metadata?.demo === true;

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
      {isGuest && (
        // Already in the demo: one tap switches JSoc.
        <form action={enterDemo} className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Or switch JSoc</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
          </div>
        </form>
      )}
      {!user && (
        // New visitors: choose a JSoc, type an email, press Start.
        <form action={enterDemo} className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-lg font-semibold">1. Which JSoc are you?</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(jsocs ?? []).map((j) => (
                <label
                  key={j.id}
                  className="cursor-pointer rounded-lg border border-gray-200 bg-white p-4 shadow-sm transition hover:border-blue-400 has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50 has-[:checked]:ring-2 has-[:checked]:ring-blue-600"
                >
                  <input type="radio" name="jsocId" value={j.id} required className="sr-only" />
                  <span className="block font-medium">{j.name}</span>
                  {j.city && <span className="text-sm text-gray-600">{j.city}</span>}
                </label>
              ))}
            </div>
          </fieldset>
          <label htmlFor="email" className="mt-2 text-lg font-semibold">
            2. Your email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@university.ac.uk"
            className="rounded-md border px-3 py-2"
          />
          <button className="w-fit rounded-md bg-blue-700 px-5 py-2.5 font-medium text-white hover:bg-blue-800">
            Start
          </button>
          <p className="text-sm text-gray-600">
            No password needed. Use the same email next time to get back to your recipes. You can
            add recipes, and edit or delete the ones you added.
          </p>
        </form>
      )}
    </section>
  );
}
