import Link from "next/link";
import { Suspense } from "react";
import { updatePassword } from "../../login/actions";

// Set or change your password (you must be signed in; the proxy enforces that).
// Reset links from "Forgot password?" land here too.
type Params = Promise<{ saved?: string; error?: string }>;

export default function PasswordPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense>
      <SetPassword searchParams={searchParams} />
    </Suspense>
  );
}

async function SetPassword({ searchParams }: { searchParams: Params }) {
  const { saved, error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">Set a password</h1>
      <p className="text-sm text-gray-600">
        You can then sign in with your email and this password. Email links keep working too.
      </p>

      {saved && (
        <p className="rounded-md bg-green-50 p-3 text-sm text-green-800">Password saved.</p>
      )}
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <form action={updatePassword} className="flex flex-col gap-2">
        <label htmlFor="password" className="text-sm font-medium">
          New password (at least 8 characters)
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className="rounded-md border px-3 py-2"
        />
        <label htmlFor="confirm" className="text-sm font-medium">
          Type it again
        </label>
        <input
          id="confirm"
          name="confirm"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className="rounded-md border px-3 py-2"
        />
        <button className="rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800">
          Save password
        </button>
      </form>

      <Link href="/dashboard" className="text-sm text-gray-600 hover:underline">
        Back to your JSocs
      </Link>
    </main>
  );
}
