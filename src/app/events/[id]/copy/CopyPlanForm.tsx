"use client";

import { useActionState } from "react";
import { copyEventPlan } from "../../actions";

const input =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600";

export function CopyPlanForm({
  sourceId,
  defaultDate,
  defaultTitle,
  defaultAttendance,
  counts,
}: {
  sourceId: string;
  defaultDate: string;
  defaultTitle: string;
  defaultAttendance: number;
  counts: { menu: number; extras: number; shopping: number; todos: number; schedule: number; days: number };
}) {
  const [state, action, copying] = useActionState(copyEventPlan, {});
  const parts = [
    { value: "menu", label: "Menu", detail: `${counts.menu} dishes` },
    { value: "extras", label: "Drinks, challah and other extras", detail: `${counts.extras} items` },
    { value: "shopping", label: "Shopping list changes", detail: "shops picked and items added by hand; ticks are cleared" },
    { value: "todos", label: "To-dos", detail: `${counts.todos} to-dos, moved to the new date` },
    {
      value: "schedule",
      label: "Cooking schedule and helpers",
      detail: `${counts.days} cooking days, ${counts.schedule} tasks; needs the menu for dish tasks`,
    },
  ];
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="id" value={sourceId} />
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm font-medium">
          New date
          <input type="date" name="date" required defaultValue={defaultDate} className={`mt-1 ${input}`} />
        </label>
        <label className="block text-sm font-medium">
          People expected
          <input
            type="number"
            name="attendance"
            min={1}
            required
            defaultValue={defaultAttendance}
            className={`mt-1 ${input}`}
          />
        </label>
        <label className="block text-sm font-medium">
          Name <span className="font-normal text-gray-500">(optional)</span>
          <input name="title" defaultValue={defaultTitle} maxLength={120} className={`mt-1 ${input}`} />
        </label>
      </div>
      <fieldset>
        <legend className="text-sm font-medium">What to bring across</legend>
        <div className="mt-2 space-y-2">
          {parts.map((p) => (
            <label key={p.value} className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="parts" value={p.value} defaultChecked className="mt-0.5" />
              <span>
                {p.label} <span className="text-gray-500">· {p.detail}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-gray-500">
          The budget keeps the same amount per head if the number of people changes.
        </p>
      </fieldset>
      {state.error && (
        <p role="alert" className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-800">
          {state.error}
        </p>
      )}
      <button
        disabled={copying}
        className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
      >
        {copying ? "Copying…" : "Create the new event"}
      </button>
    </form>
  );
}
