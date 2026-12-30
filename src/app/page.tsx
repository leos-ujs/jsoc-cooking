import Link from "next/link";
import { Suspense } from "react";
import { Icon, Logo } from "@/components/Icons";
import { createClient } from "@/lib/supabase/server";
import { enterDemo } from "./demo";

// Landing page and demo entrance: pick your JSoc, type your email, and you're in.
// No password. Admins sign in with their account from the link at the bottom.
type Params = Promise<{ error?: string }>;

export default function Home({ searchParams }: { searchParams: Params }) {
  return (
    <main className="flex min-h-screen flex-col lg:grid lg:grid-cols-[2fr_3fr]">
      <header className="bg-brand-900 px-4 pb-6 pt-[calc(1.5rem+env(safe-area-inset-top))] text-white sm:px-8 lg:flex lg:flex-col lg:justify-center lg:px-14">
        <div className="mx-auto w-full max-w-xl lg:mx-0">
          <p className="flex items-center gap-3 text-xl font-semibold lg:text-2xl">
            <Logo className="h-9 w-9 lg:h-11 lg:w-11" />
            UJ-Cook
          </p>
          <h1 className="mt-4 text-2xl font-semibold leading-tight sm:text-3xl lg:mt-10 lg:text-5xl">
            Friday night dinner for 120, planned.
          </h1>
          <p className="mt-2 max-w-md text-brand-100 lg:mt-5 lg:text-lg">
            Pick the dishes. Get the quantities, the cost a head, the shopping list and a cooking
            schedule.
          </p>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 px-4 py-6 sm:px-8 sm:py-10">
        <Suspense fallback={<p className="text-gray-600">Loading JSocs…</p>}>
          <JsocPicker searchParams={searchParams} />
        </Suspense>
        <p className="text-sm text-gray-600">
          UJS admin?{" "}
          <Link href="/login" className="link">
            Sign in
          </Link>
        </p>
      </div>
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
    supabase.from("jsoc").select("id, name").order("name"),
  ]);

  const isGuest = user?.app_metadata?.demo === true;

  return (
    <section className="flex flex-col gap-3">
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {user && (
        <Link href="/dashboard" className="btn btn-primary">
          Carry on where you left off
        </Link>
      )}
      {isGuest && (
        // Already in the demo: one tap switches JSoc.
        <form action={enterDemo} className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Or switch JSoc</h2>
          <div className="grid grid-cols-2 gap-2">
            {(jsocs ?? []).map((j) => (
              <button
                key={j.id}
                name="jsocId"
                value={j.id}
                className="card min-h-12 px-4 py-3 text-left font-medium hover:border-gray-400"
              >
                {j.name}
              </button>
            ))}
          </div>
        </form>
      )}
      {!user && (
        // New visitors: choose a JSoc, type an email, press Start.
        <form action={enterDemo} className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-lg font-semibold">Which JSoc are you?</legend>
            <div className="grid grid-cols-2 gap-2">
              {(jsocs ?? []).map((j) => (
                <label
                  key={j.id}
                  className="group card flex min-h-12 cursor-pointer items-center justify-between gap-2 px-4 py-3 font-medium hover:border-gray-400 has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50 has-[:checked]:text-brand-800 has-[:checked]:ring-1 has-[:checked]:ring-brand-700 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600"
                >
                  <input type="radio" name="jsocId" value={j.id} required className="sr-only" />
                  {j.name}
                  <Icon name="check" className="hidden h-5 w-5 group-has-[:checked]:block" />
                </label>
              ))}
            </div>
          </fieldset>
          <label htmlFor="email" className="mt-2 text-lg font-semibold">
            Your email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@university.ac.uk"
            className="field"
          />
          <button className="btn btn-primary">Start</button>
          <p className="text-sm text-gray-600">
            No password needed. Use the same email next time to get back to your recipes. You can
            add recipes, and edit or delete the ones you added.
          </p>
        </form>
      )}
    </section>
  );
}
