"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { DietTags, KashrutTag } from "@/components/Tags";
import {
  costLine,
  costRecipe,
  formatGbp,
  formatPack,
  kashrutClash,
  makePriceLookup,
  menuKashrut,
  type Price,
} from "@/lib/costing";
import type { PlannerIngredient, PlannerRecipe } from "@/lib/events";
import { COURSES, KASHRUT_LABEL, KOSHER_CHECK_URL, formatQuantity, type Course, type Kashrut } from "@/lib/recipes";
import { coverage, dietTracks, servingsFor, suits, trackLabel, type DietCounts, type Track } from "@/lib/diets";
import {
  addExtra,
  addExtras,
  addMenuItem,
  removeExtra,
  removeMenuItem,
  setExtraPerPerson,
  setMenuServings,
} from "../actions";

export type MenuItem = {
  id: string;
  recipeId: string;
  course: Course | null;
  servingsOverride: number | null;
  dietTrack: string; // "all", "vegetarian", "allergen:tree_nuts"…
};

export type Extra = { id: string; ingredientId: string; perPerson: number; unit: string };

type EventInfo = {
  id: string;
  jsocId: string;
  attendance: number;
  budget: number | null;
  kashrut: Kashrut;
  dietCounts: DietCounts;
};

// The menu planner. Everything is worked out here in the browser from the
// recipes and price book the server sent, so totals update instantly; adding,
// removing or resizing a dish saves through a server action.
export function MenuPlanner({
  event,
  menu,
  extras,
  recipes,
  prices,
  ingredients,
  editable,
}: {
  event: EventInfo;
  menu: MenuItem[];
  extras: Extra[];
  recipes: PlannerRecipe[];
  prices: Price[];
  ingredients: PlannerIngredient[];
  editable: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState<Course | null>(null);

  const recipeById = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const ingredientById = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);
  const gramsEach = useMemo(() => new Map(ingredients.map((i) => [i.id, i.gramsEach])), [ingredients]);
  const priceFor = useMemo(() => makePriceLookup(prices, event.jsocId), [prices, event.jsocId]);

  const tracks = useMemo(() => dietTracks(event.dietCounts), [event.dietCounts]);

  // Who each dish is for and how many it serves (alternatives for dietary
  // groups come out of the main dish's numbers), then what it costs.
  const planned = menu
    .map((m) => ({ item: m, recipe: recipeById.get(m.recipeId) }))
    .filter((d): d is { item: MenuItem; recipe: PlannerRecipe } => !!d.recipe); // hidden recipes drop out
  const people = servingsFor(
    planned.map((d) => ({
      course: d.item.course ?? d.recipe.course,
      track: d.item.dietTrack,
      dish: d.recipe,
      override: d.item.servingsOverride,
    })),
    event.attendance,
    tracks,
  );
  const dishes = planned.map((d, i) => {
    const { total, missing } = costRecipe(d.recipe, people[i], priceFor, gramsEach);
    return { ...d, people: people[i], total, missing, course: d.item.course ?? d.recipe.course };
  });

  const extraRows = extras.map((x) => {
    const c = costLine({ ingredientId: x.ingredientId, quantity: x.perPerson, unit: x.unit, toTaste: false }, event.attendance, priceFor, gramsEach);
    return { extra: x, ingredient: ingredientById.get(x.ingredientId), cost: c.cost };
  });
  const extrasTotal = extraRows.reduce((s, r) => s + (r.cost ?? 0), 0);

  const foodTotal = dishes.reduce((s, d) => s + d.total, 0);
  const total = foodTotal + extrasTotal;
  const perHead = total / event.attendance;
  const budgetPerHead = event.budget != null ? event.budget / event.attendance : null;
  const missingLines =
    dishes.reduce((s, d) => s + d.missing, 0) + extraRows.filter((r) => r.cost == null).length;
  const status = menuKashrut(dishes.map((d) => d.recipe.kashrut)).status;
  const clashes = dishes
    .map((d) => ({ title: d.recipe.title, why: kashrutClash(event.kashrut, d.recipe.kashrut) }))
    .filter((c) => c.why);
  const dietCoverage = coverage(
    dishes.map((d) => ({ course: d.course, track: d.item.dietTrack, dish: d.recipe, override: null })),
    tracks,
  );

  const run = (fn: () => Promise<{ error?: string }>) => {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (res?.error) setError(res.error);
    });
  };

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
      {/* Summary first on phones, in a sticky side column on laptops. */}
      <aside className="lg:order-2">
        <div className="space-y-4 lg:sticky lg:top-4">
          <Summary
            foodTotal={foodTotal}
            extrasTotal={extrasTotal}
            total={total}
            perHead={perHead}
            budget={event.budget}
            budgetPerHead={budgetPerHead}
            attendance={event.attendance}
            missingLines={missingLines}
            dishCount={dishes.length}
          />
          <KashrutPanel meal={event.kashrut} status={status} clashes={clashes} dishCount={dishes.length} />
          {(tracks.length > 0 || (event.dietCounts.other ?? []).length > 0) && (
            <DietPanel coverage={dietCoverage} other={event.dietCounts.other ?? []} dishCount={dishes.length} />
          )}
          {dishes.length > 0 && (
            <p className="px-1 text-xs text-gray-500">
              Costs use your JSoc&apos;s prices where set, otherwise UJS estimates.{" "}
              <Link href="/prices" className="text-blue-700 hover:underline">
                Check the price book
              </Link>
              . The shopping list rounds up to whole packs, so it comes out a little higher.
            </p>
          )}
        </div>
      </aside>

      <div className="space-y-5 lg:order-1">
        {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {COURSES.map((c) => {
          const inCourse = dishes.filter((d) => d.course === c.value);
          return (
            <section key={c.value} className="rounded-lg border border-gray-200 bg-white shadow-sm">
              <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-3">
                <h2 className="text-lg font-semibold">{c.label}</h2>
                {inCourse.length > 0 && (
                  <span className="text-sm text-gray-600">
                    {formatGbp(inCourse.reduce((s, d) => s + d.total, 0) / event.attendance)} a head
                  </span>
                )}
              </div>

              {inCourse.length === 0 && picking !== c.value && (
                <p className="px-5 py-4 text-sm text-gray-500">Nothing yet.</p>
              )}

              <ul className="divide-y divide-gray-100">
                {inCourse.map((d) => (
                  <Dish
                    key={d.item.id}
                    dish={d}
                    tracks={tracks}
                    attendance={event.attendance}
                    meal={event.kashrut}
                    editable={editable}
                    pending={pending}
                    ingredientById={ingredientById}
                    priceFor={priceFor}
                    gramsEach={gramsEach}
                    onRemove={() => run(() => removeMenuItem(d.item.id))}
                    onServings={(n) => run(() => setMenuServings(d.item.id, n))}
                  />
                ))}
              </ul>

              {editable &&
                (picking === c.value ? (
                  <Picker
                    course={c.value}
                    tracks={tracks}
                    recipes={recipes}
                    onMenu={new Set(dishes.filter((d) => d.course === c.value).map((d) => `${d.recipe.id}|${d.item.dietTrack}`))}
                    meal={event.kashrut}
                    attendance={event.attendance}
                    priceFor={priceFor}
                    gramsEach={gramsEach}
                    pending={pending}
                    onPick={(r, track) => {
                      run(() => addMenuItem(event.id, r.id, c.value, track));
                      setPicking(null);
                    }}
                    onClose={() => setPicking(null)}
                  />
                ) : (
                  <div className="border-t border-gray-100 px-5 py-3">
                    <button
                      type="button"
                      onClick={() => setPicking(c.value)}
                      className="text-sm font-medium text-blue-700 hover:underline"
                    >
                      + Add {c.value === "starter" ? "a starter or soup" : `a ${c.label.toLowerCase()}`}
                    </button>
                  </div>
                ))}
            </section>
          );
        })}
        <ExtrasSection
          rows={extraRows}
          attendance={event.attendance}
          ingredients={ingredients}
          editable={editable}
          pending={pending}
          onAddStandard={() => run(() => addExtras(event.id))}
          onAdd={(id, pp, unit) => run(() => addExtra(event.id, id, pp, unit))}
          onChange={(id, pp) => run(() => setExtraPerPerson(id, pp))}
          onRemove={(id) => run(() => removeExtra(id))}
        />
        {pending && <p className="text-sm text-gray-500">Saving…</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Summary({
  foodTotal,
  extrasTotal,
  total,
  perHead,
  budget,
  budgetPerHead,
  attendance,
  missingLines,
  dishCount,
}: {
  foodTotal: number;
  extrasTotal: number;
  total: number;
  perHead: number;
  budget: number | null;
  budgetPerHead: number | null;
  attendance: number;
  missingLines: number;
  dishCount: number;
}) {
  const share = budget ? total / budget : 0;
  const over = budget != null && total > budget;
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="text-sm text-gray-600">Estimated cost a head</div>
      <div className={`mt-0.5 text-3xl font-semibold tabular-nums ${over ? "text-red-700" : ""}`}>
        {formatGbp(perHead)}
      </div>
      <div className="mt-1 text-sm text-gray-600">
        {formatGbp(total)} total for {attendance} people
      </div>
      {extrasTotal > 0 && (
        <div className="mt-0.5 text-xs text-gray-500">
          Food {formatGbp(foodTotal)} · extras {formatGbp(extrasTotal)}
        </div>
      )}

      {budget != null ? (
        <div className="mt-4">
          <div className="h-2.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
            <div
              className={`h-full rounded-full ${over ? "bg-red-600" : share > 0.9 ? "bg-amber-500" : "bg-green-600"}`}
              style={{ width: `${Math.min(100, share * 100)}%` }}
            />
          </div>
          <p className="mt-2 text-sm">
            {over ? (
              <span className="font-medium text-red-700">
                {formatGbp(total - budget)} over the {formatGbp(budget, { pence: false })} budget
              </span>
            ) : (
              <span className="text-gray-700">
                {formatGbp(budget - total)} left of {formatGbp(budget, { pence: false })}
              </span>
            )}
            {budgetPerHead != null && (
              <span className="block text-xs text-gray-500">Budget is {formatGbp(budgetPerHead)} a head</span>
            )}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-xs text-gray-500">No budget set. Add one under Edit details.</p>
      )}

      {dishCount > 0 && missingLines > 0 && (
        <p className="mt-3 rounded-md bg-amber-50 p-2 text-xs text-amber-900">
          {missingLines} ingredient {missingLines === 1 ? "line has" : "lines have"} no price yet, so the real
          cost will be a little higher.
        </p>
      )}
      {dishCount === 0 && <p className="mt-3 text-xs text-gray-500">Add dishes to see the cost.</p>}
    </section>
  );
}

function KashrutPanel({
  meal,
  status,
  clashes,
  dishCount,
}: {
  meal: Kashrut;
  status: Kashrut | "mixed";
  clashes: { title: string; why: string | null }[];
  dishCount: number;
}) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-gray-600">Kashrut</span>
        <span className="text-sm">
          Planned as <KashrutTag kashrut={meal} />
        </span>
      </div>
      {dishCount === 0 ? null : status === "mixed" ? (
        <p className="mt-3 rounded-md bg-red-50 p-2 text-sm font-medium text-red-800">
          This menu mixes meat and milk dishes.
        </p>
      ) : clashes.length === 0 ? (
        <p className="mt-3 text-sm text-green-800">Every dish fits a {KASHRUT_LABEL[meal].toLowerCase()} meal.</p>
      ) : null}
      {clashes.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm text-red-800">
          {clashes.map((c) => (
            <li key={c.title}>
              <span className="font-medium">{c.title}</span>: {c.why?.toLowerCase()}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-gray-500">
        Based on each recipe&apos;s meat/milk/parev label. Always check hechshers on the products you buy.
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------

type DishData = {
  item: MenuItem;
  recipe: PlannerRecipe;
  people: number;
  total: number;
  missing: number;
};

function Dish({
  dish,
  tracks,
  attendance,
  meal,
  editable,
  pending,
  ingredientById,
  priceFor,
  gramsEach,
  onRemove,
  onServings,
}: {
  dish: DishData;
  tracks: Track[];
  attendance: number;
  meal: Kashrut;
  editable: boolean;
  pending: boolean;
  ingredientById: Map<string, PlannerIngredient>;
  priceFor: (id: string) => Price | null;
  gramsEach: Map<string, number | null>;
  onRemove: () => void;
  onServings: (n: number | null) => void;
}) {
  const { recipe, people, total, item } = dish;
  const [open, setOpen] = useState(false);
  const [editingServings, setEditingServings] = useState(false);
  const [servingsText, setServingsText] = useState(String(people));
  const clash = kashrutClash(meal, recipe.kashrut);
  const factor = people / recipe.servings;

  const saveServings = () => {
    const n = parseInt(servingsText, 10);
    setEditingServings(false);
    if (!(n > 0) || n === people) return;
    onServings(n);
  };

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/recipes/${recipe.id}`} className="font-semibold hover:underline">
              {recipe.title}
            </Link>
            <KashrutTag kashrut={recipe.kashrut} />
            <DietTags vegetarian={recipe.isVegetarian} vegan={recipe.isVegan} />
            {item.dietTrack !== "all" && (
              <span className="inline-flex items-center rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-800 ring-1 ring-inset ring-violet-200">
                Alternative: {trackLabel(item.dietTrack, tracks).toLowerCase()}
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-gray-600">
            {editingServings ? (
              <span className="inline-flex items-center gap-1">
                For
                <input
                  autoFocus
                  inputMode="numeric"
                  value={servingsText}
                  onChange={(e) => setServingsText(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  onBlur={saveServings}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveServings();
                    if (e.key === "Escape") setEditingServings(false);
                  }}
                  className="w-16 rounded border border-gray-300 px-1.5 py-0.5 text-right"
                />
                people
              </span>
            ) : (
              <span>
                For {people} {people === attendance ? "(everyone)" : "people"}
                {editable && (
                  <button
                    type="button"
                    onClick={() => {
                      setServingsText(String(people));
                      setEditingServings(true);
                    }}
                    className="ml-1.5 text-blue-700 hover:underline"
                  >
                    change
                  </button>
                )}
                {editable && item.servingsOverride != null && (
                  <button
                    type="button"
                    onClick={() => onServings(null)}
                    className="ml-1.5 text-blue-700 hover:underline"
                  >
                    reset
                  </button>
                )}
              </span>
            )}
            {recipe.ownerJsocName && <span className="text-gray-400">· {recipe.ownerJsocName}</span>}
          </div>
          {clash && <p className="mt-1 text-sm font-medium text-red-700">{clash}</p>}
        </div>

        <div className="text-right">
          <div className="font-semibold tabular-nums">{formatGbp(total)}</div>
          <div className="text-xs text-gray-500">{formatGbp(total / attendance)} a head</div>
        </div>
      </div>

      <div className="mt-2 flex gap-4 text-sm">
        <button type="button" onClick={() => setOpen((o) => !o)} className="text-blue-700 hover:underline">
          {open ? "Hide quantities" : `Show quantities for ${people}`}
        </button>
        {editable && (
          <button
            type="button"
            disabled={pending}
            onClick={onRemove}
            className="text-gray-500 hover:text-red-700 hover:underline"
          >
            Remove
          </button>
        )}
      </div>

      {open && (
        <table className="mt-3 w-full text-sm">
          <tbody className="divide-y divide-gray-100">
            {recipe.lines.map((l, i) => {
              const ing = ingredientById.get(l.ingredientId);
              const q = l.toTaste ? null : formatQuantity(l.quantity, l.unit, factor);
              const c = costLine(l, factor, priceFor, gramsEach);
              const p = priceFor(l.ingredientId);
              return (
                <tr key={i}>
                  <td className="w-24 py-1.5 pr-3 text-right align-top font-semibold tabular-nums">
                    {q ? (
                      <>
                        {q.amount}
                        {q.unit && <span className="ml-1 font-normal text-gray-600">{q.unit}</span>}
                      </>
                    ) : (
                      <span className="font-normal text-gray-500">to taste</span>
                    )}
                  </td>
                  <td className="py-1.5 align-top">
                    <span className="inline-block first-letter:uppercase">{ing?.name ?? "?"}</span>
                    {l.note && <span className="text-gray-500">, {l.note}</span>}
                    {ing?.needsHechsher && (
                      <a
                        href={KOSHER_CHECK_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-2 whitespace-nowrap text-xs text-blue-700 hover:underline"
                        title={`Check which brands of ${ing.name} are kosher on isitkosher.uk (KLBD)`}
                      >
                        Check hechsher ↗
                      </a>
                    )}
                  </td>
                  <td
                    className="py-1.5 pl-2 text-right align-top tabular-nums text-gray-700"
                    title={p ? `${formatPack(p)} (${p.jsocId ? "your JSoc's price" : "UJS estimate"})` : undefined}
                  >
                    {c.cost != null ? (
                      l.toTaste ? "" : formatGbp(c.cost)
                    ) : (
                      <span className="text-xs text-amber-700">
                        {c.reason === "units" ? "can't convert units" : "no price"}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------

function Picker({
  course,
  tracks,
  recipes,
  onMenu,
  meal,
  attendance,
  priceFor,
  gramsEach,
  pending,
  onPick,
  onClose,
}: {
  course: Course;
  tracks: Track[];
  recipes: PlannerRecipe[];
  onMenu: Set<string>;
  meal: Kashrut;
  attendance: number;
  priceFor: (id: string) => Price | null;
  gramsEach: Map<string, number | null>;
  pending: boolean;
  onPick: (r: PlannerRecipe, track: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [track, setTrack] = useState("all");
  const [anyCourse, setAnyCourse] = useState(false);

  const options = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return recipes
      .filter((r) => anyCourse || r.course === course)
      .filter((r) => words.every((w) => `${r.title} ${r.ownerJsocName}`.toLowerCase().includes(w)))
      .map((r) => ({
        r,
        perHead: costRecipe(r, attendance, priceFor, gramsEach).total / attendance,
        clash: kashrutClash(meal, r.kashrut),
        unsuitable: !suits(track, r),
      }))
      // Dishes that fit the meal (and the group) first, then by name.
      .sort(
        (a, b) =>
          Number(!!a.clash || a.unsuitable) - Number(!!b.clash || b.unsuitable) ||
          a.r.title.localeCompare(b.r.title),
      );
  }, [recipes, anyCourse, course, q, attendance, priceFor, gramsEach, meal, track]);

  return (
    <div className="border-t border-gray-100 bg-gray-50 px-5 py-4">
      {tracks.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-gray-600">This dish is for</span>
          {[{ key: "all", label: "Everyone", count: 0 }, ...tracks].map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={track === t.key}
              onClick={() => setTrack(t.key)}
              className={`rounded-full border px-2.5 py-0.5 text-xs ${
                track === t.key
                  ? "border-blue-700 bg-blue-700 text-white"
                  : "border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
              }`}
            >
              {t.label}
              {t.key !== "all" && ` (${t.count})`}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <input
          autoFocus
          type="search"
          placeholder="Search recipes…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onClose()}
          className="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
        />
        <label className="flex items-center gap-1.5 text-sm text-gray-700">
          <input type="checkbox" checked={anyCourse} onChange={(e) => setAnyCourse(e.target.checked)} />
          Show all courses
        </label>
        <button type="button" onClick={onClose} className="text-sm text-gray-600 hover:underline">
          Done
        </button>
      </div>

      {options.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">
          No recipes match.{" "}
          <Link href="/recipes/new" className="text-blue-700 hover:underline">
            Add a new recipe
          </Link>
        </p>
      ) : (
        <ul className="mt-3 max-h-80 divide-y divide-gray-100 overflow-y-auto rounded-md border border-gray-200 bg-white">
          {options.map(({ r, perHead, clash, unsuitable }) => {
            const already = onMenu.has(`${r.id}|${track}`);
            return (
              <li key={r.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{r.title}</span>
                    <KashrutTag kashrut={r.kashrut} />
                    <DietTags vegetarian={r.isVegetarian} vegan={r.isVegan} />
                  </div>
                  <div className="text-xs text-gray-500">
                    {r.ownerJsocName}
                    {clash && <span className="ml-2 font-medium text-red-700">{clash}</span>}
                    {unsuitable && (
                      <span className="ml-2 font-medium text-red-700">
                        Not suitable: {trackLabel(track, tracks).toLowerCase()}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right text-sm tabular-nums text-gray-700">
                  {formatGbp(perHead)}
                  <span className="block text-xs text-gray-500">a head</span>
                </div>
                <button
                  type="button"
                  disabled={pending || already}
                  onClick={() => onPick(r, track)}
                  className="rounded-md bg-blue-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-800 disabled:bg-gray-300"
                >
                  {already ? "Added" : "Add"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function DietPanel({
  coverage,
  other,
  dishCount,
}: {
  coverage: { track: Track; missing: string[] }[];
  other: { label: string; count: number }[];
  dishCount: number;
}) {
  const courseName = (c: string) => COURSES.find((x) => x.value === c)?.label.toLowerCase() ?? c;
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="text-sm text-gray-600">Dietary needs</div>
      <ul className="mt-2 space-y-2 text-sm">
        {coverage.map(({ track, missing }) => (
          <li key={track.key} className="flex items-start justify-between gap-3">
            <span>
              <span className="font-medium">{track.label}</span>{" "}
              <span className="text-gray-500">({track.count})</span>
            </span>
            {dishCount === 0 ? null : missing.length === 0 ? (
              <span className="text-green-800">Covered ✓</span>
            ) : (
              <span className="text-right text-amber-800">Needs a {missing.map(courseName).join(", ")}</span>
            )}
          </li>
        ))}
        {other.map((o) => (
          <li key={o.label} className="flex justify-between gap-3">
            <span>
              <span className="font-medium first-letter:uppercase">No {o.label}</span>{" "}
              <span className="text-gray-500">({o.count})</span>
            </span>
            <span className="text-gray-500">Check by hand</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-gray-500">
        When adding a dish, choose who it&apos;s for. An alternative is sized to its group, and the main dish
        shrinks to match.
      </p>
    </section>
  );
}

function ExtrasSection({
  rows,
  attendance,
  ingredients,
  editable,
  pending,
  onAddStandard,
  onAdd,
  onChange,
  onRemove,
}: {
  rows: { extra: Extra; ingredient: PlannerIngredient | undefined; cost: number | null }[];
  attendance: number;
  ingredients: PlannerIngredient[];
  editable: boolean;
  pending: boolean;
  onAddStandard: () => void;
  onAdd: (ingredientId: string, perPerson: number, unit: string) => void;
  onChange: (id: string, perPerson: number) => void;
  onRemove: (id: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [newId, setNewId] = useState("");
  const [newAmount, setNewAmount] = useState("1");
  const total = rows.reduce((s, r) => s + (r.cost ?? 0), 0);
  const used = new Set(rows.map((r) => r.extra.ingredientId));
  const nonFood = ingredients.filter((i) => i.kind !== "food" && !used.has(i.id));
  const food = ingredients.filter((i) => i.kind === "food" && !used.has(i.id));
  const chosen = ingredients.find((i) => i.id === newId);

  return (
    <section className="rounded-lg border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-3">
        <div>
          <h2 className="text-lg font-semibold">Extras</h2>
          <p className="text-xs text-gray-500">Challah, grape juice, drinks and disposables, per person</p>
        </div>
        {rows.length > 0 && (
          <span className="text-sm text-gray-600">{formatGbp(total / attendance)} a head</span>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="px-5 py-4 text-sm text-gray-500">
          No extras yet.
          {editable && (
            <button
              type="button"
              disabled={pending}
              onClick={onAddStandard}
              className="ml-2 font-medium text-blue-700 hover:underline"
            >
              Add the usual (challah, grape juice, drinks, plates…)
            </button>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-gray-100">
          {rows.map((r) => (
            <ExtraRow
              key={r.extra.id}
              row={r}
              attendance={attendance}
              editable={editable}
              pending={pending}
              onChange={(pp) => onChange(r.extra.id, pp)}
              onRemove={() => onRemove(r.extra.id)}
            />
          ))}
        </ul>
      )}

      {editable &&
        (adding ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 bg-gray-50 px-5 py-3 text-sm">
            <select
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              className="rounded-md border border-gray-300 bg-white px-2 py-1.5"
            >
              <option value="">Choose an item…</option>
              <optgroup label="Drinks, kiddush and disposables">
                {nonFood.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Other ingredients">
                {food.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </optgroup>
            </select>
            <input
              inputMode="decimal"
              aria-label="Amount per person"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value.replace(/[^\d.]/g, ""))}
              className="w-20 rounded-md border border-gray-300 px-2 py-1.5 text-right"
            />
            <span className="text-gray-600">{chosen ? unitWord(chosen.defaultUnit) : ""} per person</span>
            <button
              type="button"
              disabled={!chosen || pending}
              onClick={() => {
                onAdd(newId, Number(newAmount) || 0, chosen!.defaultUnit);
                setAdding(false);
                setNewId("");
              }}
              className="rounded-md bg-blue-700 px-3 py-1.5 font-medium text-white hover:bg-blue-800 disabled:bg-gray-300"
            >
              Add
            </button>
            <button type="button" onClick={() => setAdding(false)} className="text-gray-600 hover:underline">
              Cancel
            </button>
          </div>
        ) : (
          <div className="border-t border-gray-100 px-5 py-3">
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="text-sm font-medium text-blue-700 hover:underline"
            >
              + Add an extra
            </button>
          </div>
        ))}
    </section>
  );
}

function unitWord(unit: string) {
  return unit === "each" ? "items" : unit;
}

function ExtraRow({
  row,
  attendance,
  editable,
  pending,
  onChange,
  onRemove,
}: {
  row: { extra: Extra; ingredient: PlannerIngredient | undefined; cost: number | null };
  attendance: number;
  editable: boolean;
  pending: boolean;
  onChange: (perPerson: number) => void;
  onRemove: () => void;
}) {
  const { extra, ingredient, cost } = row;
  const [text, setText] = useState(String(extra.perPerson));
  const q = formatQuantity(extra.perPerson, extra.unit, attendance);
  const save = () => {
    const n = Number(text);
    if (text.trim() !== "" && n >= 0 && n !== extra.perPerson) onChange(n);
  };
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
      <span className="min-w-36 flex-1 font-medium first-letter:uppercase">{ingredient?.name ?? "?"}</span>
      <span className="flex items-center gap-1 text-gray-600">
        {editable ? (
          <input
            inputMode="decimal"
            aria-label={`${ingredient?.name} per person`}
            value={text}
            onChange={(e) => setText(e.target.value.replace(/[^\d.]/g, ""))}
            onBlur={save}
            onKeyDown={(e) => e.key === "Enter" && save()}
            className="w-16 rounded border border-gray-300 px-1.5 py-0.5 text-right text-gray-900"
          />
        ) : (
          extra.perPerson
        )}
        {extra.unit === "each" ? "" : `${extra.unit} `}per person
      </span>
      <span className="w-24 text-right font-semibold tabular-nums">
        {q ? `${q.amount}${q.unit ? ` ${q.unit}` : ""}` : ""}
      </span>
      <span className="w-20 text-right tabular-nums">
        {cost != null ? formatGbp(cost) : <span className="text-xs text-amber-700">no price</span>}
      </span>
      {editable && (
        <button
          type="button"
          disabled={pending}
          onClick={onRemove}
          aria-label={`Remove ${ingredient?.name}`}
          className="text-gray-400 hover:text-red-700"
        >
          ✕
        </button>
      )}
    </li>
  );
}
