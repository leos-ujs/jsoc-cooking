// Shared bits for events: labels, and the database reads the planner and
// price book both need. Queries run as the signed-in user, so row-level
// security decides which rows come back.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Price } from "./costing";
import type { Course, Kashrut } from "./recipes";

export type EventType = "fnd" | "shabbat_lunch" | "other";

export const EVENT_TYPES: { value: EventType; label: string }[] = [
  { value: "fnd", label: "Friday night dinner" },
  { value: "shabbat_lunch", label: "Shabbat lunch" },
  { value: "other", label: "Other meal" },
];

export function eventTypeLabel(t: EventType) {
  return EVENT_TYPES.find((x) => x.value === t)?.label ?? t;
}

// Past Leeds FNDs ran at about £5.10–£5.80 a head, so new events start here
// unless the JSoc has set its own default.
export const DEFAULT_BUDGET_PER_HEAD = 5.5;

export function eventTitle(e: { title: string | null; type: EventType }) {
  return e.title?.trim() || eventTypeLabel(e.type);
}

/** "Fri 16 Jan 2027" */
export function formatEventDate(isoDate: string) {
  // Dates are stored without a time; read them as local dates, not UTC midnight.
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Today's date as YYYY-MM-DD in UK time, for "upcoming" vs "past". */
export function todayIso() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
}

export type EventRow = {
  id: string;
  jsoc_id: string;
  type: EventType;
  title: string | null;
  event_date: string;
  serve_time: string | null;
  expected_attendance: number;
  budget_gbp: number | null;
  kashrut: Kashrut;
  location: string | null;
  allergy_notes: string | null;
  diet_counts: unknown; // see parseDietCounts in diets.ts
  default_supplier_id: string | null;
};

export const EVENT_COLUMNS =
  "id, jsoc_id, type, title, event_date, serve_time, expected_attendance, budget_gbp, kashrut, location, allergy_notes, diet_counts, default_supplier_id";

// ---------------------------------------------------------------------------
// Data for costing
// ---------------------------------------------------------------------------

export async function getPrices(supabase: SupabaseClient): Promise<Price[]> {
  const { data } = await supabase
    .from("price")
    .select("ingredient_id, jsoc_id, price_gbp, pack_size, pack_unit, source, updated_at")
    .is("supplier_id", null);
  return (data ?? []).map((p) => ({
    ingredientId: p.ingredient_id,
    jsocId: p.jsoc_id,
    priceGbp: Number(p.price_gbp),
    packSize: Number(p.pack_size),
    packUnit: p.pack_unit,
    source: p.source,
    updatedAt: p.updated_at,
  }));
}

export type PlannerIngredient = {
  id: string;
  name: string;
  gramsEach: number | null;
  needsHechsher: boolean;
  defaultUnit: string;
  aisle: string | null;
  kind: "food" | "drinks" | "kiddush" | "disposables" | "fee" | "other";
  kashrut: Kashrut;
};

export async function getPlannerIngredients(supabase: SupabaseClient): Promise<PlannerIngredient[]> {
  const { data } = await supabase
    .from("ingredient")
    .select("id, name, grams_each, needs_hechsher, default_unit, aisle, kind, kashrut")
    .order("name");
  return (data ?? []).map((i) => ({
    id: i.id,
    name: i.name,
    gramsEach: i.grams_each == null ? null : Number(i.grams_each),
    needsHechsher: i.needs_hechsher,
    defaultUnit: i.default_unit,
    aisle: i.aisle,
    kind: i.kind,
    kashrut: i.kashrut,
  }));
}

// A recipe with just what the menu planner needs to scale and cost it.
export type PlannerRecipe = {
  id: string;
  title: string;
  course: Course;
  kashrut: Kashrut;
  servings: number;
  isVegetarian: boolean;
  isVegan: boolean;
  allergens: string[];
  ownerJsocId: string;
  ownerJsocName: string;
  lines: {
    ingredientId: string;
    quantity: number | null;
    unit: string;
    toTaste: boolean;
    note: string | null;
  }[];
};

export async function getPlannerRecipes(supabase: SupabaseClient): Promise<PlannerRecipe[]> {
  const { data } = await supabase
    .from("recipe")
    .select(
      `id, title, course, kashrut, servings, is_vegetarian, is_vegan, allergens, owner_jsoc_id,
       jsoc:owner_jsoc_id ( name ),
       recipe_ingredient ( ingredient_id, quantity, unit, to_taste, note, position )`,
    )
    .order("title");
  return (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    course: r.course,
    kashrut: r.kashrut,
    servings: r.servings,
    isVegetarian: r.is_vegetarian,
    isVegan: r.is_vegan,
    allergens: r.allergens ?? [],
    ownerJsocId: r.owner_jsoc_id,
    ownerJsocName: (r.jsoc as unknown as { name: string } | null)?.name ?? "Unknown JSoc",
    lines: (
      r.recipe_ingredient as unknown as {
        ingredient_id: string;
        quantity: number | null;
        unit: string;
        to_taste: boolean;
        note: string | null;
        position: number;
      }[]
    )
      .sort((a, b) => a.position - b.position)
      .map((l) => ({
        ingredientId: l.ingredient_id,
        quantity: l.quantity == null ? null : Number(l.quantity),
        unit: l.unit,
        toTaste: l.to_taste,
        note: l.note,
      })),
  }));
}
