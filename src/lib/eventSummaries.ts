// Every event you can see, with what the home page and events list say about
// it: how many dishes, what it costs a head, and how far along the jobs are.
import type { SupabaseClient } from "@supabase/supabase-js";
import { costLine, costRecipe, makePriceLookup } from "./costing";
import { dietTracks, parseDietCounts, servingsFor } from "./diets";
import {
  EVENT_COLUMNS,
  getPlannerIngredients,
  getPlannerRecipes,
  getPrices,
  type EventRow,
  type PlannerRecipe,
} from "./events";

export type EventSummary = EventRow & {
  dishes: number;
  perHead: number; // menu and extras, the same figure the menu planner shows
  budgetPerHead: number | null;
  itemsTicked: number;
  tasks: number;
  tasksDone: number;
};

type Row = EventRow & {
  menu_item: {
    recipe_id: string;
    course: string | null;
    servings_override: number | null;
    diet_track: string;
  }[];
  event_extra: { ingredient_id: string; per_person: number; unit: string }[];
  shopping_item: { is_ticked: boolean }[];
  schedule_task: { is_done: boolean }[];
};

/** Events in date order, earliest first. */
export async function getEventSummaries(supabase: SupabaseClient) {
  const [eventsRes, recipes, prices, ingredients] = await Promise.all([
    supabase
      .from("event")
      .select(
        `${EVENT_COLUMNS},
        menu_item ( recipe_id, course, servings_override, diet_track ),
        event_extra ( ingredient_id, per_person, unit ),
        shopping_item ( is_ticked ),
        schedule_task ( is_done )`,
      )
      .order("event_date", { ascending: true }),
    getPlannerRecipes(supabase),
    getPrices(supabase),
    getPlannerIngredients(supabase),
  ]);

  const recipeById = new Map(recipes.map((r) => [r.id, r]));
  const gramsEach = new Map(ingredients.map((i) => [i.id, i.gramsEach]));

  const events = ((eventsRes.data ?? []) as unknown as Row[]).map((e): EventSummary => {
    const attendance = e.expected_attendance;
    const priceFor = makePriceLookup(prices, e.jsoc_id);
    const planned = e.menu_item
      .map((m) => ({ m, r: recipeById.get(m.recipe_id) }))
      .filter((d): d is { m: Row["menu_item"][number]; r: PlannerRecipe } => !!d.r);
    const people = servingsFor(
      planned.map(({ m, r }) => ({
        course: m.course ?? r.course,
        track: m.diet_track,
        dish: r,
        override: m.servings_override,
      })),
      attendance,
      dietTracks(parseDietCounts(e.diet_counts)),
    );
    const food = planned.reduce((s, { r }, i) => s + costRecipe(r, people[i], priceFor, gramsEach).total, 0);
    const extras = e.event_extra.reduce(
      (s, x) =>
        s +
        (costLine(
          { ingredientId: x.ingredient_id, quantity: Number(x.per_person), unit: x.unit, toTaste: false },
          attendance,
          priceFor,
          gramsEach,
        ).cost ?? 0),
      0,
    );
    return {
      ...e,
      dishes: planned.length,
      perHead: (food + extras) / attendance,
      budgetPerHead: e.budget_gbp == null ? null : Number(e.budget_gbp) / attendance,
      itemsTicked: e.shopping_item.filter((i) => i.is_ticked).length,
      tasks: e.schedule_task.length,
      tasksDone: e.schedule_task.filter((t) => t.is_done).length,
    };
  });
  return { events, error: eventsRes.error };
}
