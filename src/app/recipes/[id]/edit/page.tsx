import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { canEditRecipe, getIngredients, getUserAndJsocs } from "@/lib/data";
import type { Course, Kashrut } from "@/lib/recipes";
import { RecipeForm } from "../../RecipeForm";

// Edit a recipe. Only cooks and admins of the recipe's own JSoc get here,
// and demo guests only for recipes they added.
export default function EditRecipePage({ params }: PageProps<"/recipes/[id]/edit">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-4xl px-4 py-6 sm:p-6 text-gray-600">Loading…</main>}>
      <EditRecipe params={params} />
    </Suspense>
  );
}

async function EditRecipe({ params }: { params: PageProps<"/recipes/[id]/edit">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [me, ingredients, { data: r }] = await Promise.all([
    getUserAndJsocs(supabase),
    getIngredients(supabase),
    supabase
      .from("recipe")
      .select(
        `id, owner_jsoc_id, created_by, title, course, servings, kashrut, allergens, is_vegetarian, is_vegan, is_shared,
         prep_minutes, cook_minutes, rest_minutes,
         recipe_ingredient ( quantity, unit, note, position, to_taste, ingredient:ingredient_id ( name ) ),
         recipe_step ( position, instruction )`,
      )
      .eq("id", id)
      .maybeSingle(),
  ]);
  if (!r) notFound();

  const back = (
    <Link href={`/recipes/${id}`} className="text-sm text-blue-700 hover:underline">
      ← Back to recipe
    </Link>
  );

  if (!canEditRecipe(me, r)) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
        {back}
        <p className="mt-4 text-gray-600">
          {me.isGuest
            ? "In the demo you can only edit or delete recipes you added yourself."
            : "Only cooks and admins of the JSoc that owns this recipe can edit it. You can copy it to your own JSoc instead."}
        </p>
      </main>
    );
  }

  const lines = (
    r.recipe_ingredient as unknown as {
      quantity: number | null;
      unit: string;
      note: string | null;
      position: number;
      to_taste: boolean;
      ingredient: { name: string };
    }[]
  )
    .sort((a, b) => a.position - b.position)
    .map((l) => ({
      name: l.ingredient.name,
      quantity: l.quantity == null ? null : Number(l.quantity),
      unit: l.unit,
      note: l.note ?? "",
      toTaste: l.to_taste,
    }));
  const steps = (r.recipe_step as { position: number; instruction: string }[])
    .sort((a, b) => a.position - b.position)
    .map((s) => s.instruction);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      {back}
      <h1 className="mb-6 mt-3 text-2xl font-semibold">Edit {r.title}</h1>
      <RecipeForm
        ingredients={ingredients}
        jsocs={[]}
        initial={{
          id: r.id,
          jsocId: r.owner_jsoc_id,
          title: r.title,
          course: r.course as Course,
          servings: r.servings,
          kashrut: r.kashrut as Kashrut,
          isVegetarian: r.is_vegetarian,
          isVegan: r.is_vegan,
          allergens: r.allergens ?? [],
          isShared: r.is_shared,
          prepMinutes: r.prep_minutes,
          cookMinutes: r.cook_minutes,
          restMinutes: r.rest_minutes,
          lines,
          steps,
        }}
      />
    </main>
  );
}
