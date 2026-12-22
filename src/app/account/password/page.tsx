import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/AuthCard";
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
    <AuthCard title="Set a password">
      <p className="text-sm text-gray-600">
        You can then sign in with your email and this password. Email links keep working too.
      </p>

      {saved && (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">Password saved.</p>
      )}
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}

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
          className="field"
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
          className="field"
        />
        <button className="btn btn-primary mt-2">Save password</button>
      </form>

      <Link href="/dashboard" className="link text-sm">
        Back to home
      </Link>
    </AuthCard>
  );
}
