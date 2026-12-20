import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getUserAndJsocs } from "@/lib/data";
import { DEFAULT_BUDGET_PER_HEAD, todayIso } from "@/lib/events";
import { DEFAULT_HEADCOUNT } from "@/lib/recipes";
import { EventForm } from "../EventForm";

// Plan a new FND or Shabbat lunch (cooks and admins only).
export default function NewEventPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl px-4 py-6 sm:p-6 text-gray-600">Loading…</main>}>
      <NewEvent />
    </Suspense>
  );
}

// The coming Friday (or today, if it's Friday): most events are FNDs.
function nextFriday() {
  const [y, m, d] = todayIso().split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + ((5 - date.getUTCDay() + 7) % 7));
  return date.toISOString().slice(0, 10);
}

async function NewEvent() {
  const supabase = await createClient();
  const { jsocs } = await getUserAndJsocs(supabase);
  const editable = jsocs.filter((j) => j.role !== "viewer");

  const { data: defaults } = await supabase
    .from("jsoc")
    .select("id, default_budget_per_head")
    .in("id", editable.map((j) => j.id));
  const perHead = new Map(
    (defaults ?? []).map((d) => [d.id, Number(d.default_budget_per_head) || DEFAULT_BUDGET_PER_HEAD]),
  );
  const options = editable.map((j) => ({
    id: j.id,
    name: j.name,
    budgetPerHead: perHead.get(j.id) ?? DEFAULT_BUDGET_PER_HEAD,
  }));

  const first = editable[0];
  const people = first?.typical_attendance ?? DEFAULT_HEADCOUNT;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <Link href="/events" className="text-sm text-blue-700 hover:underline">
        ← All events
      </Link>
      <h1 className="mb-6 mt-3 text-2xl font-semibold">New event</h1>
      {!first ? (
        <p className="text-gray-600">
          Only cooks and admins can plan events. Ask your JSoc admin to make you a cook.
        </p>
      ) : (
        <EventForm
          jsocs={options}
          budgetPerHead={options[0].budgetPerHead}
          initial={{
            jsocId: first.id,
            type: "fnd",
            title: "",
            eventDate: nextFriday(),
            serveTime: "",
            expectedAttendance: people,
            budgetGbp: Math.round(people * options[0].budgetPerHead),
            kashrut: "meat",
            location: "",
            allergyNotes: "",
            dietCounts: {},
          }}
        />
      )}
    </main>
  );
}
