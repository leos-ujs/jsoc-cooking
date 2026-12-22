"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { Icon } from "@/components/Icons";
import { formatGbp, makePriceLookup, type Price } from "@/lib/costing";
import { dietTracks, servingsFor, type DietCounts } from "@/lib/diets";
import type { PlannerIngredient, PlannerRecipe } from "@/lib/events";
import { KOSHER_CHECK_URL, UNITS, formatQuantity } from "@/lib/recipes";
import {
  aisleRank,
  buildShoppingList,
  fallbackShop,
  type ListItem,
  type Need,
  type SavedItem,
  type Supplier,
} from "@/lib/shopping";
import {
  addManualItem,
  addShop,
  moveShop,
  removeManualItem,
  setDefaultShop,
  tickItem,
  updateItem,
  updateManualItem,
} from "./actions";

type EventInfo = {
  id: string;
  jsocId: string;
  title: string;
  date: string;
  attendance: number;
  budget: number | null;
  defaultSupplierId: string | null;
  dietCounts: DietCounts;
};

const SHOP_TYPE_LABEL: Record<string, string> = {
  butcher: "Butcher",
  bakery: "Bakery",
  kosher_shop: "Kosher shop",
  supermarket: "Supermarket",
  other: "Other",
};

const NO_SHOP = "none";

