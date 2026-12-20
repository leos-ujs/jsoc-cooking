import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getUserAndJsocs } from "@/lib/data";
import {
  EVENT_COLUMNS,
  eventTitle,
  eventTypeLabel,
  formatEventDate,
  getPlannerIngredients,
  getPlannerRecipes,
  getPrices,
  todayIso,
  type EventRow,
} from "@/lib/events";
import { costRecipe, formatGbp, makePriceLookup } from "@/lib/costing";
import { KashrutTag } from "@/components/Tags";

// All events for your JSocs, upcoming first, each with its estimated cost per head.
export default function EventsPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-5xl px-4 py-6 sm:p-6 text-gray-600">Loading events…</main>}>
      <Events />
    </Suspense>
  );
}

async function Events() {
  const supabase = await createClient();
  const [{ jsocs }, eventsRes, recipes, prices, ingredients] = await Promise.all([
    getUserAndJsocs(supabase),
    supabase
      .from("event")
      .select(`${EVENT_COLUMNS}, menu_item ( recipe_id, servings_override )`)
      .order("event_date", { ascending: true }),
    getPlannerRecipes(supabase),
    getPrices(supabase),
    getPlannerIngredients(supabase),
  ]);

  const canCreate = jsocs.some((j) => j.role !== "viewer");
  const jsocName = new Map(jsocs.map((j) => [j.id, j.name]));
  const recipeById = new Map(recipes.map((r) => [r.id, r]));
  const gramsEach = new Map(ingredients.map((i) => [i.id, i.gramsEach]));

  type Row = EventRow & { menu_item: { recipe_id: string; servings_override: number | null }[] };
  const events = ((eventsRes.data ?? []) as unknown as Row[]).map((e) => {
    const priceFor = makePriceLookup(prices, e.jsoc_id);
    let total = 0;
    for (const mi of e.menu_item) {
      const r = recipeById.get(mi.recipe_id);
      if (r) total += costRecipe(r, mi.servings_override ?? e.expected_attendance, priceFor, gramsEach).total;
    }
    return { ...e, dishes: e.menu_item.length, total };
  });

  const today = todayIso();
  const upcoming = events.filter((e) => e.event_date >= today);
  const past = events.filter((e) => e.event_date < today).reverse();

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Events</h1>
          <p className="mt-1 text-sm text-gray-600">
            Friday night dinners and Shabbat lunches: build the menu and see what it costs a head.
          </p>
        </div>
        {canCreate && (
          <Link
            href="/events/new"
            className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
          >
            New event
          </Link>
        )}
      </div>

      {eventsRes.error && (
        <p className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">
          Couldn&apos;t load events: {eventsRes.error.message}
        </p>
      )}

      {jsocs.length === 0 ? (
        <p className="mt-8 text-gray-600">
          You&apos;re not part of a JSoc yet. Ask UJS or your JSoc admin to add you.
        </p>
      ) : events.length === 0 ? (
        <div className="mt-8 rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center">
          <p className="font-medium">No events yet</p>
          <p className="mt-1 text-sm text-gray-600">
            {canCreate
              ? "Create your next FND or Shabbat lunch to start building the menu."
              : "When a cook plans an event, it will show up here."}
          </p>
          {canCreate && (
            <Link
              href="/events/new"
              className="mt-4 inline-block rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
            >
              Plan an event
            </Link>
          )}
        </div>
      ) : (
        <>
          <EventList title="Coming up" events={upcoming} jsocName={jsocName} showJsoc={jsocs.length > 1} />
          <EventList title="Past" events={past} jsocName={jsocName} showJsoc={jsocs.length > 1} />
        </>
      )}
    </main>
  );
}

function EventList({
  title,
  events,
  jsocName,
  showJsoc,
}: {
  title: string;
  events: (EventRow & { dishes: number; total: number })[];
  jsocName: Map<string, string>;
  showJsoc: boolean;
}) {
  if (events.length === 0) return null;
  return (
    <section className="mt-8">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">{title}</h2>
      <ul className="mt-2 divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
        {events.map((e) => {
          const perHead = e.total / e.expected_attendance;
          const budgetPerHead = e.budget_gbp != null ? Number(e.budget_gbp) / e.expected_attendance : null;
          const over = budgetPerHead != null && perHead > budgetPerHead;
          return (
            <li key={e.id}>
              <Link
                href={`/events/${e.id}`}
                className="flex flex-col gap-2 p-4 hover:bg-gray-50 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="w-32 shrink-0 text-sm font-medium text-gray-700">
                  {formatEventDate(e.event_date)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{eventTitle(e)}</span>
                    <KashrutTag kashrut={e.kashrut} />
                  </div>
                  <p className="mt-0.5 text-sm text-gray-600">
                    {e.title ? `${eventTypeLabel(e.type)} · ` : ""}
                    {e.expected_attendance} people
                    {e.location ? ` · ${e.location}` : ""}
                    {showJsoc ? ` · ${jsocName.get(e.jsoc_id) ?? ""}` : ""}
                  </p>
                </div>
                <div className="text-sm sm:text-right">
                  {e.dishes === 0 ? (
                    <span className="text-gray-500">No menu yet</span>
                  ) : (
                    <>
                      <span className={`font-semibold ${over ? "text-red-700" : "text-gray-900"}`}>
                        {formatGbp(perHead)} a head
                      </span>
                      <span className="block text-xs text-gray-500">
                        {e.dishes} {e.dishes === 1 ? "dish" : "dishes"}
                        {budgetPerHead != null && ` · budget ${formatGbp(budgetPerHead)}`}
                      </span>
                    </>
                  )}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
