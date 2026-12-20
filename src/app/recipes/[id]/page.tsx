import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { canEditRecipe, getUserAndJsocs } from "@/lib/data";
import { AllergenList, CourseTag, DietTags, KashrutTag, SharedTag } from "@/components/Tags";
import { DEFAULT_HEADCOUNT, formatMinutes, type Kashrut } from "@/lib/recipes";
import { Scaler, type Line } from "./Scaler";
import { copyRecipe } from "../actions";

// One recipe: who made it, its tags, and the ingredient list scaled to a headcount.
export default function RecipePage({ params }: PageProps<"/recipes/[id]">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-4xl px-4 py-6 sm:p-6 text-gray-600">Loading…</main>}>
      <Recipe params={params} />
    </Suspense>
  );
}

async function Recipe({ params }: { params: PageProps<"/recipes/[id]">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [me, { data: r }] = await Promise.all([
    getUserAndJsocs(supabase),
    supabase
      .from("recipe")
      .select(
        `id, title, course, servings, method, prep_minutes, cook_minutes, rest_minutes, kashrut, allergens,
         is_vegetarian, is_vegan, is_shared, owner_jsoc_id, created_by, updated_at,
         jsoc:owner_jsoc_id ( name, typical_attendance ),
         copied_from:copied_from_id ( id, title, jsoc:owner_jsoc_id ( name ) ),
         recipe_ingredient ( id, quantity, unit, note, position, to_taste,
           ingredient:ingredient_id ( name, kashrut, allergens, needs_hechsher ) ),
         recipe_step ( id, position, instruction, day_offset, minutes, helpers_needed )`,
      )
      .eq("id", id)
      .maybeSingle(),
  ]);
  if (!r) notFound();
  const { jsocs } = me;

  const owner = r.jsoc as unknown as { name: string; typical_attendance: number | null };
  const copiedFrom = r.copied_from as unknown as {
    id: string;
    title: string;
    jsoc: { name: string } | null;
  } | null;
  const isOurs = jsocs.some((j) => j.id === r.owner_jsoc_id);
  const editable = canEditRecipe(me, r);
  const copyTargets = jsocs.filter((j) => j.role !== "viewer" && j.id !== r.owner_jsoc_id);

  const lines: Line[] = (
    r.recipe_ingredient as unknown as {
      id: string;
      quantity: number | null;
      unit: string;
      note: string | null;
      position: number;
      to_taste: boolean;
      ingredient: { name: string; kashrut: Kashrut; allergens: string[]; needs_hechsher: boolean };
    }[]
  )
    .sort((a, b) => a.position - b.position)
    .map((l) => ({
      id: l.id,
      name: l.ingredient.name,
      quantity: l.quantity == null ? null : Number(l.quantity),
      unit: l.unit,
      note: l.note,
      toTaste: l.to_taste,
      needsCheck: l.ingredient.needs_hechsher,
    }));

  const steps = (
    r.recipe_step as unknown as {
      id: string;
      position: number;
      instruction: string;
      day_offset: number;
      minutes: number | null;
    }[]
  ).sort((a, b) => a.position - b.position);

  // Start the scaler at the headcount of the user's own JSoc if they have one set.
  const myJsoc = jsocs.find((j) => j.id === r.owner_jsoc_id) ?? jsocs[0];
  const startHeadcount =
    myJsoc?.typical_attendance ?? owner.typical_attendance ?? DEFAULT_HEADCOUNT;

  const times = [
    ["Prep", r.prep_minutes],
    ["Cook", r.cook_minutes],
    ["Rest", r.rest_minutes],
  ].filter(([, m]) => (m as number) > 0) as [string, number][];

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <Link href="/recipes" className="text-sm text-blue-700 hover:underline">
        ← All recipes
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">{r.title}</h1>
          <p className="mt-1 text-sm text-gray-600">
            {isOurs ? "From " : "Shared by "}
            <span className="font-medium text-gray-800">{owner.name}</span>
            {copiedFrom && (
              <>
                {" · based on "}
                <Link href={`/recipes/${copiedFrom.id}`} className="text-blue-700 hover:underline">
                  {copiedFrom.title}
                </Link>
                {copiedFrom.jsoc && ` by ${copiedFrom.jsoc.name}`}
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable && (
            <Link
              href={`/recipes/${r.id}/edit`}
              className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50"
            >
              Edit
            </Link>
          )}
          {copyTargets.length > 0 && !isOurs && (
            <form action={copyRecipe} className="flex gap-2">
              <input type="hidden" name="recipeId" value={r.id} />
              {copyTargets.length > 1 ? (
                <select name="jsocId" className="rounded-md border border-gray-300 bg-white px-2 text-sm">
                  {copyTargets.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input type="hidden" name="jsocId" value={copyTargets[0].id} />
              )}
              <button className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800">
                Copy to {copyTargets.length > 1 ? "my JSoc" : copyTargets[0].name}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <CourseTag course={r.course} />
        <KashrutTag kashrut={r.kashrut} />
        <DietTags vegetarian={r.is_vegetarian} vegan={r.is_vegan} />
        {r.is_shared && <SharedTag />}
        {times.map(([label, m]) => (
          <span key={label} className="text-xs text-gray-600">
            {label} {formatMinutes(m)}
          </span>
        ))}
      </div>
      <p className="mt-2 text-sm">
        <AllergenList allergens={r.allergens ?? []} />
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Scaler lines={lines} servings={r.servings} startHeadcount={startHeadcount} />

        <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Method</h2>
          {steps.length > 0 ? (
            <ol className="mt-3 space-y-3">
              {steps.map((s, i) => (
                <li key={s.id} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-700">
                    {i + 1}
                  </span>
                  <div className="text-sm">
                    <p>{s.instruction}</p>
                    {(s.day_offset < 0 || s.minutes) && (
                      <p className="mt-0.5 text-xs text-gray-500">
                        {s.day_offset < 0 &&
                          (s.day_offset === -1 ? "Day before" : `${-s.day_offset} days before`)}
                        {s.day_offset < 0 && s.minutes ? " · " : ""}
                        {s.minutes ? formatMinutes(s.minutes) : ""}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          ) : r.method ? (
            <p className="mt-3 whitespace-pre-line text-sm">{r.method}</p>
          ) : (
            <p className="mt-3 text-sm text-gray-500">
              No method written yet.
              {editable && (
                <>
                  {" "}
                  <Link href={`/recipes/${r.id}/edit`} className="text-blue-700 hover:underline">
                    Add the steps
                  </Link>
                </>
              )}
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
