import Link from "next/link";
import { Logo } from "./Icons";

// The frame for signing in and passwords: the logo and one white card.
export function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-6 px-4 py-8">
      <Link href="/" className="flex items-center gap-2.5 text-lg font-semibold">
        <Logo />
        UJ-Cook
      </Link>
      <div className="card flex flex-col gap-5 p-5 sm:p-7">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {children}
      </div>
    </main>
  );
}
