import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { createClient } from "@/lib/supabase/server";
import { canEdit, getUserAndJsocs } from "@/lib/data";
import {
  EVENT_COLUMNS,
  getPlannerIngredients,
  getPlannerRecipes,
  getPrices,
  type EventRow,
} from "@/lib/events";
import { parseDietCounts } from "@/lib/diets";
import { EventHeader } from "./EventHeader";
import { MenuPlanner, type Extra, type MenuItem } from "./MenuPlanner";

// One event: its details, and the menu planner with live cost per head.
export default function EventPage({ params }: PageProps<"/events/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Event params={params} />
    </Suspense>
  );
}

async function Event({ params }: { params: PageProps<"/events/[id]">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ jsocs }, { data }, recipes, prices, ingredients] = await Promise.all([
    getUserAndJsocs(supabase),
    supabase
      .from("event")
      .select(
        `${EVENT_COLUMNS}, jsoc:jsoc_id ( name ),
        menu_item ( id, recipe_id, course, servings_override, position, diet_track ),
        event_extra ( id, ingredient_id, per_person, unit, position )`,
      )
      .eq("id", id)
      .maybeSingle(),
    getPlannerRecipes(supabase),
    getPrices(supabase),
    getPlannerIngredients(supabase),
  ]);
  if (!data) notFound();

  const e = data as unknown as EventRow & {
    jsoc: { name: string } | null;
    menu_item: {
      id: string;
      recipe_id: string;
      course: string | null;
      servings_override: number | null;
      position: number;
      diet_track: string;
    }[];
    event_extra: { id: string; ingredient_id: string; per_person: number; unit: string; position: number }[];
  };
  const editable = canEdit(jsocs, e.jsoc_id);
  const menu: MenuItem[] = e.menu_item
    .sort((a, b) => a.position - b.position)
    .map((m) => ({
      id: m.id,
      recipeId: m.recipe_id,
      course: (m.course as MenuItem["course"]) ?? null,
      servingsOverride: m.servings_override,
      dietTrack: m.diet_track,
    }));
  const extras: Extra[] = e.event_extra
    .sort((a, b) => a.position - b.position)
    .map((x) => ({ id: x.id, ingredientId: x.ingredient_id, perPerson: Number(x.per_person), unit: x.unit }));

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <EventHeader
        event={e}
        current="menu"
        editable={editable}
        jsocName={jsocs.length > 1 ? e.jsoc?.name : undefined}
      />

      <MenuPlanner
        event={{
          id: e.id,
          jsocId: e.jsoc_id,
          attendance: e.expected_attendance,
          budget: e.budget_gbp == null ? null : Number(e.budget_gbp),
          kashrut: e.kashrut,
          dietCounts: parseDietCounts(e.diet_counts),
        }}
        menu={menu}
        extras={extras}
        recipes={recipes}
        prices={prices}
        ingredients={ingredients}
        editable={editable}
      />
    </main>
  );
}
