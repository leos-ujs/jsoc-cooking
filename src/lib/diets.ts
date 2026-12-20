// Dietary groups at an event, and which dishes suit them.
//
// An event stores how many people need each option (event.diet_counts), and
// each dish on the menu says who it's for (menu_item.diet_track): everyone
// ("all"), or one group, such as "vegetarian" or "allergen:tree_nuts".
//
// Count each person once, in their strictest group: a vegan goes under vegan,
// not vegetarian as well.
import { allergenLabel } from "./recipes";

export type DietCounts = {
  vegetarian?: number;
  vegan?: number;
  gluten_free?: number;
  allergens?: Record<string, number>; // UK 14 code -> people
  other?: { label: string; count: number }[]; // e.g. kiwi: not tracked on recipes
};

export type Track = { key: string; label: string; count: number };

export type DietDish = { isVegetarian: boolean; isVegan: boolean; allergens: string[] };

/** Read whatever is in the database into a clean shape. */
export function parseDietCounts(raw: unknown): DietCounts {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === "number" && v > 0 ? Math.round(v) : 0);
  const allergens: Record<string, number> = {};
  if (r.allergens && typeof r.allergens === "object")
    for (const [k, v] of Object.entries(r.allergens as Record<string, unknown>)) if (n(v)) allergens[k] = n(v);
  const other = Array.isArray(r.other)
    ? (r.other as { label?: unknown; count?: unknown }[])
        .filter((o) => typeof o.label === "string" && o.label.trim() && n(o.count))
        .map((o) => ({ label: String(o.label).trim(), count: n(o.count) }))
    : [];
  return { vegetarian: n(r.vegetarian), vegan: n(r.vegan), gluten_free: n(r.gluten_free), allergens, other };
}

/** The groups that need a dish of their own, in display order. */
export function dietTracks(c: DietCounts): Track[] {
  const t: Track[] = [];
  if (c.vegetarian) t.push({ key: "vegetarian", label: "Vegetarian", count: c.vegetarian });
  if (c.vegan) t.push({ key: "vegan", label: "Vegan", count: c.vegan });
  if (c.gluten_free) t.push({ key: "gluten_free", label: "Gluten free", count: c.gluten_free });
  for (const [code, count] of Object.entries(c.allergens ?? {}))
    if (count) t.push({ key: `allergen:${code}`, label: `No ${allergenLabel(code).toLowerCase()}`, count });
  return t;
}

export function trackLabel(key: string, tracks: Track[]) {
  if (key === "all") return "Everyone";
  return tracks.find((t) => t.key === key)?.label ?? key.replace("allergen:", "No ");
}

/** Can people in this group eat this dish? */
export function suits(track: string, dish: DietDish): boolean {
  if (track === "all") return true;
  if (track === "vegetarian") return dish.isVegetarian || dish.isVegan;
  if (track === "vegan") return dish.isVegan;
  if (track === "gluten_free") return !dish.allergens.includes("gluten");
  if (track.startsWith("allergen:")) return !dish.allergens.includes(track.slice(9));
  return true;
}

/** Everyone with a special diet, for "X of 120 people have a dietary need". */
export function totalWithNeeds(c: DietCounts) {
  return (
    (c.vegetarian ?? 0) +
    (c.vegan ?? 0) +
    (c.gluten_free ?? 0) +
    Object.values(c.allergens ?? {}).reduce((s, n) => s + n, 0) +
    (c.other ?? []).reduce((s, o) => s + o.count, 0)
  );
}

type PlannedDish = { course: string; track: string; dish: DietDish; override: number | null };

/**
 * Which alternative dish (by index) each group eats in each course, if any:
 * one made for them, or else another alternative that suits them (a vegan
 * curry made for the vegetarians feeds the vegans too).
 */
function assignAlternatives(dishes: PlannedDish[], tracks: Track[]) {
  const eats = new Map<string, number>(); // `${course}|${track}` -> dish index
  const courses = [...new Set(dishes.map((d) => d.course))];
  for (const c of courses)
    for (const t of tracks) {
      let i = dishes.findIndex((d) => d.course === c && d.track === t.key);
      if (i === -1) i = dishes.findIndex((d) => d.course === c && d.track !== "all" && suits(t.key, d.dish));
      if (i !== -1) eats.set(`${c}|${t.key}`, i);
    }
  return eats;
}

/**
 * How many people each dish is made for.
 * - An alternative is made for every group that eats it (see above).
 * - A dish for everyone is made for everyone, minus any group that has an
 *   alternative in the same course and can't eat this dish. So with 120 coming,
 *   12 vegetarians and a veggie main, the chicken is made for 108.
 * A number the cook typed always wins.
 */
export function servingsFor(dishes: PlannedDish[], attendance: number, tracks: Track[]): number[] {
  const eats = assignAlternatives(dishes, tracks);
  return dishes.map((d, i) => {
    if (d.override != null) return d.override;
    if (d.track !== "all")
      return tracks.filter((t) => eats.get(`${d.course}|${t.key}`) === i).reduce((s, t) => s + t.count, 0);
    let people = attendance;
    for (const t of tracks)
      if (eats.has(`${d.course}|${t.key}`) && !suits(t.key, d.dish)) people -= t.count;
    return Math.max(0, people);
  });
}

/**
 * For each group and course that has food: is there something they can eat?
 * Either a dish for everyone that suits them, or an alternative.
 */
export function coverage(dishes: PlannedDish[], tracks: Track[]): { track: Track; missing: string[] }[] {
  const eats = assignAlternatives(dishes, tracks);
  const courses = [...new Set(dishes.map((d) => d.course))];
  return tracks.map((t) => ({
    track: t,
    missing: courses.filter(
      (c) =>
        !eats.has(`${c}|${t.key}`) && !dishes.some((d) => d.course === c && d.track === "all" && suits(t.key, d.dish)),
    ),
  }));
}