export function ShoppingList({
  event,
  menu,
  extras,
  recipes,
  prices,
  ingredients,
  suppliers,
  saved,
  editable,
}: {
  event: EventInfo;
  menu: { recipeId: string; course: string | null; servingsOverride: number | null; dietTrack: string }[];
  extras: { ingredientId: string; perPerson: number; unit: string }[];
  recipes: PlannerRecipe[];
  prices: Price[];
  ingredients: PlannerIngredient[];
  suppliers: Supplier[];
  saved: SavedItem[];
  editable: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [hideTicked, setHideTicked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [optimisticTicks, setOptimisticTick] = useOptimistic(
    new Map<string, boolean>(),
    (m, [key, v]: [string, boolean]) => new Map(m).set(key, v),
  );

  const run = (fn: () => Promise<{ error?: string }>) => {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (res?.error) setError(res.error);
    });
  };

  // 1. What each dish and extra needs, scaled to the people it serves.
  const items = useMemo(() => {
    const recipeById = new Map(recipes.map((r) => [r.id, r]));
    const tracks = dietTracks(event.dietCounts);
    const planned = menu
      .map((m) => ({ m, r: recipeById.get(m.recipeId) }))
      .filter((d): d is { m: (typeof menu)[number]; r: PlannerRecipe } => !!d.r);
    const people = servingsFor(
      planned.map(({ m, r }) => ({
        course: m.course ?? r.course,
        track: m.dietTrack,
        dish: r,
        override: m.servingsOverride,
      })),
      event.attendance,
      tracks,
    );
    const needs: Need[] = [];
    planned.forEach(({ r }, i) => {
      const factor = people[i] / r.servings;
      for (const l of r.lines)
        needs.push({
          ingredientId: l.ingredientId,
          quantity: l.toTaste || l.quantity == null ? null : l.quantity * factor,
          unit: l.unit,
          usedIn: r.title,
        });
    });
    for (const x of extras)
      needs.push({
        ingredientId: x.ingredientId,
        quantity: x.perPerson * event.attendance,
        unit: x.unit,
        usedIn: "Extras",
      });

    // 2-4. Merge, round to packs, price, and apply the cook's changes.
    return buildShoppingList({
      needs,
      ingredients: new Map(ingredients.map((i) => [i.id, i])),
      priceFor: makePriceLookup(prices, event.jsocId),
      saved,
      suppliers,
      jsocId: event.jsocId,
      defaultSupplierId: event.defaultSupplierId,
    }).map((it) => (optimisticTicks.has(it.key) ? { ...it, ticked: optimisticTicks.get(it.key)! } : it));
  }, [recipes, menu, extras, ingredients, prices, saved, suppliers, event, optimisticTicks]);

  const total = items.reduce((s, i) => s + (i.cost ?? 0), 0);
  const unpriced = items.filter((i) => i.cost == null && !i.inStock).length;
  const tickedCount = items.filter((i) => i.ticked || i.inStock).length;
  const over = event.budget != null && total > event.budget;
  const supplierName = (id: string | null) => suppliers.find((s) => s.id === id)?.name ?? "No shop chosen";

  // Group by shop: the event's main shop first, then the rest A to Z.
  const groups = useMemo(() => {
    const m = new Map<string, ListItem[]>();
    for (const it of items) {
      const k = it.supplierId ?? NO_SHOP;
      m.set(k, [...(m.get(k) ?? []), it]);
    }
    for (const list of m.values())
      list.sort((a, b) => aisleRank(a.aisle, a.kind) - aisleRank(b.aisle, b.kind) || a.name.localeCompare(b.name));
    const order = (k: string) => suppliers.findIndex((s) => s.id === k);
    return [...m.entries()].sort((a, b) => {
      if (a[0] === NO_SHOP) return 1;
      if (b[0] === NO_SHOP) return -1;
      return order(a[0]) - order(b[0]);
    });
  }, [items, suppliers]);

  const mainShop = event.defaultSupplierId ?? fallbackShop(suppliers) ?? "";

  const tick = (it: ListItem, v: boolean) =>
    startTransition(async () => {
      setOptimisticTick([it.key, v]);
      const res = await tickItem(event.id, { ingredientId: it.ingredientId, savedId: it.savedId, label: it.name }, v);
      if (res.error) setError(res.error);
    });

  const asText = () => {
    const lines = [`Shopping: ${event.title}, ${event.date} (${event.attendance} people)`];
    for (const [shop, list] of groups) {
      const toBuy = list.filter((i) => !i.inStock);
      if (!toBuy.length) continue;
      lines.push("", `*${shop === NO_SHOP ? "No shop chosen" : supplierName(shop)}*`);
      for (const i of toBuy) lines.push(`- ${i.name}: ${buyText(i)}`);
    }
    lines.push("", `Estimated total ${formatGbp(total)}`);
    return lines.join("\n");
  };

  if (items.length === 0)
    return (
      <div className="mt-6 rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-600">
        The list fills in from the menu and extras. Add some dishes first.
      </div>
    );

  return (
    <div className="mt-5 space-y-5">
      {/* Totals and tools */}
      <section className="card p-5 print:border-0 print:p-0">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <div className="text-sm text-gray-600">Estimated spend, in whole packs</div>
            <div className={`text-3xl font-semibold tabular-nums ${over ? "text-red-700" : ""}`}>
              {formatGbp(total)}
            </div>
            <div className="mt-0.5 text-sm text-gray-600">
              {formatGbp(total / event.attendance)} a head
              {event.budget != null &&
                (over
                  ? `, ${formatGbp(total - event.budget)} over the ${formatGbp(event.budget, { pence: false })} budget`
                  : `, ${formatGbp(event.budget - total)} under the ${formatGbp(event.budget, { pence: false })} budget`)}
            </div>
            {unpriced > 0 && (
              <p className="mt-1 text-sm text-amber-800">
                {unpriced} {unpriced === 1 ? "item has" : "items have"} no price, so the total is a little low.
              </p>
            )}
          </div>
          <div className="flex gap-2 print:hidden">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(asText());
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="btn btn-primary"
            >
              <Icon name={copied ? "check" : "copy"} className="h-4 w-4" />
              {copied ? "Copied" : "Copy for WhatsApp"}
            </button>
            <button type="button" onClick={() => window.print()} className="btn btn-secondary">
              <Icon name="print" className="h-4 w-4" />
              Print
            </button>
          </div>
        </div>

        <div className="mt-5 print:hidden">
          <div className="h-2 overflow-hidden rounded-full bg-gray-100" aria-hidden>
            <div className="h-full rounded-full bg-gold" style={{ width: `${(tickedCount / items.length) * 100}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-sm text-gray-600">
            <span>
              {tickedCount} of {items.length} in the bag or at home
            </span>
            <label className="flex min-h-9 items-center gap-2">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={hideTicked}
                onChange={(e) => setHideTicked(e.target.checked)}
              />
              Hide what&apos;s done
            </label>
          </div>
        </div>
      </section>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800 print:hidden">{error}</p>}
      {editable && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm print:hidden">
          <p className="max-w-prose text-gray-600">
            Meat goes to your butcher and challah to your bakery, once you&apos;ve added them as shops below.
          </p>
          <label className="flex items-center gap-2">
            Everything else from
            <select
              value={mainShop}
              disabled={pending}
              onChange={(e) => run(() => setDefaultShop(event.id, e.target.value))}
              className="field field-sm"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {groups.map(([shop, list]) => {
        const shown = hideTicked ? list.filter((i) => !i.ticked && !i.inStock) : list;
        const subtotal = list.reduce((s, i) => s + (i.cost ?? 0), 0);
        const s = suppliers.find((x) => x.id === shop);
        return (
          <section key={shop} className="card overflow-hidden print:break-inside-avoid print:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 sm:px-5">
              <div>
                <h2 className="text-lg font-semibold">{shop === NO_SHOP ? "No shop chosen" : supplierName(shop)}</h2>
                <p className="text-xs text-gray-500">
                  {s ? `${SHOP_TYPE_LABEL[s.type] ?? s.type}, ` : ""}
                  {list.length} {list.length === 1 ? "item" : "items"}, {formatGbp(subtotal)}
                </p>
              </div>
              {editable && (
                <select
                  value=""
                  disabled={pending}
                  onChange={(e) =>
                    e.target.value &&
                    run(() =>
                      moveShop(
                        event.id,
                        list.map((i) => ({ ingredientId: i.ingredientId, savedId: i.savedId, label: i.name })),
                        e.target.value,
                      ),
                    )
                  }
                  className="field field-sm text-gray-700 print:hidden"
                  aria-label="Move everything here to another shop"
                >
                  <option value="">Move all to…</option>
                  {suppliers
                    .filter((x) => x.id !== shop)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              )}
            </div>
            {shown.length === 0 ? (
              <p className="px-5 py-3 text-sm text-gray-500">All ticked off.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {shown.map((it) => (
                  <Row
                    key={it.key}
                    item={it}
                    suppliers={suppliers}
                    editable={editable}
                    pending={pending}
                    onTick={(v) => tick(it, v)}
                    onShop={(id) =>
                      run(() =>
                        it.isManual
                          ? updateManualItem(it.savedId!, { supplier_id: id })
                          : updateItem(event.id, it.ingredientId!, it.name, { supplier_id: id }),
                      )
                    }
                    onStock={(v) =>
                      run(() =>
                        it.isManual
                          ? updateManualItem(it.savedId!, { in_stock: v })
                          : updateItem(event.id, it.ingredientId!, it.name, { in_stock: v }),
                      )
                    }
                    onPacks={(n) => run(() => updateItem(event.id, it.ingredientId!, it.name, { packs_override: n }))}
                    onRemove={() => run(() => removeManualItem(it.savedId!))}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {editable && (
        <div className="grid gap-4 sm:grid-cols-2 print:hidden">
          <AddItem
            suppliers={suppliers}
            mainShop={mainShop}
            pending={pending}
            onAdd={(x) => run(() => addManualItem(event.id, x))}
          />
          <AddShop pending={pending} onAdd={(x) => run(() => addShop(event.jsocId, x))} />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function amountText(q: number | null, unit: string) {
  if (q == null) return "";
  const f = formatQuantity(q, unit, 1);
  return f ? `${f.amount}${f.unit ? ` ${f.unit}` : ""}` : "";
}

function packText(p: Price) {
  const size = Number(p.packSize).toLocaleString("en-GB", { maximumFractionDigits: 3 });
  return p.packUnit === "each" ? (p.packSize === 1 ? "" : `pack of ${size}`) : `${size} ${p.packUnit}`;
}

/** "6 × 2.5 kg" or "15" or "3 kg" */
function buyText(i: ListItem) {
  if (i.isManual) return amountText(i.quantity, i.unit) || "1";
  if (i.price && i.packs != null) {
    const pt = packText(i.price);
    return pt ? `${i.packs} × ${pt}` : String(i.packs);
  }
  return amountText(i.quantity, i.unit) || "to taste";
}

function Row({
  item,
  suppliers,
  editable,
  pending,
  onTick,
  onShop,
  onStock,
  onPacks,
  onRemove,
}: {
  item: ListItem;
  suppliers: Supplier[];
  editable: boolean;
  pending: boolean;
  onTick: (v: boolean) => void;
  onShop: (id: string) => void;
  onStock: (v: boolean) => void;
  onPacks: (n: number | null) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [packsText, setPacksText] = useState(String(item.packs ?? ""));
  // Follow the list when the number of packs changes elsewhere (a reset, or the menu).
  const [lastPacks, setLastPacks] = useState(item.packs);
  if (item.packs !== lastPacks) {
    setLastPacks(item.packs);
    setPacksText(String(item.packs ?? ""));
  }
  const done = item.ticked || item.inStock;
  const need =
    item.quantity != null
      ? amountText(item.quantity, item.unit) + (item.toTaste ? " + to taste" : "")
      : item.toTaste
        ? "to taste"
        : "";

  const savePacks = () => {
    const n = Number(packsText);
    if (packsText.trim() === "" || !(n >= 0) || n === item.packs) return;
    onPacks(n);
  };

  return (
    <li className={`px-4 text-sm sm:px-5 ${done ? "bg-gray-50" : ""}`}>
      <div className="flex items-center gap-2">
        {/* The whole name area ticks the item off, so it's easy to hit in a busy shop. */}
        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 py-3">
          <input
            type="checkbox"
            checked={item.ticked}
            onChange={(e) => onTick(e.target.checked)}
            aria-label={`Got ${item.name}`}
            className="mt-0.5 h-6 w-6 shrink-0"
          />
          <span className="min-w-0">
            <span
              className={`block text-base font-medium first-letter:uppercase ${done ? "text-gray-500 line-through" : ""}`}
            >
              {item.name}
            </span>
            <span className="block text-xs text-gray-500">
              {item.quantity != null ? `Need ${need} for ` : item.toTaste && "To taste in "}
              {item.usedIn.join(", ")}
              {item.unconverted.length > 0 && `, plus ${item.unconverted.join(", ")}`}
            </span>
          </span>
        </label>
        <div className="shrink-0 text-right">
          <div className="font-semibold tabular-nums">{item.inStock ? "Have it" : buyText(item)}</div>
          <div className="text-xs tabular-nums text-gray-600">
            {item.inStock ? null : item.cost != null ? (
              formatGbp(item.cost)
            ) : (
              <span className="text-amber-700">no price</span>
            )}
          </div>
        </div>
        {(editable || item.needsHechsher) && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={`Options for ${item.name}`}
            className="-mr-2 flex h-11 w-9 shrink-0 items-center justify-center text-gray-400 hover:text-gray-900 print:hidden"
          >
            <Icon name="down" className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>

      {open && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pb-4 pl-9 print:hidden">
          {editable && (
            <>
              {item.price && !item.isManual && (
                <span className="flex items-center gap-2">
                  <label className="flex items-center gap-2">
                    Packs
                    <input
                      inputMode="decimal"
                      value={packsText}
                      onChange={(e) => setPacksText(e.target.value.replace(/[^\d.]/g, ""))}
                      onBlur={savePacks}
                      onKeyDown={(e) => e.key === "Enter" && savePacks()}
                      className="field field-sm w-16 text-right"
                    />
                  </label>
                  {item.packsOverridden && (
                    <button type="button" onClick={() => onPacks(null)} className="link">
                      Reset
                    </button>
                  )}
                </span>
              )}
              <label className="flex items-center gap-2">
                From
                <select
                  value={item.supplierId ?? ""}
                  disabled={pending}
                  onChange={(e) => onShop(e.target.value)}
                  className="field field-sm max-w-44"
                >
                  {!item.supplierId && <option value="">Choose a shop</option>}
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-9 items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={item.inStock}
                  disabled={pending}
                  onChange={(e) => onStock(e.target.checked)}
                />
                We already have it
              </label>
            </>
          )}
          {item.needsHechsher && (
            <a href={KOSHER_CHECK_URL} target="_blank" rel="noopener noreferrer" className="link">
              Check hechsher
            </a>
          )}
          {editable && item.isManual && (
            <button
              type="button"
              disabled={pending}
              onClick={onRemove}
              className="font-medium text-red-700 hover:underline"
            >
              Remove
            </button>
          )}
        </div>
      )}
    </li>
  );
}

const field = "field field-sm";

function AddItem({
  suppliers,
  mainShop,
  pending,
  onAdd,
}: {
  suppliers: Supplier[];
  mainShop: string;
  pending: boolean;
  onAdd: (x: {
    label: string;
    quantity: number | null;
    unit: string;
    priceGbp: number | null;
    supplierId: string | null;
  }) => void;
}) {
  const [label, setLabel] = useState("");
  const [qty, setQty] = useState("1");
  const [unit, setUnit] = useState("each");
  const [price, setPrice] = useState("");
  const [shop, setShop] = useState("");
  return (
    <section className="card p-5">
      <h3 className="font-semibold">Add an item</h3>
      <p className="text-xs text-gray-500">Anything not on the menu: foil trays, a delivery fee, flowers…</p>
      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!label.trim()) return;
          onAdd({
            label,
            quantity: qty ? Number(qty) : null,
            unit,
            priceGbp: price ? Number(price) : null,
            supplierId: shop || mainShop || null,
          });
          setLabel("");
          setPrice("");
        }}
      >
        <input
          className={`${field} min-w-0 flex-1`}
          placeholder="e.g. foil trays"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={80}
        />
        <input
          className={`${field} w-16 text-right`}
          inputMode="decimal"
          aria-label="Quantity"
          value={qty}
          onChange={(e) => setQty(e.target.value.replace(/[^\d.]/g, ""))}
        />
        <select className={field} value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Unit">
          {UNITS.map((u) => (
            <option key={u} value={u}>
              {u === "each" ? "items" : u}
            </option>
          ))}
        </select>
        <span className="text-sm text-gray-600">£</span>
        <input
          className={`${field} w-20 text-right`}
          inputMode="decimal"
          placeholder="total"
          aria-label="Total price"
          value={price}
          onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))}
        />
        <select className={field} value={shop} onChange={(e) => setShop(e.target.value)} aria-label="Shop">
          <option value="">Main shop</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button disabled={pending || !label.trim()} className="btn btn-primary btn-sm">
          Add
        </button>
      </form>
    </section>
  );
}

function AddShop({ pending, onAdd }: { pending: boolean; onAdd: (x: { name: string; type: string }) => void }) {
  const [name, setName] = useState("");
  const [type, setType] = useState("butcher");
  return (
    <section className="card p-5">
      <h3 className="font-semibold">Add a local shop</h3>
      <p className="text-xs text-gray-500">
        Your butcher, bakery or kosher shop. Saved for all your JSoc&apos;s events.
      </p>
      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onAdd({ name, type });
          setName("");
        }}
      >
        <input
          className={`${field} min-w-0 flex-1`}
          placeholder="e.g. Gourmet"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
        />
        <select className={field} value={type} onChange={(e) => setType(e.target.value)} aria-label="Kind of shop">
          {Object.entries(SHOP_TYPE_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <button disabled={pending || !name.trim()} className="btn btn-primary btn-sm">
          Add shop
        </button>
      </form>
    </section>
  );
}
