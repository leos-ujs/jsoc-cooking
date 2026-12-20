"use client";

import { useState } from "react";
import { DEFAULT_HEADCOUNT, KOSHER_CHECK_URL, formatQuantity } from "@/lib/recipes";

export type Line = {
  id: string;
  name: string;
  quantity: number | null;
  unit: string;
  note: string | null;
  toTaste: boolean;
  needsCheck: boolean;
};

const PRESETS = [20, 50, 80, 120];

// The ingredient list with a "cooking for" box. Changing the number rescales
// every quantity straight away: amounts are stored for `servings` people.
export function Scaler({
  lines,
  servings,
  startHeadcount,
}: {
  lines: Line[];
  servings: number;
  startHeadcount: number;
}) {
  const [text, setText] = useState(String(startHeadcount));
  const parsed = parseInt(text, 10);
  const headcount = parsed > 0 ? parsed : DEFAULT_HEADCOUNT;
  const factor = headcount / servings;

  const step = (by: number) => setText(String(Math.max(1, headcount + by)));

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Ingredients</h2>
        <div className="flex items-center gap-2">
          <label htmlFor="headcount" className="text-sm text-gray-600">
            Cooking for
          </label>
          <div className="flex items-center rounded-md border border-gray-300">
            <button
              type="button"
              onClick={() => step(-5)}
              className="px-2.5 py-1 text-gray-600 hover:bg-gray-100"
              aria-label="5 fewer people"
            >
              −
            </button>
            <input
              id="headcount"
              inputMode="numeric"
              value={text}
              onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 4))}
              className="w-14 border-x border-gray-300 py-1 text-center font-semibold focus:outline-none"
            />
            <button
              type="button"
              onClick={() => step(5)}
              className="px-2.5 py-1 text-gray-600 hover:bg-gray-100"
              aria-label="5 more people"
            >
              +
            </button>
          </div>
          <span className="text-sm text-gray-600">people</span>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setText(String(p))}
            className={`rounded-full border px-2.5 py-0.5 text-xs ${
              headcount === p
                ? "border-blue-700 bg-blue-700 text-white"
                : "border-gray-300 text-gray-700 hover:bg-gray-100"
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      {lines.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">No ingredients listed yet.</p>
      ) : (
        <table className="mt-4 w-full text-sm">
          <tbody className="divide-y divide-gray-100">
            {lines.map((l) => {
              const q = l.toTaste ? null : formatQuantity(l.quantity, l.unit, factor);
              return (
                <tr key={l.id}>
                  <td className="w-28 py-2 pr-3 text-right align-top font-semibold tabular-nums">
                    {q ? (
                      <>
                        {q.amount}
                        {q.unit && <span className="ml-1 font-normal text-gray-600">{q.unit}</span>}
                      </>
                    ) : (
                      <span className="font-normal text-gray-500">to taste</span>
                    )}
                  </td>
                  <td className="py-2 align-top">
                    <span className="first-letter:uppercase inline-block">{l.name}</span>
                    {l.note && <span className="text-gray-500">, {l.note}</span>}
                  </td>
                  <td className="py-2 pl-2 text-right align-top">
                    {l.needsCheck && (
                      <a
                        href={KOSHER_CHECK_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Check which brands of ${l.name} are kosher on isitkosher.uk (KLBD)`}
                        className="whitespace-nowrap text-xs text-blue-700 hover:underline"
                      >
                        Check hechsher ↗
                      </a>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="mt-4 text-xs text-gray-500">
        {servings === 1
          ? "Amounts are stored per person and scaled up."
          : `Amounts are written for ${servings} people and scaled.`}{" "}
        Whole items (like eggs or burgers) are rounded up. &ldquo;Check hechsher&rdquo; opens
        KLBD&apos;s isitkosher.uk to look up brands.
      </p>
    </section>
  );
}
