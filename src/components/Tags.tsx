import { KASHRUT_LABEL, allergenLabel, courseLabel, type Course, type Kashrut } from "@/lib/recipes";

// Small coloured labels for a recipe's kashrut and diet.
// Colours follow the usual kitchen convention: meat red, milk blue, parev green.
const KASHRUT_STYLE: Record<Kashrut, string> = {
  meat: "bg-red-100 text-red-800",
  milk: "bg-sky-100 text-sky-800",
  parev: "bg-green-100 text-green-800",
};

const base = "inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium ";

export function KashrutTag({ kashrut }: { kashrut: Kashrut }) {
  return <span className={`${base} ${KASHRUT_STYLE[kashrut]}`}>{KASHRUT_LABEL[kashrut]}</span>;
}

export function DietTags({ vegetarian, vegan }: { vegetarian: boolean; vegan: boolean }) {
  if (vegan) return <span className={`${base} bg-lime-100 text-lime-800`}>Vegan</span>;
  if (vegetarian)
    return <span className={`${base} bg-lime-50 text-lime-800`}>Vegetarian</span>;
  return null;
}

export function CourseTag({ course }: { course: Course }) {
  return <span className={`${base} bg-gray-100 text-gray-700`}>{courseLabel(course)}</span>;
}

export function SharedTag() {
  return <span className={`${base} bg-amber-50 text-amber-800`}>Shared</span>;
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
