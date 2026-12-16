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
  if (!user) return { user: null, jsocs: [] as MyJsoc[] };

  const { data } = await supabase
    .from("membership")
    .select("role, jsoc:jsoc_id ( id, name, typical_attendance )")
    .eq("user_id", user.id);

  const jsocs = (data ?? [])
    .map((m) => {
      const j = m.jsoc as unknown as Omit<MyJsoc, "role">;
      return { ...j, role: m.role as MyJsoc["role"] };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return { user, jsocs };
}

export function canEdit(jsocs: MyJsoc[], jsocId: string) {
  return jsocs.some((j) => j.id === jsocId && (j.role === "admin" || j.role === "cook"));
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
