"use client";

import { useMemo, useState, useTransition } from "react";
import { convert, formatGbp, formatPack, type Price } from "@/lib/costing";
import { UNITS, type Kashrut } from "@/lib/recipes";
import type { MyJsoc } from "@/lib/data";
import { removeJsocPrice, saveJsocPrice } from "./actions";

export type PriceRow = {
  id: string;
  name: string;
  aisle: string | null;
  kashrut: Kashrut;
  ujs: Price | null;
  own: Record<string, Price>; // by JSoc id
};

// Supermarket search pages, so a cook can check today's price in one click.
// (Tesco and Sainsbury's have no public price feed, so we can't fetch these.)
const shopLinks = (name: string) => [
  { label: "Tesco", href: `https://www.tesco.com/groceries/en-GB/search?query=${encodeURIComponent(name)}` },
  {
    label: "Sainsbury's",
    href: `https://www.sainsburys.co.uk/gol-ui/SearchResults/${encodeURIComponent(name)}`,
  },
];

/** "£0.66/kg" — the price per kg, litre or item, for comparing packs. */
function unitPrice(p: Price) {
  const target = ["kg", "g", "lb", "oz"].includes(p.packUnit)
    ? "kg"
    : ["l", "ml", "tsp", "tbsp", "cup"].includes(p.packUnit)
      ? "l"
      : "each";
  const amount = convert(p.packSize, p.packUnit, target, null);
  if (!amount) return null;
  return `${formatGbp(p.priceGbp / amount)}/${target === "each" ? "item" : target}`;
}

