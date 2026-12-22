"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/Icons";
import { AllergenList, DietTags, KashrutTag, SharedTag } from "@/components/Tags";
import { ALLERGENS, COURSES, formatMinutes, type Course, type Kashrut } from "@/lib/recipes";
import type { MyJsoc } from "@/lib/data";

export type RecipeCard = {
  id: string;
  title: string;
  course: Course;
  ownerJsocId: string;
  ownerJsocName: string;
  kashrut: Kashrut;
  allergens: string[];
  isVegetarian: boolean;
  isVegan: boolean;
  isShared: boolean;
  minutes: number;
  ingredients: string[];
};

type Filters = {
  q: string;
  source: string; // "all", "ours", "shared", or a JSoc id
  course: Course[];
  kashrut: Kashrut[];
  diet: "" | "vegetarian" | "vegan";
  freeFrom: string[];
};

const EMPTY: Filters = { q: "", source: "all", course: [], kashrut: [], diet: "", freeFrom: [] };
const STORAGE_KEY = "recipe-filters";

// Search box, filters and the grid of recipe cards. All filtering happens here
// in the browser, so results update as you type.
export function RecipeBrowser({ recipes, myJsocs }: { recipes: RecipeCard[]; myJsocs: MyJsoc[] }) {
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [showFilters, setShowFilters] = useState(false);

  // Remember filters while you click into a recipe and come back.
  useEffect(() => {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring saved filters once after load
    if (saved) setFilters({ ...EMPTY, ...JSON.parse(saved) });
  }, []);
  useEffect(() => {
    // Skip the untouched starting value, so it can't overwrite what we're restoring.
    if (filters !== EMPTY) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
  }, [filters]);

  const myJsocIds = useMemo(() => new Set(myJsocs.map((j) => j.id)), [myJsocs]);
  const canAdd = myJsocs.some((j) => j.role !== "viewer");

  // Every JSoc that has a recipe here, for the "From" dropdown.
  const jsocOptions = useMemo(() => {
    const m = new Map<string, string>();
    recipes.forEach((r) => m.set(r.ownerJsocId, r.ownerJsocName));
    return [...m].sort((a, b) => a[1].localeCompare(b[1]));
  }, [recipes]);

  const results = useMemo(() => {
    const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
    return recipes.filter((r) => {
      if (filters.source === "ours" && !myJsocIds.has(r.ownerJsocId)) return false;
      if (filters.source === "shared" && myJsocIds.has(r.ownerJsocId)) return false;
      if (!["all", "ours", "shared"].includes(filters.source) && r.ownerJsocId !== filters.source)
        return false;
      if (filters.course.length && !filters.course.includes(r.course)) return false;
      if (filters.kashrut.length && !filters.kashrut.includes(r.kashrut)) return false;
      if (filters.diet === "vegan" && !r.isVegan) return false;
      if (filters.diet === "vegetarian" && !(r.isVegetarian || r.isVegan)) return false;
      if (filters.freeFrom.some((a) => r.allergens.includes(a))) return false;
      if (words.length) {
        const haystack = [r.title, r.ownerJsocName, ...r.ingredients].join(" ").toLowerCase();
        if (!words.every((w) => haystack.includes(w))) return false;
      }
      return true;
    });
  }, [recipes, filters, myJsocIds]);

  // Show results grouped by course: starters, mains, sides, desserts.
  const groups = COURSES.map((c) => ({
    ...c,
    recipes: results.filter((r) => r.course === c.value),
  })).filter((g) => g.recipes.length > 0);

  const activeCount =
    (filters.source !== "all" ? 1 : 0) +
    filters.course.length +
    filters.kashrut.length +
    (filters.diet ? 1 : 0) +
    filters.freeFrom.length;

  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const toggle = <T,>(list: T[], item: T) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

  const courseChips = COURSES.map((c) => (
    <Chip
      key={c.value}
      active={filters.course.includes(c.value)}
      onClick={() => set({ course: toggle(filters.course, c.value) })}
    >
      {c.label}
    </Chip>
  ));
  const kashrutChips = (["meat", "milk", "parev"] as Kashrut[]).map((k) => (
    <Chip
      key={k}
      active={filters.kashrut.includes(k)}
      onClick={() => set({ kashrut: toggle(filters.kashrut, k) })}
    >
      {k[0].toUpperCase() + k.slice(1)}
    </Chip>
  ));

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Recipe book</h1>
          <p className="mt-1 text-sm text-gray-600">
            Your JSoc&apos;s recipes, plus ones other JSocs have shared.
          </p>
        </div>
        {canAdd && (
          <Link href="/recipes/new" className="btn btn-primary">
            <Icon name="plus" className="h-4 w-4" />
            New recipe
          </Link>
        )}
      </div>

      <div className="mt-5 flex gap-2">
        <label htmlFor="recipe-search" className="sr-only">
          Search recipes
        </label>
        <div className="relative flex-1">
          <Icon
            name="search"
            className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400"
          />
          <input
            id="recipe-search"
            type="search"
            value={filters.q}
            onChange={(e) => set({ q: e.target.value })}
            placeholder="Search dishes or ingredients, e.g. chicken"
            className="field w-full pl-10"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowFilters((s) => !s)}
          className="btn btn-secondary shrink-0 lg:hidden"
          aria-expanded={showFilters}
        >
          <Icon name="filter" className="h-4 w-4" />
          Filters{activeCount ? ` (${activeCount})` : ""}
        </button>
      </div>

      {/* The two filters people reach for most, always in view on phones. */}
      <div className="scroll-row -mx-4 mt-3 flex gap-2 px-4 lg:hidden">
        {courseChips}
        {kashrutChips}
      </div>

      <div className="mt-4 lg:mt-6 lg:grid lg:grid-cols-[15rem_1fr] lg:gap-8">
        {/* Filters: a sidebar on laptops, a fold-out panel on phones. */}
        <aside className={`${showFilters ? "block" : "hidden"} mb-6 space-y-5 lg:mb-0 lg:block`}>
          <FilterGroup title="From">
            <select
              value={filters.source}
              onChange={(e) => set({ source: e.target.value })}
              className="field field-sm w-full"
            >
              <option value="all">All recipes</option>
              {myJsocs.length > 0 && (
                <option value="ours">{myJsocs.length > 1 ? "My JSocs" : "My JSoc"}</option>
              )}
              <option value="shared">Shared by other JSocs</option>
              <optgroup label="One JSoc">
                {jsocOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </optgroup>
            </select>
          </FilterGroup>

          <FilterGroup title="Course" className="hidden lg:block">
            <div className="flex flex-wrap gap-2">{courseChips}</div>
          </FilterGroup>

          <FilterGroup title="Kashrut" className="hidden lg:block">
            <div className="flex flex-wrap gap-2">{kashrutChips}</div>
          </FilterGroup>

          <FilterGroup title="Diet">
            <div className="flex flex-wrap gap-2">
              {(["vegetarian", "vegan"] as const).map((d) => (
                <Chip
                  key={d}
                  active={filters.diet === d}
                  onClick={() => set({ diet: filters.diet === d ? "" : d })}
                >
                  {d === "vegan" ? "Vegan" : "Vegetarian"}
                </Chip>
              ))}
            </div>
          </FilterGroup>

          <FilterGroup title="Free from" hint="Hide recipes that contain these">
            <div className="flex flex-wrap gap-1.5">
              {ALLERGENS.map((a) => (
                <Chip
                  key={a.code}
                  small
                  active={filters.freeFrom.includes(a.code)}
                  onClick={() => set({ freeFrom: toggle(filters.freeFrom, a.code) })}
                >
                  {a.label}
                </Chip>
              ))}
            </div>
          </FilterGroup>

          {activeCount > 0 && (
            <button
              type="button"
              onClick={() => setFilters({ ...EMPTY, q: filters.q })}
              className="link text-sm"
            >
              Clear filters
            </button>
          )}
        </aside>

        <section aria-live="polite">
          <p className="mb-3 text-sm text-gray-600">
            {results.length} of {recipes.length} recipes
          </p>
          {results.length === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-gray-600">
              {recipes.length === 0
                ? "No recipes yet."
                : "No recipes match. Try a different search or clear the filters."}
            </div>
          ) : (
            <div className="space-y-8">
              {groups.map((g) => (
                <div key={g.value}>
                  <h2 className="mb-3 text-lg font-semibold">
                    {g.label} <span className="font-normal text-gray-500">{g.recipes.length}</span>
                  </h2>
                  <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {g.recipes.map((r) => (
                      <li key={r.id}>
                        <Link
                          href={`/recipes/${r.id}`}
                          className="card flex h-full flex-col p-4 hover:border-gray-400"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-semibold">{r.title}</h3>
                            <KashrutTag kashrut={r.kashrut} />
                          </div>
                          <p className="mt-0.5 text-sm text-gray-600">
                            {r.ownerJsocName}
                            {r.minutes > 0 && `, ${formatMinutes(r.minutes)}`}
                          </p>
                          <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2 text-xs">
                            <DietTags vegetarian={r.isVegetarian} vegan={r.isVegan} />
                            {r.isShared && <SharedTag />}
                            <AllergenList allergens={r.allergens} />
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function FilterGroup({
  title,
  hint,
  className,
  children,
}: {
  title: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <h3 className="text-xs font-semibold text-gray-500">{title}</h3>
      {hint && <p className="mb-1 text-xs text-gray-500">{hint}</p>}
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  small,
  children,
}: {
  active: boolean;
  onClick: () => void;
  small?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={small ? "chip px-2.5 sm:min-h-7 sm:text-xs" : "chip"}
    >
      {children}
    </button>
  );
}
