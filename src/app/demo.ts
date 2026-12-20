"use server";

// Demo mode: no login. A visitor picks their JSoc on the landing page, and we
// sign them in with an anonymous Supabase account (no email or password) and
// make them a cook of that JSoc. Picking again switches JSoc but keeps the same
// account, so the recipes they added stay theirs to edit.
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function enterDemo(formData: FormData) {
  const jsocId = String(formData.get("jsocId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(jsocId)) redirect("/?error=Pick+your+JSoc");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Admins and other real accounts already have their JSocs.
  if (user && !user.is_anonymous) redirect("/dashboard");

  if (!user) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error)
      redirect(`/?error=${encodeURIComponent(`Couldn't start the demo: ${error.message}`)}`);
  }

  const { error } = await supabase.rpc("join_demo_jsoc", { p_jsoc: jsocId });
  if (error) redirect(`/?error=${encodeURIComponent(`Couldn't join that JSoc: ${error.message}`)}`);
  redirect("/dashboard");
}
