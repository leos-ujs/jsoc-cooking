// The shopping list, worked out from the menu and extras each time it's opened.
//
// 1. Every dish is scaled to the people it serves, and extras to the headcount.
// 2. The same ingredient from different dishes is added together, in the unit
//    its price is in (so 3 kg onions in the soup + 20 onions in the chicken
//    becomes one line of 6 kg).
// 3. That amount is rounded up to whole packs and priced.
// 4. The cook's own changes (shop, "already have it", ticks, pack count) are
//    stored in shopping_item and laid on top.
import { convert, type Price } from "./costing";
import type { PlannerIngredient } from "./events";

export type Supplier = { id: string; name: string; type: string; jsocId: string | null };

export type SavedItem = {
  id: string;
  ingredient_id: string | null;
  label: string;
  quantity: number | null;
  unit: string | null;
  supplier_id: string | null;
  price_gbp: number | null;
  is_ticked: boolean;
  in_stock: boolean;
  kashrut_checked: boolean;
  packs_override: number | null;
};

export type Need = {
  ingredientId: string;
  quantity: number | null; // already scaled; null = to taste
  unit: string;
  usedIn: string; // dish or "Extras"
};

export type ListItem = {
  key: string; // ingredient id, or saved row id for hand-added items
  ingredientId: string | null;
  savedId: string | null;
  name: string;
  kind: string;
  aisle: string | null;
  needsHechsher: boolean;
  quantity: number | null; // total needed, in `unit`
  unit: string;
  unconverted: string[]; // amounts we couldn't add in, e.g. "3 each"
  toTaste: boolean;
  usedIn: string[];
  price: Price | null;
  packs: number | null; // whole packs to buy
  packsOverridden: boolean;
  cost: number | null; // 0 when in stock
  supplierId: string | null;
  ticked: boolean;
  inStock: boolean;
  isManual: boolean;
};

/** The main shop when the cook hasn't picked one: Tesco, or the first supermarket. */
export function fallbackShop(suppliers: Supplier[]) {
  return (
    suppliers.find((s) => s.type === "supermarket" && s.name === "Tesco")?.id ??
    suppliers.find((s) => s.type === "supermarket")?.id ??
    null
  );
}

/** Which shop an item goes to unless the cook picks another. */
export function defaultShop(
  ing: Pick<PlannerIngredient, "aisle" | "kashrut">,
  suppliers: Supplier[],
  jsocId: string,
  eventDefault: string | null,
) {
  const own = (type: string) => suppliers.find((s) => s.jsocId === jsocId && s.type === type)?.id;
  if (ing.aisle === "meat" || ing.kashrut === "meat") {
    const butcher = own("butcher") ?? own("kosher_shop");
    if (butcher) return butcher;
  }
  if (ing.aisle === "bakery") {
    const bakery = own("bakery") ?? own("kosher_shop");
    if (bakery) return bakery;
  }
  if (eventDefault && suppliers.some((s) => s.id === eventDefault)) return eventDefault;
  return fallbackShop(suppliers);
}

export function buildShoppingList({
  needs,
  ingredients,
  priceFor,
  saved,
  suppliers,
  jsocId,
  defaultSupplierId,
}: {
  needs: Need[];
  ingredients: Map<string, PlannerIngredient>;
  priceFor: (id: string) => Price | null;
  saved: SavedItem[];
  suppliers: Supplier[];
  jsocId: string;
  defaultSupplierId: string | null;
}): ListItem[] {
  const byIngredient = new Map<string, ListItem>();

  for (const n of needs) {
    const ing = ingredients.get(n.ingredientId);
    if (!ing) continue;
    let item = byIngredient.get(n.ingredientId);
    if (!item) {
      const price = priceFor(n.ingredientId);
      item = {
        key: n.ingredientId,
        ingredientId: n.ingredientId,
        savedId: null,
        name: ing.name,
        kind: ing.kind,
        aisle: ing.aisle,
        needsHechsher: ing.needsHechsher,
        quantity: null,
        unit: price?.packUnit ?? ing.defaultUnit,
        unconverted: [],
        toTaste: false,
        usedIn: [],
        price,
        packs: null,
        packsOverridden: false,
        cost: null,
        supplierId: null,
        ticked: false,
        inStock: false,
        isManual: false,
      };
      byIngredient.set(n.ingredientId, item);
    }
    if (!item.usedIn.includes(n.usedIn)) item.usedIn.push(n.usedIn);
    if (n.quantity == null) {
      item.toTaste = true;
      continue;
    }
    const q = convert(n.quantity, n.unit, item.unit, ing.gramsEach);
    if (q == null) item.unconverted.push(`${round(n.quantity)} ${n.unit === "each" ? "" : n.unit}`.trim());
    else item.quantity = (item.quantity ?? 0) + q;
  }

  const savedByIngredient = new Map(saved.filter((s) => s.ingredient_id).map((s) => [s.ingredient_id!, s]));

  const items = [...byIngredient.values()].map((item) => {
    const s = savedByIngredient.get(item.ingredientId!);
    const ing = ingredients.get(item.ingredientId!)!;
    item.savedId = s?.id ?? null;
    item.ticked = s?.is_ticked ?? false;
    item.inStock = s?.in_stock ?? false;
    item.supplierId = s?.supplier_id ?? defaultShop(ing, suppliers, jsocId, defaultSupplierId);
    const p = item.price;
    // To-taste-only items (salt, pepper) still need one pack if you have none.
    const needed = item.quantity ?? (item.toTaste ? 0 : null);
    const autoPacks = p && needed != null ? Math.max(Math.ceil(needed / p.packSize - 1e-9), item.toTaste && !needed ? 1 : 0) : null;
    if (s?.packs_override != null) {
      item.packs = Number(s.packs_override);
      item.packsOverridden = true;
    } else item.packs = autoPacks;
    item.cost = item.inStock ? 0 : p && item.packs != null ? item.packs * p.priceGbp : null;
    return item;
  });

  // Items the cook typed in by hand.
  for (const s of saved.filter((x) => !x.ingredient_id)) {
    items.push({
      key: s.id,
      ingredientId: null,
      savedId: s.id,
      name: s.label,
      kind: "other",
      aisle: null,
      needsHechsher: false,
      quantity: s.quantity == null ? null : Number(s.quantity),
      unit: s.unit ?? "each",
      unconverted: [],
      toTaste: false,
      usedIn: ["Added by hand"],
      price: null,
      packs: null,
      packsOverridden: false,
      cost: s.in_stock ? 0 : s.price_gbp == null ? null : Number(s.price_gbp),
      supplierId: s.supplier_id ?? defaultSupplierId ?? fallbackShop(suppliers),
      ticked: s.is_ticked,
      inStock: s.in_stock,
      isManual: true,
    });
  }

  return items;
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}

// Order items inside a shop roughly the way you walk round it.
const AISLE_ORDER = ["produce", "meat", "chilled", "bakery", "dry goods", "drinks", "disposables"];
export function aisleRank(aisle: string | null, kind: string) {
  const a = aisle ?? (kind === "disposables" ? "disposables" : kind === "drinks" ? "drinks" : null);
  const i = a ? AISLE_ORDER.indexOf(a) : -1;
  return i === -1 ? AISLE_ORDER.length : i;
}
