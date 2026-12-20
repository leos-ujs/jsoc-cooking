"use server";

// Server actions for the shopping list. Each one returns an error message (if
// any) and refreshes the page. Security rules decide what's allowed: cooks and
// admins change the list, anyone in the JSoc can tick items off.
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { UNITS } from "@/lib/recipes";

type Result = { error?: string };

type ItemPatch = {
  supplier_id?: string | null;
  in_stock?: boolean;
  packs_override?: number | null;
  kashrut_checked?: boolean;
};

/** Save a change to a line worked out from the menu (shop, have it, packs). */
export async function updateItem(
  eventId: string,
  ingredientId: string,
  label: string,
  patch: ItemPatch,
): Promise<Result> {
  if (patch.packs_override != null && !(patch.packs_override >= 0)) return { error: "Packs should be 0 or more." };
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("shopping_item")
    .select("id")
    .eq("event_id", eventId)
    .eq("ingredient_id", ingredientId)
    .maybeSingle();
  const { error } = existing
    ? await supabase.from("shopping_item").update(patch).eq("id", existing.id)
    : await supabase
        .from("shopping_item")
        .insert({ ...patch, event_id: eventId, ingredient_id: ingredientId, label: label.slice(0, 200) });
  if (error) return { error: error.code === "42501" ? "Only cooks and admins can change the list." : error.message };
  refresh();
  return {};
}

/** Tick or untick a line. Works for viewers too. */
export async function tickItem(
  eventId: string,
  item: { ingredientId: string | null; savedId: string | null; label: string },
  ticked: boolean,
): Promise<Result> {
  const supabase = await createClient();
  const { error } = item.ingredientId
    ? await supabase.rpc("tick_shopping_item", {
        p_event: eventId,
        p_ingredient: item.ingredientId,
        p_label: item.label,
        p_ticked: ticked,
      })
    : await supabase.from("shopping_item").update({ is_ticked: ticked }).eq("id", item.savedId!);
  if (error) return { error: error.message };
  refresh();
  return {};
}

/** Which shop most things come from for this event. */
export async function setDefaultShop(eventId: string, supplierId: string): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event")
    .update({ default_supplier_id: supplierId })
    .eq("id", eventId)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Only cooks and admins can change the list." };
  refresh();
  return {};
}

/** Move every item in one shop to another (e.g. "Tesco was shut, use Asda"). */
export async function moveShop(
  eventId: string,
  items: { ingredientId: string | null; savedId: string | null; label: string }[],
  supplierId: string,
): Promise<Result> {
  for (const it of items) {
    const res = it.ingredientId
      ? await updateItemQuiet(eventId, it.ingredientId, it.label, { supplier_id: supplierId })
      : await updateManualQuiet(it.savedId!, { supplier_id: supplierId });
    if (res.error) return res;
  }
  refresh();
  return {};
}

async function updateItemQuiet(eventId: string, ingredientId: string, label: string, patch: ItemPatch) {
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("shopping_item")
    .select("id")
    .eq("event_id", eventId)
    .eq("ingredient_id", ingredientId)
    .maybeSingle();
  const { error } = existing
    ? await supabase.from("shopping_item").update(patch).eq("id", existing.id)
    : await supabase
        .from("shopping_item")
        .insert({ ...patch, event_id: eventId, ingredient_id: ingredientId, label: label.slice(0, 200) });
  return error ? { error: error.message } : {};
}

async function updateManualQuiet(id: string, patch: Record<string, unknown>) {
  const supabase = await createClient();
  const { error } = await supabase.from("shopping_item").update(patch).eq("id", id);
  return error ? { error: error.message } : {};
}

// ---------------------------------------------------------------------------
// Items added by hand (foil trays, a delivery fee…)
// ---------------------------------------------------------------------------

export async function addManualItem(
  eventId: string,
  input: { label: string; quantity: number | null; unit: string; priceGbp: number | null; supplierId: string | null },
): Promise<Result> {
  const label = input.label.trim();
  if (!label) return { error: "Say what the item is." };
  if (!UNITS.includes(input.unit)) return { error: "Pick a unit." };
  const supabase = await createClient();
  const { error } = await supabase.from("shopping_item").insert({
    event_id: eventId,
    label: label.slice(0, 200),
    quantity: input.quantity,
    unit: input.unit,
    price_gbp: input.priceGbp,
    supplier_id: input.supplierId,
    is_manual: true,
  });
  if (error) return { error: error.code === "42501" ? "Only cooks and admins can change the list." : error.message };
  refresh();
  return {};
}

export async function updateManualItem(id: string, patch: { in_stock?: boolean; supplier_id?: string | null }) {
  const res = await updateManualQuiet(id, patch);
  if (!res.error) refresh();
  return res;
}

export async function removeManualItem(id: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("shopping_item").delete().eq("id", id).is("ingredient_id", null);
  if (error) return { error: error.message };
  refresh();
  return {};
}

// ---------------------------------------------------------------------------
// Shops
// ---------------------------------------------------------------------------

const SHOP_TYPES = ["butcher", "bakery", "kosher_shop", "supermarket", "other"];

/** Add a local shop (butcher, bakery…) to your JSoc. Returns its id. */
export async function addShop(
  jsocId: string,
  input: { name: string; type: string },
): Promise<Result & { id?: string }> {
  const name = input.name.trim();
  if (!name) return { error: "Give the shop a name." };
  if (!SHOP_TYPES.includes(input.type)) return { error: "Pick what kind of shop it is." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("supplier")
    .insert({ jsoc_id: jsocId, name: name.slice(0, 80), type: input.type })
    .select("id")
    .single();
  if (error) return { error: error.code === "42501" ? "Only cooks and admins can add shops." : error.message };
  refresh();
  return { id: data.id };
}
