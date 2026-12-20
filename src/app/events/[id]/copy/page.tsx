import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { canEdit, getUserAndJsocs } from "@/lib/data";
import { eventTitle, formatEventDate, type EventRow } from "@/lib/events";
import { addDays } from "@/lib/schedule";
import { CopyPlanForm } from "./CopyPlanForm";

// Copy a whole event plan (menu, extras, shopping list changes, to-dos and the
// cooking schedule) to a new date.
export default function CopyEventPage({ params }: PageProps<"/events/[id]/copy">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl px-4 py-6 sm:p-6 text-gray-600">Loading…</main>}>
      <CopyEvent params={params} />
    </Suspense>
  );
}

async function CopyEvent({ params }: { params: PageProps<"/events/[id]/copy">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ jsocs }, { data }] = await Promise.all([
    getUserAndJsocs(supabase),
    supabase
      .from("event")
      .select(
        `id, jsoc_id, type, title, event_date, expected_attendance,
         menu_item ( count ), event_extra ( count ), shopping_item ( count ), event_todo ( count ),
         schedule_task ( count ), schedule_day ( count )`,
      )
      .eq("id", id)
      .maybeSingle(),
  ]);
  if (!data) notFound();
  const e = data as unknown as Pick<EventRow, "id" | "jsoc_id" | "type" | "title" | "event_date" | "expected_attendance"> &
    Record<"menu_item" | "event_extra" | "shopping_item" | "event_todo" | "schedule_task" | "schedule_day", { count: number }[]>;
  const n = (k: keyof typeof e) => (e[k] as { count: number }[])[0]?.count ?? 0;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <Link href={`/events/${e.id}`} className="text-sm text-blue-700 hover:underline">
        ← {eventTitle(e)}
      </Link>
      <h1 className="mb-1 mt-3 text-2xl font-semibold">Copy this event plan</h1>
      <p className="mb-6 text-sm text-gray-600">
        Start a new event from {eventTitle(e)} on {formatEventDate(e.event_date)}. Anything dated (cooking days, to-dos)
        moves with the new date.
      </p>
      {!canEdit(jsocs, e.jsoc_id) ? (
        <p className="text-gray-600">Only cooks and admins can copy events.</p>
      ) : (
        <CopyPlanForm
          sourceId={e.id}
          defaultDate={addDays(e.event_date, 7)}
          defaultTitle={e.title ?? ""}
          defaultAttendance={e.expected_attendance}
          counts={{
            menu: n("menu_item"),
            extras: n("event_extra"),
            shopping: n("shopping_item"),
            todos: n("event_todo"),
            schedule: n("schedule_task"),
            days: n("schedule_day"),
          }}
        />
      )}
    </main>
  );
}
