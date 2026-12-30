import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/AuthCard";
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
    <AuthCard title="Reset your password">
      {sent ? (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
          If that email has an account, a link is on its way. Open it in this browser to choose a
          new password.
        </p>
      ) : (
        <>
          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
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
              className="field"
            />
            <button className="btn btn-primary mt-2">Email me a reset link</button>
          </form>
        </>
      )}

      <Link href="/login" className="link text-sm">
        Back to sign in
      </Link>
    </AuthCard>
  );
}
