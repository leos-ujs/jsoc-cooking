import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { createClient } from "@/lib/supabase/server";
import { canEdit, getUserAndJsocs } from "@/lib/data";
import {
  EVENT_COLUMNS,
  eventTitle,
  formatEventDate,
  getPlannerIngredients,
  getPlannerRecipes,
  getPrices,
  type EventRow,
} from "@/lib/events";
import { parseDietCounts } from "@/lib/diets";
import type { SavedItem, Supplier } from "@/lib/shopping";
import { EventHeader } from "../EventHeader";
import { ShoppingList } from "./ShoppingList";

// The event's shopping list: every ingredient from the menu and extras, added
// up, rounded to packs, priced and grouped by shop.
export default function ShoppingPage({ params }: PageProps<"/events/[id]/shopping">) {
  return (
    <Suspense fallback={<Loading />}>
      <Shopping params={params} />
    </Suspense>
  );
}

async function Shopping({ params }: { params: PageProps<"/events/[id]/shopping">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ jsocs }, { data }, recipes, prices, ingredients, suppliersRes, savedRes] = await Promise.all([
    getUserAndJsocs(supabase),
    supabase
      .from("event")
      .select(
        `${EVENT_COLUMNS},
        menu_item ( id, recipe_id, course, servings_override, position, diet_track ),
        event_extra ( id, ingredient_id, per_person, unit, position )`,
      )
      .eq("id", id)
      .maybeSingle(),
    getPlannerRecipes(supabase),
    getPrices(supabase),
    getPlannerIngredients(supabase),
    supabase.from("supplier").select("id, name, type, jsoc_id").order("name"),
    supabase
      .from("shopping_item")
      .select(
        "id, ingredient_id, label, quantity, unit, supplier_id, price_gbp, is_ticked, in_stock, kashrut_checked, packs_override",
      )
      .eq("event_id", id),
  ]);
  if (!data) notFound();

  const e = data as unknown as EventRow & {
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

  // Only the event's own JSoc's shops, plus the UJS-wide supermarkets.
  const suppliers: Supplier[] = (suppliersRes.data ?? [])
    .filter((s) => s.jsoc_id === null || s.jsoc_id === e.jsoc_id)
    .map((s) => ({ id: s.id, name: s.name, type: s.type, jsocId: s.jsoc_id }))
    // The JSoc's own shops first, then supermarkets A to Z.
    .sort((a, b) => Number(!a.jsocId) - Number(!b.jsocId) || a.name.localeCompare(b.name));

  const editable = canEdit(jsocs, e.jsoc_id);
  const onMenu = new Set(e.menu_item.map((m) => m.recipe_id));

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:p-0">
      <EventHeader
        event={e}
        current="shopping"
        editable={editable}
        jsocName={jsocs.length > 1 ? jsocs.find((j) => j.id === e.jsoc_id)?.name : undefined}
      />
      <ShoppingList
        event={{
          id: e.id,
          jsocId: e.jsoc_id,
          title: eventTitle(e),
          date: formatEventDate(e.event_date),
          attendance: e.expected_attendance,
          budget: e.budget_gbp == null ? null : Number(e.budget_gbp),
          defaultSupplierId: e.default_supplier_id,
          dietCounts: parseDietCounts(e.diet_counts),
        }}
        menu={e.menu_item.map((m) => ({
          recipeId: m.recipe_id,
          course: m.course,
          servingsOverride: m.servings_override,
          dietTrack: m.diet_track,
        }))}
        extras={e.event_extra.map((x) => ({
          ingredientId: x.ingredient_id,
          perPerson: Number(x.per_person),
          unit: x.unit,
        }))}
        recipes={recipes.filter((r) => onMenu.has(r.id))}
        prices={prices}
        ingredients={ingredients}
        suppliers={suppliers}
        saved={(savedRes.data ?? []) as SavedItem[]}
        editable={editable}
      />
    </main>
  );
}
