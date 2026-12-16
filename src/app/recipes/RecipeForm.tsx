"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { ALLERGENS, COURSES, KASHRUT_LABEL, UNITS, allergenLabel, type Kashrut } from "@/lib/recipes";
import type { IngredientOption, MyJsoc } from "@/lib/data";
import { deleteRecipe, saveRecipe, type RecipeInput } from "./actions";

type Line = RecipeInput["lines"][number] & { key: number };

let nextKey = 1;

// When you pick a known ingredient, switch the unit to suit it (litres for oil,
// "each" for eggs). Grams become kg so per-person amounts like 0.2 still make sense.
function suggestedUnit(defaultUnit: string) {
  if (defaultUnit === "g") return "kg";
  if (defaultUnit === "ml") return "l";
  return defaultUnit;
}
const blankLine = (): Line => ({
  key: nextKey++,
  name: "",
  quantity: null,
  unit: "kg",
  note: "",
  toTaste: false,
});

const input =
  "rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600";

// The add/edit recipe form. It keeps the whole recipe in memory and sends it to
// the saveRecipe server action as one JSON blob when you press Save.
export function RecipeForm({
  initial,
  ingredients,
  jsocs,
}: {
  initial: RecipeInput;
  ingredients: IngredientOption[];
  jsocs: MyJsoc[]; // JSocs the user can add recipes to (only used for new recipes)
}) {
  const [r, setR] = useState(initial);
  const [lines, setLines] = useState<Line[]>(() =>
    initial.lines.length
      ? initial.lines.map((l) => ({ ...l, key: nextKey++ }))
      : [blankLine(), blankLine(), blankLine()],
  );
  const [stepsText, setStepsText] = useState(initial.steps.join("\n"));
  const [state, formAction, saving] = useActionState(saveRecipe, {});

  const byName = useMemo(
    () => new Map(ingredients.map((i) => [i.name.toLowerCase(), i])),
    [ingredients],
  );
  const set = (patch: Partial<RecipeInput>) => setR((x) => ({ ...x, ...patch }));
  const setLine = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  // What the ingredients say about the recipe, to catch mistakes.
  const check = useMemo(() => {
    const used = lines.filter((l) => l.name.trim());
    let kashrut: Kashrut = "parev";
    const allergens = new Set<string>();
    let vegetarian = true;
    let vegan = true;
    for (const l of used) {
      const ing = byName.get(l.name.trim().toLowerCase());
      const k = ing?.kashrut ?? l.newKashrut ?? "parev";
      if (k === "meat") kashrut = "meat";
      else if (k === "milk" && kashrut !== "meat") kashrut = "milk";
      ing?.allergens.forEach((a) => allergens.add(a));
      if (ing ? !ing.is_vegetarian : k === "meat") vegetarian = false;
      if (ing ? !ing.is_vegan : k !== "parev") vegan = false;
    }
    return { kashrut, allergens: [...allergens], vegetarian, vegan};
  }, [lines, byName]);

  const missingAllergens = check.allergens.filter((a) => !r.allergens.includes(a));
  const kashrutClash = r.kashrut !== check.kashrut && (r.kashrut === "parev" || check.kashrut === "meat");
  const dietClash = (r.isVegan && !check.vegan) || (r.isVegetarian && !check.vegetarian);

  const payload: RecipeInput = {
    ...r,
    lines: lines.map(({ key: _key, ...l }) => l), // eslint-disable-line @typescript-eslint/no-unused-vars
    steps: stepsText.split("\n"),
  };

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="data" value={JSON.stringify(payload)} />
      {r.id && <input type="hidden" name="id" value={r.id} />}

      <Card title="The basics">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Recipe name" className="sm:col-span-2">
            <input
              required
              value={r.title}
              onChange={(e) => set({ title: e.target.value })}
              placeholder="e.g. Honey mustard chicken"
              className={`${input} w-full`}
            />
          </Field>
          {!r.id && jsocs.length > 1 && (
            <Field label="JSoc">
              <select
                value={r.jsocId}
                onChange={(e) => set({ jsocId: e.target.value })}
                className={`${input} w-full`}
              >
                {jsocs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Course" group className="sm:col-span-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {COURSES.map((c) => (
                <label
                  key={c.value}
                  className={`cursor-pointer rounded-md border px-3 py-2 text-center text-sm ${
                    r.course === c.value
                      ? "border-blue-700 bg-blue-50 font-medium text-blue-800"
                      : "border-gray-300 bg-white"
                  }`}
                >
                  <input
                    type="radio"
                    name="course-choice"
                    required
                    className="sr-only"
                    checked={r.course === c.value}
                    onChange={() => set({ course: c.value })}
                  />
                  {c.label}
                </label>
              ))}
            </div>
          </Field>
          <Field label="Kashrut" group>
            <div className="flex gap-2">
              {(["meat", "milk", "parev"] as Kashrut[]).map((k) => (
                <label
                  key={k}
                  className={`flex-1 cursor-pointer rounded-md border px-3 py-2 text-center text-sm ${
                    r.kashrut === k
                      ? "border-blue-700 bg-blue-50 font-medium text-blue-800"
                      : "border-gray-300 bg-white"
                  }`}
                >
                  <input
                    type="radio"
                    name="kashrut-choice"
                    className="sr-only"
                    checked={r.kashrut === k}
                    onChange={() => set({ kashrut: k })}
                  />
                  {KASHRUT_LABEL[k]}
                </label>
              ))}
            </div>
          </Field>
          <Field label="Diet" group>
            <div className="flex gap-4 pt-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={r.isVegetarian || r.isVegan}
                  disabled={r.isVegan}
                  onChange={(e) => set({ isVegetarian: e.target.checked })}
                />
                Vegetarian
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={r.isVegan}
                  onChange={(e) => set({ isVegan: e.target.checked })}
                />
                Vegan
              </label>
            </div>
          </Field>
          <div className="grid grid-cols-3 gap-3 sm:col-span-2">
            {(
              [
                ["prepMinutes", "Prep (min)"],
                ["cookMinutes", "Cook (min)"],
                ["restMinutes", "Rest (min)"],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={label}>
                <input
                  type="number"
                  min={0}
                  value={r[key] || ""}
                  onChange={(e) => set({ [key]: Number(e.target.value) })}
                  className={`${input} w-full`}
                />
              </Field>
            ))}
          </div>
        </div>
      </Card>

      <Card title="Ingredients">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <span>These amounts feed</span>
          <input
            type="number"
            min={1}
            required
            value={r.servings || ""}
            onChange={(e) => set({ servings: Number(e.target.value) })}
            className={`${input} w-20`}
          />
          <span>{r.servings === 1 ? "person" : "people"}.</span>
          <span className="text-gray-500">
            Per person (1) works best; the app scales it to any headcount.
          </span>
        </div>

        <datalist id="ingredient-names">
          {ingredients.map((i) => (
            <option key={i.id} value={i.name} />
          ))}
        </datalist>

        <div className="hidden grid-cols-[1fr_6rem_6rem_1fr_auto] gap-2 px-1 text-xs font-medium text-gray-500 sm:grid">
          <span>Ingredient</span>
          <span>Amount</span>
          <span>Unit</span>
          <span>Note (optional)</span>
          <span className="w-16" />
        </div>
        <ul className="space-y-3 sm:space-y-2">
          {lines.map((l) => {
            const known = byName.get(l.name.trim().toLowerCase());
            const isNew = l.name.trim() && !known;
            return (
              <li key={l.key} className="rounded-md border border-gray-200 p-2 sm:border-0 sm:p-0">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_6rem_6rem_1fr_auto]">
                  <input
                    list="ingredient-names"
                    value={l.name}
                    onChange={(e) => {
                      const name = e.target.value;
                      const match = byName.get(name.trim().toLowerCase());
                      setLine(l.key, match ? { name, unit: suggestedUnit(match.default_unit) } : { name });
                    }}
                    placeholder="Start typing…"
                    aria-label="Ingredient"
                    className={`${input} col-span-2 sm:col-span-1`}
                  />
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={l.toTaste ? "" : (l.quantity ?? "")}
                    disabled={l.toTaste}
                    onChange={(e) =>
                      setLine(l.key, { quantity: e.target.value ? Number(e.target.value) : null })
                    }
                    placeholder={l.toTaste ? "to taste" : "0.2"}
                    aria-label="Amount"
                    className={input}
                  />
                  <select
                    value={l.unit}
                    onChange={(e) => setLine(l.key, { unit: e.target.value })}
                    aria-label="Unit"
                    className={input}
                  >
                    {UNITS.map((u) => (
                      <option key={u}>{u}</option>
                    ))}
                  </select>
                  <input
                    value={l.note}
                    onChange={(e) => setLine(l.key, { note: e.target.value })}
                    placeholder="e.g. diced"
                    aria-label="Note"
                    className={input}
                  />
                  <div className="flex items-center justify-end gap-3 text-xs">
                    <label className="flex items-center gap-1 whitespace-nowrap text-gray-600">
                      <input
                        type="checkbox"
                        checked={l.toTaste}
                        onChange={(e) => setLine(l.key, { toTaste: e.target.checked })}
                      />
                      to taste
                    </label>
                    <button
                      type="button"
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                      className="text-gray-400 hover:text-red-700"
                      aria-label={`Remove ${l.name || "line"}`}
                    >
                      ✕
                    </button>
                  </div>
                </div>
                {isNew && (
                  <p className="mt-1 flex flex-wrap items-center gap-2 px-1 text-xs text-amber-800">
                    New ingredient. It will be added to the shared list as
                    <select
                      value={l.newKashrut ?? "parev"}
                      onChange={(e) => setLine(l.key, { newKashrut: e.target.value as Kashrut })}
                      className="rounded border border-amber-300 bg-amber-50 px-1 py-0.5"
                    >
                      <option value="parev">parev</option>
                      <option value="milk">milk</option>
                      <option value="meat">meat</option>
                    </select>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={() => setLines((ls) => [...ls, blankLine()])}
          className="mt-3 text-sm font-medium text-blue-700 hover:underline"
        >
          + Add ingredient
        </button>
      </Card>

      <Card title="Allergens">
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {ALLERGENS.map((a) => (
            <label key={a.code} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={r.allergens.includes(a.code)}
                onChange={(e) =>
                  set({
                    allergens: e.target.checked
                      ? [...r.allergens, a.code]
                      : r.allergens.filter((x) => x !== a.code),
                  })
                }
              />
              {a.label}
            </label>
          ))}
        </div>
      </Card>

      {(kashrutClash || missingAllergens.length > 0 || dietClash) && (
        <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-medium">Please double-check:</p>
          {kashrutClash && (
            <p>
              The ingredients look <b>{KASHRUT_LABEL[check.kashrut].toLowerCase()}</b>, but the
              recipe is marked {KASHRUT_LABEL[r.kashrut].toLowerCase()}.{" "}
              <button type="button" className="underline" onClick={() => set({ kashrut: check.kashrut })}>
                Mark as {KASHRUT_LABEL[check.kashrut].toLowerCase()}
              </button>
            </p>
          )}
          {missingAllergens.length > 0 && (
            <p>
              Ingredients contain {missingAllergens.map(allergenLabel).join(", ")}, which
              {missingAllergens.length > 1 ? " aren't" : " isn't"} ticked.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => set({ allergens: [...r.allergens, ...missingAllergens] })}
              >
                Tick {missingAllergens.length > 1 ? "them" : "it"}
              </button>
            </p>
          )}
          {dietClash && (
            <p>
              Some ingredients aren&apos;t {r.isVegan ? "vegan" : "vegetarian"}.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => set({ isVegan: check.vegan, isVegetarian: check.vegetarian })}
              >
                Fix the diet tags
              </button>
            </p>
          )}
        </div>
      )}

      <Card title="Method">
        <p className="mb-2 text-sm text-gray-500">One step per line.</p>
        <textarea
          value={stepsText}
          onChange={(e) => setStepsText(e.target.value)}
          rows={8}
          placeholder={"Preheat oven to 200°C.\nPeel and quarter the potatoes.\nParboil for 10 minutes…"}
          className={`${input} w-full`}
        />
      </Card>

      <Card title="Sharing">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={r.isShared}
            onChange={(e) => set({ isShared: e.target.checked })}
          />
          <span>
            <span className="font-medium">Share with other JSocs</span>
            <span className="block text-gray-500">
              Other JSocs can view and copy it, credited to your JSoc. Only your JSoc can edit it.
            </span>
          </span>
        </label>
      </Card>

      {state.error && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800" role="alert">
          {state.error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={saving}
          className="rounded-md bg-blue-700 px-5 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save recipe"}
        </button>
        <Link
          href={r.id ? `/recipes/${r.id}` : "/recipes"}
          className="px-3 py-2 text-sm text-gray-600 hover:underline"
        >
          Cancel
        </Link>
        {r.id && <DeleteButton />}
      </div>
    </form>
  );
}

// Two clicks to delete, so a slip of the finger doesn't lose a recipe.
function DeleteButton() {
  const [armed, setArmed] = useState(false);
  const [state, action, pending] = useActionState(deleteRecipe, {});
  return (
    <div className="ml-auto flex items-center gap-2 text-sm">
      {state.error && <span className="text-red-700">{state.error}</span>}
      {armed ? (
        <>
          <span>Delete for good?</span>
          <button
            type="submit"
            formAction={action}
            disabled={pending}
            className="rounded-md bg-red-700 px-3 py-1.5 font-medium text-white hover:bg-red-800"
          >
            Yes, delete
          </button>
          <button type="button" onClick={() => setArmed(false)} className="text-gray-600 hover:underline">
            Keep it
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setArmed(true)} className="text-red-700 hover:underline">
          Delete recipe
        </button>
      )}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

// A labelled form field. `group` is for a set of buttons or checkboxes,
// which have their own labels and so can't sit inside another <label>.
function Field({
  label,
  group,
  className = "",
  children,
}: {
  label: string;
  group?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const Tag = group ? "div" : "label";
  return (
    <Tag className={`block ${className}`} role={group ? "group" : undefined} aria-label={group ? label : undefined}>
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      {children}
    </Tag>
  );
}
