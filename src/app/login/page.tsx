import { Suspense } from "react";
import { signInWithEmail, signInWithGoogle } from "./actions";

type Params = Promise<{ sent?: string; error?: string }>;

export default function LoginPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense>
      <Login searchParams={searchParams} />
    </Suspense>
  );
}

async function Login({ searchParams }: { searchParams: Params }) {
  const { sent, error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">Sign in to JSoc Cooking</h1>

      {sent && (
        <p className="rounded-md bg-green-50 p-3 text-sm text-green-800">
          Check your email for a sign-in link.
        </p>
      )}
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <form action={signInWithGoogle}>
        <button className="w-full rounded-md border px-4 py-2 font-medium hover:bg-gray-50">
          Continue with Google
        </button>
      </form>

      <form action={signInWithEmail} className="flex flex-col gap-2">
        <label htmlFor="email" className="text-sm font-medium">
          Or get a link by email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          placeholder="you@university.ac.uk"
          className="rounded-md border px-3 py-2"
        />
        <button className="rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800">
          Email me a link
        </button>
      </form>
    </main>
  );
}
