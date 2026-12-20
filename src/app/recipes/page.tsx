import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getUserAndJsocs } from "@/lib/data";
import { RecipeBrowser, type RecipeCard } from "./RecipeBrowser";

// The recipe book: your JSocs' recipes plus recipes other JSocs have shared.
// The server loads every recipe you're allowed to see (the database's security
// rules do the filtering), then RecipeBrowser searches and filters them instantly
// in the browser.
export default function RecipesPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-6xl px-4 py-6 sm:p-6 text-gray-600">Loading recipes…</main>}>
      <Recipes />
    </Suspense>
  );
}

async function Recipes() {
  const supabase = await createClient();
  const { jsocs } = await getUserAndJsocs(supabase);

  const { data, error } = await supabase
    .from("recipe")
    .select(
      `id, title, course, owner_jsoc_id, kashrut, allergens, is_vegetarian, is_vegan, is_shared,
       prep_minutes, cook_minutes,
       jsoc:owner_jsoc_id ( name ),
       recipe_ingredient ( ingredient:ingredient_id ( name ) )`,
    )
    .order("title");

  if (error) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:p-6">
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          Couldn&apos;t load recipes: {error.message}
        </p>
      </main>
    );
  }

  const recipes: RecipeCard[] = (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    ownerJsocId: r.owner_jsoc_id,
    ownerJsocName: (r.jsoc as unknown as { name: string } | null)?.name ?? "Unknown JSoc",
    course: r.course,
    kashrut: r.kashrut,
    allergens: r.allergens ?? [],
    isVegetarian: r.is_vegetarian,
    isVegan: r.is_vegan,
    isShared: r.is_shared,
    minutes: r.prep_minutes + r.cook_minutes,
    ingredients: (r.recipe_ingredient as unknown as { ingredient: { name: string } | null }[])
      .map((ri) => ri.ingredient?.name)
      .filter((n): n is string => !!n),
  }));

  return <RecipeBrowser recipes={recipes} myJsocs={jsocs} />;
}
