import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { canEdit, getUserAndJsocs } from "@/lib/data";
import {
  EVENT_COLUMNS,
  eventTitle,
  eventTypeLabel,
  formatEventDate,
  getPlannerIngredients,
  getPlannerRecipes,
  getPrices,
  type EventRow,
} from "@/lib/events";
import { KashrutTag } from "@/components/Tags";
import { parseDietCounts } from "@/lib/diets";
import { MenuPlanner, type Extra, type MenuItem } from "./MenuPlanner";

// One event: its details, and the menu planner with live cost per head.
export default function EventPage({ params }: PageProps<"/events/[id]">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-6xl px-4 py-6 sm:p-6 text-gray-600">Loading…</main>}>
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

  const serve = e.serve_time ? e.serve_time.slice(0, 5) : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <Link href="/events" className="text-sm text-blue-700 hover:underline">
        ← All events
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-semibold">{eventTitle(e)}</h1>
            <KashrutTag kashrut={e.kashrut} />
          </div>
          <p className="mt-1 text-sm text-gray-600">
            {formatEventDate(e.event_date)}
            {serve && `, serving at ${serve}`}
            {e.title && ` · ${eventTypeLabel(e.type)}`}
            {e.location && ` · ${e.location}`}
            {jsocs.length > 1 && e.jsoc && ` · ${e.jsoc.name}`}
          </p>
          {e.allergy_notes && (
            <p className="mt-1 text-sm">
              <span className="text-gray-500">Notes: </span>
              <span className="font-medium text-gray-800">{e.allergy_notes}</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/events/${e.id}/schedule`}
            className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
          >
            Cooking schedule →
          </Link>
          <Link
            href={`/events/${e.id}/shopping`}
            className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
          >
            Shopping list →
          </Link>
          {editable && (
            <>
            <Link
              href={`/events/${e.id}/edit`}
              className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50"
            >
              Edit details
            </Link>
            <Link
              href={`/events/${e.id}/copy`}
              className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50"
              title="Start a new event from this one: menu, extras, shopping changes, to-dos and schedule"
            >
              Copy plan
            </Link>
            </>
          )}
        </div>
      </div>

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
