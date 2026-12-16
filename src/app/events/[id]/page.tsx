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
import { MenuPlanner, type MenuItem } from "./MenuPlanner";
import { duplicateEvent } from "../actions";

// One event: its details, and the menu planner with live cost per head.
export default function EventPage({ params }: PageProps<"/events/[id]">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-6xl p-6 text-gray-600">Loading…</main>}>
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
      .select(`${EVENT_COLUMNS}, jsoc:jsoc_id ( name ), menu_item ( id, recipe_id, course, servings_override, position )`)
      .eq("id", id)
      .maybeSingle(),
    getPlannerRecipes(supabase),
    getPrices(supabase),
    getPlannerIngredients(supabase),
  ]);
  if (!data) notFound();

  const e = data as unknown as EventRow & {
    jsoc: { name: string } | null;
    menu_item: { id: string; recipe_id: string; course: string | null; servings_override: number | null; position: number }[];
  };
  const editable = canEdit(jsocs, e.jsoc_id);
  const menu: MenuItem[] = e.menu_item
    .sort((a, b) => a.position - b.position)
    .map((m) => ({
      id: m.id,
      recipeId: m.recipe_id,
      course: (m.course as MenuItem["course"]) ?? null,
      servingsOverride: m.servings_override,
    }));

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
              <span className="text-gray-500">Allergy and diet notes: </span>
              <span className="font-medium text-gray-800">{e.allergy_notes}</span>
            </p>
          )}
        </div>
        {editable && (
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/events/${e.id}/edit`}
              className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50"
            >
              Edit details
            </Link>
            <form action={duplicateEvent}>
              <input type="hidden" name="id" value={e.id} />
              <button
                className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50"
                title="Copy this event and its menu to one week later"
              >
                Same again next week
              </button>
            </form>
          </div>
        )}
      </div>

      <MenuPlanner
        event={{
          id: e.id,
          jsocId: e.jsoc_id,
          attendance: e.expected_attendance,
          budget: e.budget_gbp == null ? null : Number(e.budget_gbp),
          kashrut: e.kashrut,
        }}
        menu={menu}
        recipes={recipes}
        prices={prices}
        ingredients={ingredients}
        editable={editable}
      />
    </main>
  );
}
