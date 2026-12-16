"use server";

// Server actions for the recipe book: save (create or edit), copy and delete.
// They run on the server as the signed-in user, so the database's security
// rules still decide what's allowed (only cooks and admins of the recipe's JSoc
// can change it).
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { COURSES, type Course, type Kashrut } from "@/lib/recipes";

export type RecipeInput = {
  id?: string;
  jsocId: string;
  title: string;
  course: Course | "";
  servings: number;
  kashrut: Kashrut;
  isVegetarian: boolean;
  isVegan: boolean;
  allergens: string[];
  isShared: boolean;
  prepMinutes: number;
  cookMinutes: number;
  restMinutes: number;
  lines: {
    name: string;
    quantity: number | null;
    unit: string;
    note: string;
    toTaste: boolean;
    newKashrut?: Kashrut; // only for an ingredient not yet in the master list
  }[];
  steps: string[];
};

export type SaveState = { error?: string };

export async function saveRecipe(_prev: SaveState, formData: FormData): Promise<SaveState> {
  let input: RecipeInput;
  try {
    input = JSON.parse(String(formData.get("data")));
  } catch {
    return { error: "Something went wrong reading the form. Please try again." };
  }

  const title = input.title.trim();
  if (!title) return { error: "Give the recipe a name." };
  if (!COURSES.some((c) => c.value === input.course))
    return { error: "Choose a course: starter/soup, main, side or dessert." };
  if (!(input.servings > 0)) return { error: "Say how many people the amounts are for." };
  const lines = input.lines.filter((l) => l.name.trim());
  for (const l of lines) {
    if (!l.toTaste && !(l.quantity && l.quantity > 0))
      return { error: `Add an amount for “${l.name}”, or tick “to taste”.` };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You've been signed out. Sign in again and retry." };

  // 1. Match each line to the shared ingredient list, adding any new ones.
  const names = [...new Set(lines.map((l) => l.name.trim().toLowerCase()))];
  const ingredientIds = new Map<string, string>();
  if (names.length) {
    const { data: found, error } = await supabase
      .from("ingredient")
      .select("id, name")
      .in("name", names);
    if (error) return { error: error.message };
    found?.forEach((i) => ingredientIds.set(i.name, i.id));

    const missing = names.filter((n) => !ingredientIds.has(n));
    if (missing.length) {
      const rows = missing.map((n) => {
        const line = lines.find((l) => l.name.trim().toLowerCase() === n)!;
        const kashrut = line.newKashrut ?? "parev";
        return {
          name: n,
          default_unit: line.unit,
          kashrut,
          is_vegetarian: kashrut !== "meat",
          is_vegan: kashrut === "parev",
          needs_hechsher: true, // new items default to "check the hechsher"
        };
      });
      const { data: added, error: addError } = await supabase
        .from("ingredient")
        .insert(rows)
        .select("id, name");
      if (addError) return { error: `Couldn't add new ingredients: ${addError.message}` };
      added?.forEach((i) => ingredientIds.set(i.name, i.id));
    }
  }

  // 2. Save the recipe itself.
  const fields = {
    title,
    course: input.course,
    servings: Math.round(input.servings),
    kashrut: input.kashrut,
    is_vegetarian: input.isVegetarian || input.isVegan,
    is_vegan: input.isVegan,
    allergens: input.allergens,
    is_shared: input.isShared,
    prep_minutes: Math.max(0, Math.round(input.prepMinutes || 0)),
    cook_minutes: Math.max(0, Math.round(input.cookMinutes || 0)),
    rest_minutes: Math.max(0, Math.round(input.restMinutes || 0)),
    updated_at: new Date().toISOString(),
  };

  let recipeId = input.id;
  if (recipeId) {
    const { data, error } = await supabase
      .from("recipe")
      .update(fields)
      .eq("id", recipeId)
      .select("id");
    if (error) return { error: error.message };
    if (!data?.length) return { error: "You don't have permission to edit this recipe." };
  } else {
    const { data, error } = await supabase
      .from("recipe")
      .insert({ ...fields, owner_jsoc_id: input.jsocId, created_by: user.id })
      .select("id")
      .single();
    if (error) return { error: error.message };
    recipeId = data.id;
  }

  // 3. Replace the ingredient lines and method steps with what's in the form.
  const del1 = await supabase.from("recipe_ingredient").delete().eq("recipe_id", recipeId);
  const del2 = await supabase.from("recipe_step").delete().eq("recipe_id", recipeId);
  if (del1.error || del2.error) return { error: (del1.error ?? del2.error)!.message };

  if (lines.length) {
    const { error } = await supabase.from("recipe_ingredient").insert(
      lines.map((l, i) => ({
        recipe_id: recipeId,
        ingredient_id: ingredientIds.get(l.name.trim().toLowerCase()),
        quantity: l.toTaste ? null : l.quantity,
        unit: l.unit,
        note: l.note.trim() || null,
        to_taste: l.toTaste,
        position: i,
      })),
    );
    if (error) return { error: `Saved the recipe but not its ingredients: ${error.message}` };
  }

  const steps = input.steps.map((s) => s.trim()).filter(Boolean);
  if (steps.length) {
    const { error } = await supabase
      .from("recipe_step")
      .insert(steps.map((instruction, i) => ({ recipe_id: recipeId, position: i, instruction })));
    if (error) return { error: `Saved the recipe but not its method: ${error.message}` };
  }

  redirect(`/recipes/${recipeId}`);
}

// Copy another JSoc's shared recipe into one of yours, so you can tweak it.
// The copy remembers where it came from, and the page credits the original JSoc.
export async function copyRecipe(formData: FormData) {
  const recipeId = String(formData.get("recipeId"));
  const jsocId = String(formData.get("jsocId"));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: r } = await supabase
    .from("recipe")
    .select(
      `title, course, servings, method, prep_minutes, cook_minutes, rest_minutes, kashrut, allergens,
       is_vegetarian, is_vegan,
       recipe_ingredient ( ingredient_id, quantity, unit, note, position, to_taste ),
       recipe_step ( position, instruction, day_offset, minutes, helpers_needed )`,
    )
    .eq("id", recipeId)
    .single();
  if (!r) redirect(`/recipes/${recipeId}`);

  const { recipe_ingredient, recipe_step, ...fields } = r;
  const { data: copy, error } = await supabase
    .from("recipe")
    .insert({
      ...fields,
      owner_jsoc_id: jsocId,
      copied_from_id: recipeId,
      is_shared: false,
      created_by: user?.id,
    })
    .select("id")
    .single();
  if (error || !copy) throw new Error(error?.message ?? "Couldn't copy the recipe");

  if (recipe_ingredient.length)
    await supabase
      .from("recipe_ingredient")
      .insert(recipe_ingredient.map((l) => ({ ...l, recipe_id: copy.id })));
  if (recipe_step.length)
    await supabase.from("recipe_step").insert(recipe_step.map((s) => ({ ...s, recipe_id: copy.id })));

  redirect(`/recipes/${copy.id}`);
}

export async function deleteRecipe(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const id = String(formData.get("id"));
  const supabase = await createClient();
  const { data, error } = await supabase.from("recipe").delete().eq("id", id).select("id");
  if (error) {
    if (error.code === "23503")
      return { error: "This recipe is on an event menu, so it can't be deleted yet." };
    return { error: error.message };
  }
  if (!data?.length) return { error: "You don't have permission to delete this recipe." };
  redirect("/recipes");
}
