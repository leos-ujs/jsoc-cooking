// Supabase sends people here after they click the email link or finish Google sign-in.
// We swap the one-time code for a login session, then go to the dashboard
// (or to the "set a password" page if they came from "Forgot password?").
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const cookieStore = await cookies();
      const next = cookieStore.get("after_login")?.value;
      cookieStore.delete("after_login");
      const target = next === "/account/password" ? next : "/dashboard";
      return NextResponse.redirect(`${origin}${target}`);
    }
  }
  return NextResponse.redirect(`${origin}/login?error=Sign-in+link+expired`);
}
