// Database reads shared by several pages. Every query runs as the signed-in
// user, so row-level security decides which rows come back.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Kashrut } from "./recipes";

export type MyJsoc = {
  id: string;
  name: string;
  role: "admin" | "cook" | "viewer";
  typical_attendance: number | null;
};

export async function getUserAndJsocs(supabase: SupabaseClient) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { user: null, jsocs: [] as MyJsoc[], isGuest: false, isAdmin: false };

  // Demo guests sign in with just a JSoc and an email (see src/app/demo.ts).
  const isGuest = user.app_metadata?.demo === true;
  const { data: profile } = await supabase
    .from("profile")
    .select("is_ujs_admin")
    .eq("id", user.id)
    .maybeSingle();
  const isAdmin = profile?.is_ujs_admin === true;

  let jsocs: MyJsoc[];
  if (isAdmin) {
    // UJS admins can do everything in every JSoc.
    const { data } = await supabase.from("jsoc").select("id, name, typical_attendance");
    jsocs = (data ?? []).map((j) => ({ ...j, role: "admin" as const }));
  } else {
    const { data } = await supabase
      .from("membership")
      .select("role, jsoc:jsoc_id ( id, name, typical_attendance )")
      .eq("user_id", user.id);
    jsocs = (data ?? []).map((m) => {
      const j = m.jsoc as unknown as Omit<MyJsoc, "role">;
      return { ...j, role: m.role as MyJsoc["role"] };
    });
  }
  jsocs.sort((a, b) => a.name.localeCompare(b.name));
  return { user, jsocs, isGuest, isAdmin };
}

export function canEdit(jsocs: MyJsoc[], jsocId: string) {
  return jsocs.some((j) => j.id === jsocId && (j.role === "admin" || j.role === "cook"));
}

// Guests may only edit or delete recipes they made; everyone else follows canEdit.
// The database enforces the same rule; this just hides buttons that wouldn't work.
export function canEditRecipe(
  me: { user: { id: string } | null; jsocs: MyJsoc[]; isGuest: boolean },
  recipe: { owner_jsoc_id: string; created_by: string | null },
) {
  if (!canEdit(me.jsocs, recipe.owner_jsoc_id)) return false;
  return !me.isGuest || recipe.created_by === me.user?.id;
}

export type IngredientOption = {
  id: string;
  name: string;
  default_unit: string;
  kashrut: Kashrut;
  allergens: string[];
  is_vegetarian: boolean;
  is_vegan: boolean;
};

export async function getIngredients(supabase: SupabaseClient): Promise<IngredientOption[]> {
  const { data } = await supabase
    .from("ingredient")
    .select("id, name, default_unit, kashrut, allergens, is_vegetarian, is_vegan")
    .order("name");
  return (data ?? []) as IngredientOption[];
}
