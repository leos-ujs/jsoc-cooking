import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/AuthCard";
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
    <AuthCard title="Sign in">
      <InstalledAppHint />

      {sent && (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
          Check your email for a sign-in link.
        </p>
      )}
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <form action={signInWithPassword} className="flex flex-col gap-2">
        <label htmlFor="pw-email" className="text-sm font-medium">
          Email
        </label>
        <input
          id="pw-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@university.ac.uk"
          className="field"
        />
        <label htmlFor="password" className="mt-2 text-sm font-medium">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="field"
        />
        <button className="btn btn-primary mt-3">Sign in</button>
        <Link href="/login/forgot" className="link mt-1 text-sm">
          Forgot password, or never set one?
        </Link>
      </form>

      <div className="flex flex-col gap-3 border-t border-gray-200 pt-5">
        <form action={signInWithGoogle}>
          <button className="btn btn-secondary w-full">Continue with Google</button>
        </form>
        <details>
          <summary className="btn btn-secondary w-full">Email me a sign-in link</summary>
          <form action={signInWithEmail} className="mt-3 flex flex-col gap-2">
            <label htmlFor="email" className="text-sm font-medium">
              Where should we send it?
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
            <button className="btn btn-primary">Send the link</button>
          </form>
        </details>
      </div>
    </AuthCard>
  );
}
