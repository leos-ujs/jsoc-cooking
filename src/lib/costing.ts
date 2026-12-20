// Cost estimates for recipes and menus, from the price book.
//
// How a line is costed: 0.12 kg potatoes a head × 120 people = 14.4 kg.
// The price book says potatoes are £1.65 for 2.5 kg, so 14.4 kg costs
// 14.4 / 2.5 × £1.65 = £9.50. We cost the exact amount used, not whole packs;
// rounding up to packs happens on the shopping list.

import type { Kashrut } from "./recipes";

// Every unit is converted to grams, millilitres or "each" first.
// Matches the unit_conversion table in the database.
const TO_BASE: Record<string, { base: "g" | "ml" | "each"; factor: number }> = {
  g: { base: "g", factor: 1 },
  kg: { base: "g", factor: 1000 },
  oz: { base: "g", factor: 28.3495 },
  lb: { base: "g", factor: 453.592 },
  ml: { base: "ml", factor: 1 },
  l: { base: "ml", factor: 1000 },
  tsp: { base: "ml", factor: 5 },
  tbsp: { base: "ml", factor: 15 },
  cup: { base: "ml", factor: 240 },
  each: { base: "each", factor: 1 },
};

export type Price = {
  ingredientId: string;
  jsocId: string | null; // null = UJS-wide estimate
  priceGbp: number;
  packSize: number;
  packUnit: string;
  source: "manual" | "estimate" | "partner_feed";
  updatedAt: string;
};

export type CostLine = {
  ingredientId: string;
  quantity: number | null; // for the recipe's own servings
  unit: string;
  toTaste: boolean;
};

export type CostRecipe = {
  id: string;
  servings: number;
  lines: CostLine[];
};

/**
 * Convert an amount from one unit to another. Weight and volume are treated as
 * the same (1 ml ≈ 1 g); "each" needs the item's weight (`gramsEach`).
 * Returns null when there's no sensible conversion.
 */
export function convert(
  amount: number,
  from: string,
  to: string,
  gramsEach: number | null,
): number | null {
  const a = TO_BASE[from.toLowerCase()];
  const b = TO_BASE[to.toLowerCase()];
  if (!a || !b) return null;
  let base = amount * a.factor; // now in a.base
  if (a.base !== b.base) {
    const aWeight = a.base !== "each";
    const bWeight = b.base !== "each";
    if (aWeight && bWeight) {
      // g <-> ml: treat as equal
    } else if (!gramsEach) {
      return null;
    } else if (a.base === "each") {
      base = base * gramsEach; // items -> grams
    } else {
      base = base / gramsEach; // grams -> items
    }
  }
  return base / b.factor;
}

/** Pick the price to use: this JSoc's own first, then the UJS-wide estimate. */
export function makePriceLookup(prices: Price[], jsocId: string | null) {
  const own = new Map<string, Price>();
  const ujs = new Map<string, Price>();
  for (const p of prices) {
    if (p.jsocId && p.jsocId === jsocId) own.set(p.ingredientId, p);
    else if (!p.jsocId) ujs.set(p.ingredientId, p);
  }
  return (ingredientId: string) => own.get(ingredientId) ?? ujs.get(ingredientId) ?? null;
}

export type LineCost = { cost: number | null; reason?: "no price" | "units" };

/** Cost of one recipe line once scaled by `factor`. "To taste" lines cost nothing. */
export function costLine(
  line: CostLine,
  factor: number,
  priceFor: (id: string) => Price | null,
  gramsEach: Map<string, number | null>,
): LineCost {
  if (line.toTaste || line.quantity == null) return { cost: 0 };
  const p = priceFor(line.ingredientId);
  if (!p) return { cost: null, reason: "no price" };
  const inPackUnits = convert(
    line.quantity * factor,
    line.unit,
    p.packUnit,
    gramsEach.get(line.ingredientId) ?? null,
  );
  if (inPackUnits == null) return { cost: null, reason: "units" };
  return { cost: (inPackUnits / p.packSize) * p.priceGbp };
}

/**
 * Cost of a whole recipe for `people`. `missing` counts lines we couldn't price,
 * so the page can say the total is a bit low.
 */
export function costRecipe(
  recipe: CostRecipe,
  people: number,
  priceFor: (id: string) => Price | null,
  gramsEach: Map<string, number | null>,
) {
  const factor = people / recipe.servings;
  let total = 0;
  let missing = 0;
  for (const l of recipe.lines) {
    const c = costLine(l, factor, priceFor, gramsEach);
    if (c.cost == null) missing++;
    else total += c.cost;
  }
  return { total, missing };
}

export function formatGbp(n: number, opts: { pence?: boolean } = {}) {
  const digits = opts.pence === false ? 0 : 2;
  return n.toLocaleString("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** "£1.65 for 2.5 kg", "£3.25 for 12" */
export function formatPack(p: Pick<Price, "priceGbp" | "packSize" | "packUnit">) {
  const size = Number(p.packSize).toLocaleString("en-GB", { maximumFractionDigits: 3 });
  const unit = p.packUnit === "each" ? "" : ` ${p.packUnit}`;
  return `${formatGbp(p.priceGbp)} for ${size}${unit}`;
}

// ---------------------------------------------------------------------------
// Kashrut checks for a menu
// ---------------------------------------------------------------------------

/** Why a dish doesn't fit the meal, or null if it's fine. */
export function kashrutClash(meal: Kashrut, dish: Kashrut): string | null {
  if (dish === "parev" || dish === meal) return null;
  if (meal === "parev") return `${dish === "meat" ? "Meat" : "Milk"} dish at a parev meal`;
  return `${dish === "meat" ? "Meat" : "Milk"} dish at a ${meal} meal`;
}

/** What the menu actually is: meat if any dish is meat, milk if any is milk, else parev. */
export function menuKashrut(dishes: Kashrut[]): { status: Kashrut | "mixed"; } {
  const hasMeat = dishes.includes("meat");
  const hasMilk = dishes.includes("milk");
  if (hasMeat && hasMilk) return { status: "mixed" };
  if (hasMeat) return { status: "meat" };
  if (hasMilk) return { status: "milk" };
  return { status: "parev" };
}
