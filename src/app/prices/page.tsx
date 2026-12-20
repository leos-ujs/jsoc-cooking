import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getUserAndJsocs } from "@/lib/data";
import { getPrices } from "@/lib/events";
import { PriceBook, type PriceRow } from "./PriceBook";

// The price book: what each ingredient costs. UJS keeps a starter estimate for
// everything; each JSoc can set its own price from its receipts, and menus use
// the JSoc's price first.
export default function PricesPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-5xl px-4 py-6 sm:p-6 text-gray-600">Loading prices…</main>}>
      <Prices />
    </Suspense>
  );
}

async function Prices() {
  const supabase = await createClient();
  const [{ jsocs }, { data: ingredients }, prices] = await Promise.all([
    getUserAndJsocs(supabase),
    supabase.from("ingredient").select("id, name, aisle, kashrut").order("name"),
    getPrices(supabase),
  ]);

  const rows: PriceRow[] = (ingredients ?? []).map((i) => ({
    id: i.id,
    name: i.name,
    aisle: i.aisle,
    kashrut: i.kashrut,
    ujs: prices.find((p) => p.ingredientId === i.id && !p.jsocId) ?? null,
    own: Object.fromEntries(
      prices.filter((p) => p.ingredientId === i.id && p.jsocId).map((p) => [p.jsocId!, p]),
    ),
  }));

  return <PriceBook rows={rows} jsocs={jsocs} />;
}
