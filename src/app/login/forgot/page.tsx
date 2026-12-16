import Link from "next/link";
import { Suspense } from "react";
import { sendPasswordReset } from "../actions";

// "Forgot password?" page. Emails a link that signs you in and opens the
// "set a password" page. Also how an existing account gets its first password.
type Params = Promise<{ sent?: string; error?: string }>;

export default function ForgotPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense>
      <Forgot searchParams={searchParams} />
    </Suspense>
  );
}

async function Forgot({ searchParams }: { searchParams: Params }) {
  const { sent, error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">Reset your password</h1>

      {sent ? (
        <p className="rounded-md bg-green-50 p-3 text-sm text-green-800">
          If that email has an account, a link is on its way. Open it in this browser to choose a
          new password.
        </p>
      ) : (
        <>
          {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          <form action={sendPasswordReset} className="flex flex-col gap-2">
            <label htmlFor="email" className="text-sm font-medium">
              Your email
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
            <button className="rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800">
              Email me a reset link
            </button>
          </form>
        </>
      )}

      <Link href="/login" className="text-sm text-gray-600 hover:underline">
        Back to sign in
      </Link>
    </main>
  );
}
