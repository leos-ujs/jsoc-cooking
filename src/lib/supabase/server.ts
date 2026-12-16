// Supabase client for server code (pages, server actions, route handlers).
// It reads and writes the login cookie so Supabase knows who is asking,
// and the database's row-level security rules do the rest.
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();
  // Supabase reads the clock (to check if the login has expired). Tell Next.js
  // this happens per request, so it doesn't try to bake it into a static page.
  await io();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a server component, where cookies are read-only.
            // The proxy (src/proxy.ts) refreshes the session instead.
          }
        },
      },
    },
  );
}
