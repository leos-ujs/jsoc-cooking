"use server";

// Save or remove a JSoc's own price for an ingredient. Security rules only let
// cooks and admins of that JSoc write its prices; UJS-wide estimates are
// read-only here.
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { UNITS } from "@/lib/recipes";

export async function saveJsocPrice(input: {
  jsocId: string;
  ingredientId: string;
  priceGbp: number;
  packSize: number;
  packUnit: string;
}) {
  if (!(input.priceGbp >= 0) || input.priceGbp > 10000) return { error: "Enter a price in pounds." };
  if (!(input.packSize > 0)) return { error: "Enter how much is in the pack." };
  if (!UNITS.includes(input.packUnit)) return { error: "Pick a unit." };

  const supabase = await createClient();
  const fields = {
    price_gbp: Math.round(input.priceGbp * 100) / 100,
    pack_size: input.packSize,
    pack_unit: input.packUnit,
    source: "manual" as const,
    updated_at: new Date().toISOString(),
  };

  const { data: existing } = await supabase
    .from("price")
    .select("id")
    .eq("ingredient_id", input.ingredientId)
    .eq("jsoc_id", input.jsocId)
    .is("supplier_id", null)
    .maybeSingle();

  const { error } = existing
    ? await supabase.from("price").update(fields).eq("id", existing.id)
    : await supabase
        .from("price")
        .insert({ ...fields, ingredient_id: input.ingredientId, jsoc_id: input.jsocId });
  if (error) {
    if (error.code === "42501") return { error: "Only cooks and admins can change prices." };
    return { error: error.message };
  }
  refresh();
  return {};
}

// Go back to the UJS-wide estimate.
export async function removeJsocPrice(jsocId: string, ingredientId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("price")
    .delete()
    .eq("ingredient_id", ingredientId)
    .eq("jsoc_id", jsocId)
    .is("supplier_id", null);
  if (error) return { error: error.message };
  refresh();
  return {};
}
