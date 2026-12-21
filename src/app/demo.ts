"use server";

// Demo sign-in: pick your JSoc and type your email. No password, no email to click.
//
// Behind the scenes each email gets a real Supabase account whose password is
// worked out on the server from the email and the service role key, so the
// visitor never sees or sets one. The account is marked as a demo account
// (app_metadata.demo), which the database treats as a "guest": a cook who can
// only edit or delete the recipes they added. Coming back with the same email,
// on any device, signs them into the same account, so their recipes stay theirs.
//
// Real accounts (like UJS admins) were not created here, so their password
// won't match and this can't sign into them: they use /login.
import { createHmac } from "node:crypto";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

function demoPassword(email: string) {
  return createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update(`uj-cook-demo:${email}`)
    .digest("hex");
}

function fail(message: string): never {
  redirect(`/?error=${encodeURIComponent(message)}`);
}

export async function enterDemo(formData: FormData) {
  const jsocId = String(formData.get("jsocId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(jsocId)) fail("Pick your JSoc.");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Admins and other full accounts already have their JSocs.
  if (user && !user.app_metadata?.demo) redirect("/dashboard");

  // Signed out: sign in (or sign up) with the email they typed.
  if (!user) {
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Enter your email address.");
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) fail("The demo isn't set up yet. Ask UJS.");

    const password = demoPassword(email);
    let { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      const { error: createError } = await createAdminClient().auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { demo: true },
      });
      if (createError)
        fail(
          /already|exists|registered/i.test(createError.message)
            ? "That email has a full UJ-Cook account. Use “Sign in” below."
            : `Couldn't sign you in: ${createError.message}`,
        );
      ({ error } = await supabase.auth.signInWithPassword({ email, password }));
      if (error) fail(`Couldn't sign you in: ${error.message}`);
    }
  }

  const { error } = await supabase.rpc("join_demo_jsoc", { p_jsoc: jsocId });
  if (error) fail(`Couldn't join that JSoc: ${error.message}`);
  redirect("/dashboard");
}
