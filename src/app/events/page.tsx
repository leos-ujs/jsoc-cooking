import Link from "next/link";
import { Suspense } from "react";
import { EventList } from "@/components/EventList";
import { Icon } from "@/components/Icons";
import { Loading } from "@/components/Loading";
import { createClient } from "@/lib/supabase/server";
import { getUserAndJsocs } from "@/lib/data";
import { getEventSummaries } from "@/lib/eventSummaries";
import { todayIso } from "@/lib/events";

// All events for your JSocs, upcoming first, each with its estimated cost per head.
export default function EventsPage() {
  return (
    <Suspense fallback={<Loading label="Loading events…" />}>
      <Events />
    </Suspense>
  );
}

async function Events() {
  const supabase = await createClient();
  const [{ jsocs }, { events, error }] = await Promise.all([
    getUserAndJsocs(supabase),
    getEventSummaries(supabase),
  ]);

  const canCreate = jsocs.some((j) => j.role !== "viewer");
  const jsocName = jsocs.length > 1 ? new Map(jsocs.map((j) => [j.id, j.name])) : undefined;
  const today = todayIso();
  const upcoming = events.filter((e) => e.event_date >= today);
  const past = events.filter((e) => e.event_date < today).reverse();

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold sm:text-3xl">Events</h1>
        {canCreate && events.length > 0 && (
          <Link href="/events/new" className="btn btn-primary">
            <Icon name="plus" className="h-4 w-4" />
            New event
          </Link>
        )}
      </div>

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          Couldn&apos;t load events: {error.message}
        </p>
      )}

      {jsocs.length === 0 ? (
        <p className="mt-8 text-gray-600">
          You&apos;re not part of a JSoc yet. Ask UJS or your JSoc admin to add you.
        </p>
      ) : events.length === 0 ? (
        <div className="card mt-6 p-8 text-center">
          <p className="text-lg font-semibold">No events yet</p>
          <p className="mx-auto mt-1 max-w-sm text-gray-600">
            {canCreate
              ? "Create your next FND or Shabbat lunch to start building the menu."
              : "When a cook plans an event, it will show up here."}
          </p>
          {canCreate && (
            <Link href="/events/new" className="btn btn-primary mt-5">
              Plan an event
            </Link>
          )}
        </div>
      ) : (
        <>
          <EventList title="Coming up" events={upcoming} jsocName={jsocName} />
          <EventList title="Past" events={past} jsocName={jsocName} />
        </>
      )}
    </main>
  );
}
