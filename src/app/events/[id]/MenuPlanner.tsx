"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Icon } from "@/components/Icons";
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
    const c = costLine(
      { ingredientId: x.ingredientId, quantity: x.perPerson, unit: x.unit, toTaste: false },
      event.attendance,
      priceFor,
      gramsEach,
    );
    return { extra: x, ingredient: ingredientById.get(x.ingredientId), cost: c.cost };
  });
  const extrasTotal = extraRows.reduce((s, r) => s + (r.cost ?? 0), 0);

  const foodTotal = dishes.reduce((s, d) => s + d.total, 0);
  const total = foodTotal + extrasTotal;
  const perHead = total / event.attendance;
  const budgetPerHead = event.budget != null ? event.budget / event.attendance : null;
  const missingLines = dishes.reduce((s, d) => s + d.missing, 0) + extraRows.filter((r) => r.cost == null).length;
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
    <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_320px] lg:gap-6">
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
          <ChecksPanel
            meal={event.kashrut}
            status={status}
            clashes={clashes}
            coverage={dietCoverage}
            other={event.dietCounts.other ?? []}
            dishCount={dishes.length}
          />
          {dishes.length > 0 && (
            <p className="hidden px-1 text-xs text-gray-500 lg:block">
              Costs use your JSoc&apos;s prices where set, otherwise UJS estimates (see the{" "}
              <Link href="/prices" className="link">
                price book
              </Link>
              ). The shopping list rounds up to whole packs, so it comes out a little higher.
            </p>
          )}
        </div>
      </aside>

      <div className="space-y-5 lg:order-1">
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {COURSES.map((c) => {
          const inCourse = dishes.filter((d) => d.course === c.value);
          return (
            <section key={c.value} className="card overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-3">
                <h2 className="text-lg font-semibold">{c.label}</h2>
                {inCourse.length > 0 && (
                  <span className="text-sm text-gray-600">
                    {formatGbp(inCourse.reduce((s, d) => s + d.total, 0) / event.attendance)} a head
                  </span>
                )}
              </div>

              <ul className="divide-y divide-gray-100">
                {inCourse.map((d) => (
                  <Dish
                    key={d.item.id}
                    dish={d}
                    tracks={tracks}
                    attendance={event.attendance}
                    jsocId={event.jsocId}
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
                    onMenu={
                      new Set(
                        dishes.filter((d) => d.course === c.value).map((d) => `${d.recipe.id}|${d.item.dietTrack}`),
                      )
                    }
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
                  <div className={inCourse.length ? "border-t border-gray-100" : ""}>
                    <button
                      type="button"
                      onClick={() => setPicking(c.value)}
                      className="flex min-h-12 w-full items-center gap-2 px-5 text-sm font-medium text-brand-700 hover:bg-brand-50"
                    >
                      <Icon name="plus" className="h-4 w-4" />
                      Add {c.value === "starter" ? "a starter or soup" : `a ${c.label.toLowerCase()}`}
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
    <section className="card p-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="text-sm text-gray-600">Cost a head</div>
          <div className={`text-3xl font-semibold tabular-nums ${over ? "text-red-700" : ""}`}>
            {formatGbp(perHead)}
          </div>
        </div>
        <div className="text-right text-sm text-gray-600">
          <span className="font-semibold tabular-nums text-gray-900">{formatGbp(total)}</span> for {attendance}
          {extrasTotal > 0 && (
            <span className="block text-xs text-gray-500">
              food {formatGbp(foodTotal)}, extras {formatGbp(extrasTotal)}
            </span>
          )}
        </div>
      </div>

      {budget != null ? (
        <div className="mt-4">
          <div className="h-2.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
            <div
              className={`h-full rounded-full ${over ? "bg-red-600" : "bg-gold"}`}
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
          {missingLines} ingredient {missingLines === 1 ? "line has" : "lines have"} no price yet, so the real cost will
          be a little higher.
        </p>
      )}
      {dishCount === 0 && <p className="mt-3 text-xs text-gray-500">Add dishes to see the cost.</p>}
    </section>
  );
}

// Is everything on the menu fine for a kosher meal, and does everyone have
// something to eat? One line for each, with a tick or a warning.
function ChecksPanel({
  meal,
  status,
  clashes,
  coverage,
  other,
  dishCount,
}: {
  meal: Kashrut;
  status: Kashrut | "mixed";
  clashes: { title: string; why: string | null }[];
  coverage: { track: Track; missing: string[] }[];
  other: { label: string; count: number }[];
  dishCount: number;
}) {
  const courseName = (c: string) =>
    c === "starter" ? "starter" : (COURSES.find((x) => x.value === c)?.label.toLowerCase() ?? c);
  if (dishCount === 0 && coverage.length === 0 && other.length === 0) return null;
  return (
    <section className="card p-5">
      <h2 className="font-semibold">Before you shop</h2>
      <ul className="mt-3 space-y-2.5 text-sm">
        {dishCount > 0 && status === "mixed" && (
          <Check ok={false} serious>
            This menu mixes meat and milk dishes
          </Check>
        )}
        {clashes.map((c) => (
          <Check key={c.title} ok={false} serious>
            <span className="font-medium">{c.title}</span>: {c.why?.toLowerCase()}
          </Check>
        ))}
        {dishCount > 0 && status !== "mixed" && clashes.length === 0 && (
          <Check ok>Every dish fits a {KASHRUT_LABEL[meal].toLowerCase()} meal</Check>
        )}
        {coverage.map(({ track, missing }) => (
          <Check key={track.key} ok={dishCount > 0 && missing.length === 0}>
            <span className="font-medium">
              {track.count} {track.label.toLowerCase()}
            </span>
            {dishCount === 0
              ? " to cook for"
              : missing.length === 0
                ? ": covered"
                : `: needs a ${missing.map(courseName).join(", ")}`}
          </Check>
        ))}
        {other.map((o) => (
          <Check key={o.label} ok={false}>
            <span className="font-medium">
              {o.count} can&apos;t have {o.label}
            </span>
            : check by hand
          </Check>
        ))}
      </ul>
      <p className="mt-3 text-xs text-gray-500">
        Goes by each recipe&apos;s labels. Always check hechshers on what you buy.
      </p>
    </section>
  );
}

function Check({ ok, serious, children }: { ok: boolean; serious?: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex gap-2.5 ${ok ? "" : serious ? "text-red-800" : "text-amber-900"}`}>
      <Icon
        name={ok ? "check" : "warning"}
        className={`h-5 w-5 ${ok ? "text-green-700" : serious ? "text-red-700" : "text-amber-600"}`}
      />
      <span>{children}</span>
    </li>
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
  jsocId,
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
  jsocId: string;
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
      <div className="flex items-start gap-x-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/recipes/${recipe.id}`} className="font-semibold hover:underline">
              {recipe.title}
            </Link>
            <KashrutTag kashrut={recipe.kashrut} />
            <DietTags vegetarian={recipe.isVegetarian} vegan={recipe.isVegan} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-gray-600">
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
                  className="field field-sm w-16 text-right"
                />
                people
              </span>
            ) : (
              <span>
                For {people === attendance ? `everyone (${people})` : `${people} people`}
                {item.dietTrack !== "all" && `, the ${trackLabel(item.dietTrack, tracks).toLowerCase()} option`}
                {editable && (
                  <button
                    type="button"
                    onClick={() => {
                      setServingsText(String(people));
                      setEditingServings(true);
                    }}
                    className="link ml-1.5 py-1"
                  >
                    Change
                  </button>
                )}
                {editable && item.servingsOverride != null && (
                  <button type="button" onClick={() => onServings(null)} className="link ml-1.5 py-1">
                    Reset
                  </button>
                )}
              </span>
            )}
            {recipe.ownerJsocId !== jsocId && <span className="text-gray-500">{recipe.ownerJsocName} recipe</span>}
          </div>
          {clash && <p className="mt-1 text-sm font-medium text-red-700">{clash}</p>}
        </div>

        <div className="text-right">
          <div className="font-semibold tabular-nums">{formatGbp(total)}</div>
          <div className="text-xs text-gray-500">{formatGbp(total / attendance)} a head</div>
        </div>
      </div>

      <div className="mt-1 flex justify-between gap-4 text-sm">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="link py-1">
          {open ? "Hide quantities" : "Show quantities"}
        </button>
        {editable && (
          <button
            type="button"
            disabled={pending}
            onClick={onRemove}
            className="py-1 text-gray-500 hover:text-red-700 hover:underline"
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
                        className="ml-2 whitespace-nowrap text-xs text-brand-700 hover:underline"
                        title={`Check which brands of ${ing.name} are kosher on isitkosher.uk (KLBD)`}
                      >
                        Check hechsher
                      </a>
                    )}
                  </td>
                  <td
                    className="py-1.5 pl-2 text-right align-top tabular-nums text-gray-700"
                    title={p ? `${formatPack(p)} (${p.jsocId ? "your JSoc's price" : "UJS estimate"})` : undefined}
                  >
                    {c.cost != null ? (
                      l.toTaste ? (
                        ""
                      ) : (
                        formatGbp(c.cost)
                      )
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
    return (
      recipes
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
            Number(!!a.clash || a.unsuitable) - Number(!!b.clash || b.unsuitable) || a.r.title.localeCompare(b.r.title),
        )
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
              className="chip"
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
          className="field w-full min-w-0 sm:w-auto sm:flex-1"
        />
        <label className="flex items-center gap-1.5 text-sm text-gray-700">
          <input type="checkbox" checked={anyCourse} onChange={(e) => setAnyCourse(e.target.checked)} />
          Show all courses
        </label>
        <button type="button" onClick={onClose} className="btn btn-secondary btn-sm ml-auto">
          Close
        </button>
      </div>

      {options.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">
          No recipes match.{" "}
          <Link href="/recipes/new" className="link">
            Add a new recipe
          </Link>
        </p>
      ) : (
        <ul className="mt-3 max-h-96 divide-y divide-gray-100 overflow-y-auto rounded-md border border-gray-200 bg-white">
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
                  className="btn btn-primary btn-sm"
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
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-3">
        <div>
          <h2 className="text-lg font-semibold">Extras</h2>
          <p className="text-xs text-gray-500">Challah, grape juice, drinks and disposables, per person</p>
        </div>
        {rows.length > 0 && <span className="text-sm text-gray-600">{formatGbp(total / attendance)} a head</span>}
      </div>

      {rows.length === 0 ? (
        <div className="px-5 py-4 text-sm text-gray-500">
          No extras yet.
          {editable && (
            <button type="button" disabled={pending} onClick={onAddStandard} className="link ml-2">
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
            <select value={newId} onChange={(e) => setNewId(e.target.value)} className="field field-sm">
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
              className="field field-sm w-20 text-right"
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
              className="btn btn-primary btn-sm"
            >
              Add
            </button>
            <button type="button" onClick={() => setAdding(false)} className="text-gray-600 hover:underline">
              Cancel
            </button>
          </div>
        ) : (
          <div className="border-t border-gray-100">
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex min-h-12 w-full items-center gap-2 px-5 text-sm font-medium text-brand-700 hover:bg-brand-50"
            >
              <Icon name="plus" className="h-4 w-4" />
              Add an extra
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
            className="field field-sm w-16 text-right text-gray-900"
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
          className="-m-1 rounded-lg p-2 text-gray-400 hover:text-red-700"
        >
          <Icon name="close" className="h-4 w-4" />
        </button>
      )}
    </li>
  );
}
