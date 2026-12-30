import Link from "next/link";
import { Suspense } from "react";
import { EventList } from "@/components/EventList";
import { Icon, type IconName } from "@/components/Icons";
import { Loading } from "@/components/Loading";
import { formatGbp } from "@/lib/costing";
import { getUserAndJsocs } from "@/lib/data";
import { getEventSummaries, type EventSummary } from "@/lib/eventSummaries";
import { eventTitle, formatEventDate, todayIso } from "@/lib/events";
import { daysBetween } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

// The signed-in home page. It opens on the next event and the three jobs that
// get it ready, because that's what a cook nearly always came to do.
// Pages that read the login cookie render per request, so they stream inside <Suspense>.
export default function DashboardPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const supabase = await createClient();
  // Your memberships (or, for UJS admins, every JSoc).
  const [{ user, jsocs, isGuest }, { events, error }] = await Promise.all([
    getUserAndJsocs(supabase),
    getEventSummaries(supabase),
  ]);

  if (jsocs.length === 0)
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <h1 className="text-2xl font-semibold">Welcome to UJ-Cook</h1>
        <p className="mt-2 max-w-prose text-gray-600">
          {isGuest
            ? "Pick your JSoc to see its events and recipes."
            : `You're signed in as ${user?.email}, but not part of a JSoc yet. Ask UJS or your JSoc admin to add you.`}
        </p>
        {isGuest && (
          <Link href="/" className="btn btn-primary mt-5">
            Pick your JSoc
          </Link>
        )}
      </main>
    );

  const today = todayIso();
  const [next, ...later] = events.filter((e) => e.event_date >= today);
  const jsocName = jsocs.length > 1 ? new Map(jsocs.map((j) => [j.id, j.name])) : undefined;
  const canCreate = jsocs.some((j) => j.role !== "viewer");

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="sr-only">Home</h1>
      {error && (
        <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          Couldn&apos;t load events: {error.message}
        </p>
      )}

      {next ? (
        <NextEvent
          event={next}
          days={daysBetween(today, next.event_date)}
          jsoc={jsocName?.get(next.jsoc_id)}
        />
      ) : (
        <section className="rounded-2xl bg-brand-900 p-6 text-white sm:p-8">
          <h2 className="text-2xl font-semibold sm:text-3xl">Nothing planned yet</h2>
          <p className="mt-2 max-w-prose text-brand-100">
            {canCreate
              ? "Set the date and how many are coming. UJ-Cook works out the quantities, cost and shopping list from the dishes you pick."
              : "When a cook plans an event, it will show up here."}
          </p>
          {canCreate && (
            <Link href="/events/new" className="btn mt-5 bg-white text-brand-900 hover:bg-brand-50">
              Plan an event
            </Link>
          )}
        </section>
      )}

      {/* The next event already has everything about itself above. */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {canCreate && next && (
          <Shortcut
            href="/events/new"
            icon="plus"
            title="New event"
            text="An FND, Shabbat lunch or other meal"
          />
        )}
        <Shortcut href="/recipes" icon="book" title="Recipe book" text="Yours, and ones other JSocs share" />
        {canCreate && (
          <Shortcut
            href="/recipes/new"
            icon="edit"
            title="Add a recipe"
            text="Write it once, scale it to any number"
          />
        )}
      </div>

      <EventList title="After that" events={later.slice(0, 4)} jsocName={jsocName} />
      {later.length > 4 && (
        <Link href="/events" className="link mt-3 inline-block text-sm">
          See all events
        </Link>
      )}

      {isGuest && (
        <p className="mt-8 max-w-prose text-sm text-gray-500">
          You&apos;re using the demo as {user?.email}. You can add recipes, and edit or delete the ones you
          added.
        </p>
      )}
    </main>
  );
}

function NextEvent({ event: e, days, jsoc }: { event: EventSummary; days: number; jsoc?: string }) {
  const when = days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`;
  const over = e.budgetPerHead != null && e.perHead > e.budgetPerHead;
  return (
    <section className="overflow-hidden rounded-2xl bg-brand-900 text-white">
      <div className="p-5 sm:p-8">
        <p className="font-medium text-gold">{when}</p>
        <h2 className="mt-1 text-2xl font-semibold sm:text-4xl">
          <Link href={`/events/${e.id}`} className="hover:underline">
            {eventTitle(e)}
          </Link>
        </h2>
        <p className="mt-2 text-brand-100">
          {[
            `${formatEventDate(e.event_date)}${e.serve_time ? ` at ${e.serve_time.slice(0, 5)}` : ""}`,
            `${e.expected_attendance} people`,
            e.location,
            jsoc,
          ]
            .filter(Boolean)
            .join(", ")}
        </p>
      </div>
      <div className="grid gap-px bg-white/15 sm:grid-cols-3">
        <Job
          href={`/events/${e.id}`}
          icon="menu"
          title="Menu"
          text={
            e.dishes === 0
              ? "Pick the dishes"
              : `${e.dishes} ${e.dishes === 1 ? "dish" : "dishes"}, ${formatGbp(e.perHead)} a head`
          }
          note={
            over && e.dishes > 0 ? `${formatGbp(e.perHead - e.budgetPerHead!)} a head over budget` : undefined
          }
        />
        <Job
          href={`/events/${e.id}/shopping`}
          icon="cart"
          title="Shopping"
          text={
            e.dishes === 0
              ? "Fills in from the menu"
              : e.itemsTicked === 0
                ? "List ready, nothing ticked off"
                : `${e.itemsTicked} ${e.itemsTicked === 1 ? "item" : "items"} ticked off`
          }
        />
        <Job
          href={`/events/${e.id}/schedule`}
          icon="clock"
          title="Cooking"
          text={
            e.tasks === 0
              ? "No schedule yet"
              : `${e.tasksDone} of ${e.tasks} ${e.tasks === 1 ? "task" : "tasks"} done`
          }
        />
      </div>
    </section>
  );
}

function Job({
  href,
  icon,
  title,
  text,
  note,
}: {
  href: string;
  icon: IconName;
  title: string;
  text: string;
  note?: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-4 bg-brand-900 px-5 py-4 hover:bg-brand-950 sm:px-8 sm:py-5"
    >
      <Icon name={icon} className="h-6 w-6 text-brand-200" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-brand-100">{text}</span>
        {note && <span className="block text-sm text-gold">{note}</span>}
      </span>
      <Icon name="right" className="h-5 w-5 text-brand-300" />
    </Link>
  );
}

function Shortcut({
  href,
  icon,
  title,
  text,
}: {
  href: string;
  icon: IconName;
  title: string;
  text: string;
}) {
  return (
    <Link href={href} className="card flex items-center gap-4 p-4 hover:border-gray-400">
      <span className="rounded-lg bg-brand-50 p-2 text-brand-700">
        <Icon name={icon} />
      </span>
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-gray-600">{text}</span>
      </span>
    </Link>
  );
}
