import Link from "next/link";
import { Suspense } from "react";
import { InstalledAppHint } from "@/components/InstalledAppHint";
import { signInWithEmail, signInWithGoogle, signInWithPassword } from "./actions";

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
      <InstalledAppHint />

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

      <form action={signInWithPassword} className="flex flex-col gap-2">
        <p className="text-sm font-medium">Sign in with a password</p>
        <label htmlFor="pw-email" className="sr-only">
          Email
        </label>
        <input
          id="pw-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@university.ac.uk"
          className="rounded-md border px-3 py-2"
        />
        <label htmlFor="password" className="sr-only">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="Password"
          className="rounded-md border px-3 py-2"
        />
        <button className="rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800">
          Sign in
        </button>
        <Link href="/login/forgot" className="text-sm text-gray-600 hover:underline">
          Forgot password, or never set one?
        </Link>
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
          autoComplete="email"
          placeholder="you@university.ac.uk"
          className="rounded-md border px-3 py-2"
        />
        <button className="rounded-md border px-4 py-2 font-medium hover:bg-gray-50">
          Email me a link
        </button>
      </form>
    </main>
  );
}
