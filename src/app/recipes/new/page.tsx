import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getIngredients, getUserAndJsocs } from "@/lib/data";
import { RecipeForm } from "../RecipeForm";

// Add a recipe to one of your JSocs (cooks and admins only).
export default function NewRecipePage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-4xl px-4 py-6 sm:p-6 text-gray-600">Loading…</main>}>
      <NewRecipe />
    </Suspense>
  );
}

async function NewRecipe() {
  const supabase = await createClient();
  const [{ jsocs }, ingredients] = await Promise.all([
    getUserAndJsocs(supabase),
    getIngredients(supabase),
  ]);
  const editable = jsocs.filter((j) => j.role !== "viewer");

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <Link href="/recipes" className="text-sm text-blue-700 hover:underline">
        ← All recipes
      </Link>
      <h1 className="mb-6 mt-3 text-2xl font-semibold">New recipe</h1>
      {editable.length === 0 ? (
        <p className="text-gray-600">
          Only cooks and admins can add recipes. Ask your JSoc admin to make you a cook.
        </p>
      ) : (
        <RecipeForm
          ingredients={ingredients}
          jsocs={editable}
          initial={{
            jsocId: editable[0].id,
            title: "",
            course: "",
            servings: 1,
            kashrut: "parev",
            isVegetarian: false,
            isVegan: false,
            allergens: [],
            isShared: false,
            prepMinutes: 0,
            cookMinutes: 0,
            restMinutes: 0,
            lines: [],
            steps: [],
          }}
        />
      )}
    </main>
  );
}
