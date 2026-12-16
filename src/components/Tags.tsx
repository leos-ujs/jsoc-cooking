import { KASHRUT_LABEL, allergenLabel, courseLabel, type Course, type Kashrut } from "@/lib/recipes";

// Small coloured labels for a recipe's kashrut and diet.
// Colours follow the usual kitchen convention: meat red, milk blue, parev green.
const KASHRUT_STYLE: Record<Kashrut, string> = {
  meat: "bg-red-100 text-red-800 ring-red-200",
  milk: "bg-blue-100 text-blue-800 ring-blue-200",
  parev: "bg-green-100 text-green-800 ring-green-200",
};

const base = "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset";

export function KashrutTag({ kashrut }: { kashrut: Kashrut }) {
  return <span className={`${base} ${KASHRUT_STYLE[kashrut]}`}>{KASHRUT_LABEL[kashrut]}</span>;
}

export function DietTags({ vegetarian, vegan }: { vegetarian: boolean; vegan: boolean }) {
  if (vegan) return <span className={`${base} bg-lime-100 text-lime-800 ring-lime-200`}>Vegan</span>;
  if (vegetarian)
    return <span className={`${base} bg-lime-50 text-lime-800 ring-lime-200`}>Vegetarian</span>;
  return null;
}

export function CourseTag({ course }: { course: Course }) {
  return <span className={`${base} bg-gray-100 text-gray-700 ring-gray-200`}>{courseLabel(course)}</span>;
}

export function SharedTag() {
  return <span className={`${base} bg-amber-50 text-amber-800 ring-amber-200`}>Shared</span>;
}

export function AllergenList({ allergens }: { allergens: string[] }) {
  if (allergens.length === 0) return <span className="text-gray-500">No listed allergens</span>;
  return (
    <span>
      <span className="text-gray-500">Contains </span>
      <span className="font-medium text-gray-800">{allergens.map(allergenLabel).join(", ")}</span>
    </span>
  );
}
