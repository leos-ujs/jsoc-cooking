"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { EVENT_TYPES } from "@/lib/events";
import { ALLERGENS, KASHRUT_LABEL, type Kashrut } from "@/lib/recipes";
import { formatGbp } from "@/lib/costing";
import { totalWithNeeds, type DietCounts } from "@/lib/diets";
import { deleteEvent, saveEvent, type EventInput } from "./actions";

const input =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600";

const KASHRUT_HELP: Record<Kashrut, string> = {
  meat: "Meat and parev dishes. Milk dishes get a warning.",
  milk: "Milk and parev dishes. Meat dishes get a warning.",
  parev: "Parev dishes only.",
};

// Create or edit an event. Keeps everything in memory and sends it to the
// saveEvent server action as one JSON blob, like the recipe form.
export function EventForm({
  initial,
  jsocs,
  budgetPerHead,
}: {
  initial: EventInput;
  jsocs: { id: string; name: string; budgetPerHead: number }[]; // JSocs you can plan for
  budgetPerHead: number; // suggestion for the first JSoc
}) {
  const [e, setE] = useState(initial);
  const [budgetText, setBudgetText] = useState(
    initial.budgetGbp != null ? String(initial.budgetGbp) : "",
  );
  // Until the cook types a budget, keep it in step with the headcount.
  const [budgetTouched, setBudgetTouched] = useState(!!initial.id);
  const [perHeadDefault, setPerHeadDefault] = useState(budgetPerHead);
  const [state, formAction, saving] = useActionState(saveEvent, {});

  const set = (patch: Partial<EventInput>) => setE((x) => ({ ...x, ...patch }));

  const suggest = (people: number, perHead: number) =>
    people > 0 ? String(Math.round(people * perHead)) : "";

  const setAttendance = (text: string) => {
    const n = parseInt(text, 10) || 0;
    set({ expectedAttendance: n });
    if (!budgetTouched) setBudgetText(suggest(n, perHeadDefault));
  };

  const budget = budgetText.trim() === "" ? null : Number(budgetText);
  const perHead = budget != null && e.expectedAttendance > 0 ? budget / e.expectedAttendance : null;

  const data: EventInput = {
    ...e,
    budgetGbp: budget != null && !Number.isNaN(budget) ? budget : null,
  };

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="data" value={JSON.stringify(data)} />

      <Card title="The meal">
        {!initial.id && jsocs.length > 1 && (
          <Field label="JSoc">
            <select
              className={input}
              value={e.jsocId}
              onChange={(ev) => {
                const j = jsocs.find((x) => x.id === ev.target.value)!;
                set({ jsocId: j.id });
                setPerHeadDefault(j.budgetPerHead);
                if (!budgetTouched) setBudgetText(suggest(e.expectedAttendance, j.budgetPerHead));
              }}
            >
              {jsocs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="Kind of meal">
          <Segmented
            value={e.type}
            options={EVENT_TYPES.map((t) => ({ value: t.value, label: t.label }))}
            onChange={(type) => set({ type })}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date">
            <input
              type="date"
              required
              className={input}
              value={e.eventDate}
              onChange={(ev) => set({ eventDate: ev.target.value })}
            />
          </Field>
          <Field label="Serving time" hint="Optional. Used for the cooking schedule later.">
            <input
              type="time"
              className={input}
              value={e.serveTime}
              onChange={(ev) => set({ serveTime: ev.target.value })}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" hint="Optional, e.g. “Welcome back FND”.">
            <input
              className={input}
              value={e.title}
              maxLength={80}
              onChange={(ev) => set({ title: ev.target.value })}
            />
          </Field>
          <Field label="Location" hint="Optional, e.g. “Hillel House kitchen”.">
            <input
              className={input}
              value={e.location}
              maxLength={120}
              onChange={(ev) => set({ location: ev.target.value })}
            />
          </Field>
        </div>
      </Card>

      <Card title="Numbers">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Expected attendance">
            <div className="flex items-center gap-2">
              <input
                inputMode="numeric"
                required
                className={`${input} max-w-28 text-right font-semibold`}
                value={e.expectedAttendance || ""}
                onChange={(ev) => setAttendance(ev.target.value.replace(/\D/g, "").slice(0, 4))}
              />
              <span className="text-sm text-gray-600">people</span>
            </div>
          </Field>
          <Field label="Budget (total)">
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">£</span>
              <input
                inputMode="decimal"
                className={`${input} max-w-32 text-right font-semibold`}
                value={budgetText}
                onChange={(ev) => {
                  setBudgetTouched(true);
                  setBudgetText(ev.target.value.replace(/[^\d.]/g, "").slice(0, 8));
                }}
              />
              {perHead != null && !Number.isNaN(perHead) && (
                <span className="text-sm text-gray-600">= {formatGbp(perHead)} a head</span>
              )}
            </div>
          </Field>
        </div>
        <p className="text-xs text-gray-500">
          Past Leeds FNDs for 120–125 people ran at about £5.10–£5.80 a head.
          {!budgetTouched && ` The budget follows the headcount at ${formatGbp(perHeadDefault)} a head until you change it.`}
        </p>
      </Card>

      <Card title="Kashrut">
        <Field label="This meal is">
          <Segmented
            value={e.kashrut}
            options={(["meat", "milk", "parev"] as Kashrut[]).map((k) => ({
              value: k,
              label: KASHRUT_LABEL[k],
            }))}
            onChange={(kashrut) => set({ kashrut })}
          />
          <p className="mt-1 text-xs text-gray-500">{KASHRUT_HELP[e.kashrut]}</p>
        </Field>
      </Card>

      <DietCard
        counts={e.dietCounts}
        attendance={e.expectedAttendance}
        onChange={(dietCounts) => set({ dietCounts })}
      />

      <Card title="Notes">
        <Field label="Anything else to remember" hint="Optional. Never write names here.">
          <textarea
            rows={2}
            className={input}
            value={e.allergyNotes}
            maxLength={500}
            onChange={(ev) => set({ allergyNotes: ev.target.value })}
          />
        </Field>
      </Card>

      {state.error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{state.error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
        >
          {saving ? "Saving…" : initial.id ? "Save changes" : "Create and build the menu"}
        </button>
        <Link
          href={initial.id ? `/events/${initial.id}` : "/events"}
          className="text-sm text-gray-600 hover:underline"
        >
          Cancel
        </Link>
        {initial.id && <DeleteButton id={initial.id} />}
      </div>
    </form>
  );
}

// How many people need a vegetarian, vegan, gluten-free or allergy-free option.
// The menu planner then sizes alternatives to these numbers.
function DietCard({
  counts,
  attendance,
  onChange,
}: {
  counts: DietCounts;
  attendance: number;
  onChange: (c: DietCounts) => void;
}) {
  const allergens = counts.allergens ?? {};
  const other = counts.other ?? [];
  const unused = ALLERGENS.filter((a) => !(a.code in allergens) && a.code !== "gluten");
  const total = totalWithNeeds(counts);

  const num = (v: string) => parseInt(v.replace(/\D/g, "").slice(0, 4), 10) || 0;
  const small = "w-20 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-right text-sm shadow-sm focus:border-blue-600 focus:outline-none";

  return (
    <Card title="Dietary needs">
      <p className="-mt-2 text-sm text-gray-600">
        How many people need each option. Count each person once, in their strictest group (a vegan
        goes under vegan only). Leave at 0 if none.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {(
          [
            ["vegetarian", "Vegetarian"],
            ["vegan", "Vegan"],
            ["gluten_free", "Gluten free"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center justify-between gap-2 rounded-md bg-gray-50 px-3 py-2">
            <span className="text-sm font-medium">{label}</span>
            <input
              inputMode="numeric"
              className={small}
              value={counts[key] || ""}
              placeholder="0"
              onChange={(ev) => onChange({ ...counts, [key]: num(ev.target.value) })}
            />
          </label>
        ))}
      </div>

      <div>
        <div className="mb-1 text-sm font-medium text-gray-800">Allergies</div>
        {Object.keys(allergens).length > 0 && (
          <div className="mb-2 grid gap-2 sm:grid-cols-2">
            {Object.entries(allergens).map(([code, n]) => (
              <div key={code} className="flex items-center justify-between gap-2 rounded-md bg-gray-50 px-3 py-2">
                <span className="text-sm">
                  No {ALLERGENS.find((a) => a.code === code)?.label.toLowerCase() ?? code}
                </span>
                <span className="flex items-center gap-2">
                  <input
                    inputMode="numeric"
                    aria-label="People"
                    className={small}
                    value={n || ""}
                    placeholder="0"
                    onChange={(ev) =>
                      onChange({ ...counts, allergens: { ...allergens, [code]: num(ev.target.value) } })
                    }
                  />
                  <button
                    type="button"
                    aria-label="Remove"
                    className="text-gray-400 hover:text-red-700"
                    onClick={() => {
                      const rest = { ...allergens };
                      delete rest[code];
                      onChange({ ...counts, allergens: rest });
                    }}
                  >
                    ✕
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
        <select
          value=""
          onChange={(ev) =>
            ev.target.value && onChange({ ...counts, allergens: { ...allergens, [ev.target.value]: 1 } })
          }
          className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm"
        >
          <option value="">+ Add an allergy (nuts, sesame, eggs…)</option>
          {unused.map((a) => (
            <option key={a.code} value={a.code}>
              {a.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="mb-1 text-sm font-medium text-gray-800">Other needs</div>
        <p className="mb-2 text-xs text-gray-500">
          Anything recipes don&apos;t track, like kiwi or pineapple. These show as reminders on the menu.
        </p>
        {other.map((o, i) => (
          <div key={i} className="mb-2 flex items-center gap-2">
            <input
              className={`${input} max-w-60`}
              placeholder="e.g. kiwi"
              value={o.label}
              maxLength={40}
              onChange={(ev) =>
                onChange({ ...counts, other: other.map((x, j) => (j === i ? { ...x, label: ev.target.value } : x)) })
              }
            />
            <input
              inputMode="numeric"
              aria-label="People"
              className={small}
              value={o.count || ""}
              placeholder="0"
              onChange={(ev) =>
                onChange({
                  ...counts,
                  other: other.map((x, j) => (j === i ? { ...x, count: num(ev.target.value) } : x)),
                })
              }
            />
            <span className="text-sm text-gray-600">people</span>
            <button
              type="button"
              aria-label="Remove"
              className="text-gray-400 hover:text-red-700"
              onClick={() => onChange({ ...counts, other: other.filter((_, j) => j !== i) })}
            >
              ✕
            </button>
          </div>
        ))}
        <button
          type="button"
          className="text-sm font-medium text-blue-700 hover:underline"
          onClick={() => onChange({ ...counts, other: [...other, { label: "", count: 1 }] })}
        >
          + Add another need
        </button>
      </div>

      {total > 0 && (
        <p className={`text-sm ${total > attendance ? "text-red-700" : "text-gray-600"}`}>
          {total} of {attendance || 0} people have a dietary need
          {total > attendance && ", which is more than are coming"}.
        </p>
      )}
    </Card>
  );
}

// Two clicks to delete, so a slip of the finger doesn't lose an event.
function DeleteButton({ id }: { id: string }) {
  const [armed, setArmed] = useState(false);
  const [state, action, pending] = useActionState(deleteEvent, {});
  return (
    <div className="ml-auto flex items-center gap-2 text-sm">
      {state.error && <span className="text-red-700">{state.error}</span>}
      {armed ? (
        <>
          <span>Delete this event and its menu?</span>
          <button
            type="submit"
            formAction={action}
            name="id"
            value={id}
            disabled={pending}
            formNoValidate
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
          Delete event
        </button>
      )}
    </div>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-lg bg-gray-100 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
            value === o.value ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-sm font-medium text-gray-800">{label}</div>
      {children}
      {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