export function PriceBook({ rows, jsocs }: { rows: PriceRow[]; jsocs: MyJsoc[] }) {
  const [jsocId, setJsocId] = useState(jsocs[0]?.id ?? "");
  const [q, setQ] = useState("");
  const [onlyOwn, setOnlyOwn] = useState(false);
  const jsoc = jsocs.find((j) => j.id === jsocId);
  const editable = !!jsoc && jsoc.role !== "viewer";

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter(
      (r) =>
        words.every((w) => r.name.includes(w)) && (!onlyOwn || (jsocId && r.own[jsocId])),
    );
  }, [rows, q, onlyOwn, jsocId]);

  const ownCount = jsocId ? rows.filter((r) => r.own[jsocId]).length : 0;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-semibold">Price book</h1>
      <p className="mt-1 max-w-3xl text-sm text-gray-600">
        What each ingredient costs, used for every menu&apos;s cost per head. UJS keeps a starting estimate
        for everything. Set your own price from your receipts and it&apos;s used instead for your JSoc&apos;s
        events.
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {jsocs.length > 1 && (
          <select
            value={jsocId}
            onChange={(e) => setJsocId(e.target.value)}
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm"
          >
            {jsocs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
        )}
        <input
          type="search"
          placeholder="Search ingredients…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 sm:max-w-xs"
        />
        {jsoc && (
          <label className="flex items-center gap-1.5 text-sm text-gray-700">
            <input type="checkbox" checked={onlyOwn} onChange={(e) => setOnlyOwn(e.target.checked)} />
            Only {jsoc.name}&apos;s prices ({ownCount})
          </label>
        )}
      </div>

      <div className="mt-4 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="hidden bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500 sm:table-header-group">
            <tr>
              <th className="px-4 py-2 font-semibold">Ingredient</th>
              <th className="px-4 py-2 font-semibold">UJS estimate</th>
              <th className="px-4 py-2 font-semibold">{jsoc ? `${jsoc.name} price` : "Your price"}</th>
              <th className="px-4 py-2 font-semibold">Check</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {shown.map((r) => (
              <Row key={r.id} row={r} jsocId={jsocId} editable={editable} />
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="p-4 text-sm text-gray-500">No ingredients match.</p>}
      </div>
      <p className="mt-3 text-xs text-gray-500">
        Costs are worked out from the amount a recipe uses, so a 2.5 kg bag at £1.65 costs a dish needing
        1 kg about 66p. Weights and volumes count as equal (1 ml ≈ 1 g) for estimates.
      </p>
    </main>
  );
}

function Row({ row, jsocId, editable }: { row: PriceRow; jsocId: string; editable: boolean }) {
  const own = jsocId ? row.own[jsocId] : undefined;
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const start = own ?? row.ujs;
  const [price, setPrice] = useState(start ? String(start.priceGbp) : "");
  const [pack, setPack] = useState(start ? String(start.packSize) : "1");
  const [unit, setUnit] = useState(start?.packUnit ?? "kg");

  const open = () => {
    const s = own ?? row.ujs;
    setPrice(s ? String(s.priceGbp) : "");
    setPack(s ? String(s.packSize) : "1");
    setUnit(s?.packUnit ?? "kg");
    setError(null);
    setEditing(true);
  };

  const save = () =>
    startTransition(async () => {
      const res = await saveJsocPrice({
        jsocId,
        ingredientId: row.id,
        priceGbp: Number(price),
        packSize: Number(pack),
        packUnit: unit,
      });
      if (res.error) setError(res.error);
      else setEditing(false);
    });

  const reset = () =>
    startTransition(async () => {
      const res = await removeJsocPrice(jsocId, row.id);
      if (res.error) setError(res.error);
    });

  const field =
    "rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-600 focus:outline-none";

  return (
    <tr className="flex flex-col gap-1 px-4 py-3 sm:table-row sm:px-0 sm:py-0">
      <td className="font-medium first-letter:uppercase sm:px-4 sm:py-2.5">{row.name}</td>
      <td className="text-gray-700 sm:px-4 sm:py-2.5">
        <span className="text-xs text-gray-500 sm:hidden">UJS estimate: </span>
        {row.ujs ? (
          <>
            {formatPack(row.ujs)}
            <span className="ml-2 text-xs text-gray-500">{unitPrice(row.ujs)}</span>
          </>
        ) : (
          <span className="text-gray-400">none</span>
        )}
      </td>
      <td className="sm:px-4 sm:py-2.5">
        {editing ? (
          <div className="flex flex-wrap items-center gap-1.5">
            £
            <input
              autoFocus
              inputMode="decimal"
              aria-label="Price in pounds"
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))}
              onKeyDown={(e) => e.key === "Enter" && save()}
              className={`${field} w-20`}
            />
            for
            <input
              inputMode="decimal"
              aria-label="Pack size"
              value={pack}
              onChange={(e) => setPack(e.target.value.replace(/[^\d.]/g, ""))}
              onKeyDown={(e) => e.key === "Enter" && save()}
              className={`${field} w-16`}
            />
            <select
              aria-label="Pack unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="rounded border border-gray-300 px-1 py-1 text-sm"
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u === "each" ? "items" : u}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={pending}
              onClick={save}
              className="rounded bg-blue-700 px-2.5 py-1 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)} className="text-sm text-gray-600 hover:underline">
              Cancel
            </button>
            {error && <span className="w-full text-xs text-red-700">{error}</span>}
          </div>
        ) : own ? (
          <div>
            <span className="font-medium text-gray-900">{formatPack(own)}</span>
            <span className="ml-2 text-xs text-gray-500">{unitPrice(own)}</span>
            {editable && (
              <span className="ml-2 whitespace-nowrap text-xs">
                <button type="button" onClick={open} className="text-blue-700 hover:underline">
                  edit
                </button>
                {" · "}
                <button
                  type="button"
                  disabled={pending}
                  onClick={reset}
                  className="text-gray-500 hover:text-red-700 hover:underline"
                >
                  use UJS estimate
                </button>
              </span>
            )}
            {error && <span className="block text-xs text-red-700">{error}</span>}
          </div>
        ) : editable ? (
          <button type="button" onClick={open} className="text-sm text-blue-700 hover:underline">
            Set our price
          </button>
        ) : (
          <span className="text-xs text-gray-400">Using UJS estimate</span>
        )}
      </td>
      <td className="space-x-3 whitespace-nowrap text-xs sm:px-4 sm:py-2.5">
        {shopLinks(row.name).map((l) => (
          <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline">
            {l.label} ↗
          </a>
        ))}
      </td>
    </tr>
  );
}
