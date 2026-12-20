// Shared bits for the recipe book: the shapes of a recipe as pages use them,
// labels for tags, and the maths that scales a recipe to a headcount.

export type Kashrut = "meat" | "milk" | "parev";

// Which part of the meal a recipe is. Menus are built course by course.
export type Course = "starter" | "main" | "side" | "dessert";

export const COURSES: { value: Course; label: string }[] = [
  { value: "starter", label: "Starter / soup" },
  { value: "main", label: "Main" },
  { value: "side", label: "Side" },
  { value: "dessert", label: "Dessert" },
];

export function courseLabel(c: Course) {
  return COURSES.find((x) => x.value === c)?.label ?? c;
}

export const KASHRUT_LABEL: Record<Kashrut, string> = {
  meat: "Meat",
  milk: "Milk",
  parev: "Parev",
};

// The UK's 14 regulated allergens, short names for badges and filters.
// Codes match the `allergen` table in the database.
export const ALLERGENS: { code: string; label: string }[] = [
  { code: "celery", label: "Celery" },
  { code: "gluten", label: "Gluten" },
  { code: "crustaceans", label: "Crustaceans" },
  { code: "eggs", label: "Eggs" },
  { code: "fish", label: "Fish" },
  { code: "lupin", label: "Lupin" },
  { code: "milk", label: "Milk" },
  { code: "molluscs", label: "Molluscs" },
  { code: "mustard", label: "Mustard" },
  { code: "tree_nuts", label: "Tree nuts" },
  { code: "peanuts", label: "Peanuts" },
  { code: "sesame", label: "Sesame" },
  { code: "soya", label: "Soya" },
  { code: "sulphites", label: "Sulphites" },
];

export function allergenLabel(code: string) {
  return ALLERGENS.find((a) => a.code === code)?.label ?? code;
}

// Units a cook can pick when writing a recipe. Matches the unit_conversion table.
export const UNITS = ["kg", "g", "l", "ml", "each", "tbsp", "tsp", "cup", "lb", "oz"];

// KLBD's official product checker. It has no link format for a search,
// so we link to the site and show the ingredient name to look up.
export const KOSHER_CHECK_URL = "https://isitkosher.uk/";

// Used when a JSoc hasn't set its typical attendance yet.
export const DEFAULT_HEADCOUNT = 50;

/**
 * Scale a quantity and pick a sensible unit to show it in.
 * 0.12 kg × 120 people = 14.4 kg; 0.016 kg × 10 = 160 g; 4.5 each × 7 = 32 (rounded up).
 */
export function formatQuantity(
  quantity: number | null,
  unit: string,
  factor: number,
): { amount: string; unit: string } | null {
  if (quantity == null) return null;
  let q = quantity * factor;
  let u = unit;

  // Move between kg/g and l/ml so numbers stay readable.
  if (u === "kg" && q < 1) [q, u] = [q * 1000, "g"];
  else if (u === "g" && q >= 1000) [q, u] = [q / 1000, "kg"];
  else if (u === "l" && q < 1) [q, u] = [q * 1000, "ml"];
  else if (u === "ml" && q >= 1000) [q, u] = [q / 1000, "l"];

  // Whole items can't be split, so round up (you can't buy 31.5 burgers).
  if (u === "each") return { amount: String(Math.ceil(q - 1e-9)), unit: "" };

  return { amount: roundNicely(q), unit: u };
}

function roundNicely(q: number): string {
  let rounded: number;
  if (q >= 100) rounded = Math.round(q);
  else if (q >= 10) rounded = Math.round(q * 10) / 10;
  else rounded = Math.round(q * 100) / 100;
  if (rounded === 0 && q > 0) rounded = Math.round(q * 1000) / 1000; // tiny amounts, e.g. salt
  return rounded.toLocaleString("en-GB", { maximumFractionDigits: 3 });
}

export function totalMinutes(r: { prep_minutes: number; cook_minutes: number }) {
  return r.prep_minutes + r.cook_minutes;
}

export function formatMinutes(m: number) {
  if (m <= 0) return null;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${rest} min`;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}
