import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 p-6 sm:p-8">
      <h1 className="text-4xl font-semibold">JSoc Cooking</h1>
      <p className="text-lg text-gray-700">
        Plan Friday night dinners and Shabbat lunches: menus from your own and shared recipes,
        shopping lists sized to attendance and budget, and an optional cooking schedule.
      </p>
      <Link
        href="/login"
        className="w-fit rounded-md bg-blue-700 px-5 py-2.5 font-medium text-white hover:bg-blue-800"
      >
        Sign in
      </Link>
    </main>
  );
}
