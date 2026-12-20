import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { canEdit, getUserAndJsocs } from "@/lib/data";
import { DEFAULT_BUDGET_PER_HEAD, EVENT_COLUMNS, type EventRow } from "@/lib/events";
import { parseDietCounts } from "@/lib/diets";
import { EventForm } from "../../EventForm";

// Change an event's date, numbers, kashrut or location.
export default function EditEventPage({ params, searchParams }: PageProps<"/events/[id]/edit">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl px-4 py-6 sm:p-6 text-gray-600">Loading…</main>}>
      <EditEvent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditEvent({
  params,
  searchParams,
}: {
  params: PageProps<"/events/[id]/edit">["params"];
  searchParams: PageProps<"/events/[id]/edit">["searchParams"];
}) {
  const { id } = await params;
  const { copied } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ jsocs }, { data }] = await Promise.all([
    getUserAndJsocs(supabase),
    supabase.from("event").select(EVENT_COLUMNS).eq("id", id).maybeSingle(),
  ]);
  if (!data) notFound();
  const e = data as unknown as EventRow;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <Link href={`/events/${id}`} className="text-sm text-blue-700 hover:underline">
        ← Back to the menu
      </Link>
      <h1 className="mb-6 mt-3 text-2xl font-semibold">Edit event</h1>
      {copied && (
        <p className="mb-4 rounded-md bg-green-50 p-3 text-sm text-green-900">
          Copied with its menu, one week later. Check the date and headcount, then save.
        </p>
      )}
      {!canEdit(jsocs, e.jsoc_id) ? (
        <p className="text-gray-600">Only cooks and admins of this JSoc can edit its events.</p>
      ) : (
        <EventForm
          jsocs={[]}
          budgetPerHead={DEFAULT_BUDGET_PER_HEAD}
          initial={{
            id: e.id,
            jsocId: e.jsoc_id,
            type: e.type,
            title: e.title ?? "",
            eventDate: e.event_date,
            serveTime: e.serve_time?.slice(0, 5) ?? "",
            expectedAttendance: e.expected_attendance,
            budgetGbp: e.budget_gbp == null ? null : Number(e.budget_gbp),
            kashrut: e.kashrut,
            location: e.location ?? "",
            allergyNotes: e.allergy_notes ?? "",
            dietCounts: parseDietCounts(e.diet_counts),
          }}
        />
      )}
    </main>
  );
}
