import Link from "next/link";
import { BackLink } from "@/components/BackLink";
import { Icon, type IconName } from "@/components/Icons";
import { KashrutTag } from "@/components/Tags";
import { eventTitle, formatEventDate, type EventRow } from "@/lib/events";

const TABS: { key: Tab; path: string; label: string; icon: IconName }[] = [
  { key: "menu", path: "", label: "Menu", icon: "menu" },
  { key: "shopping", path: "/shopping", label: "Shopping", icon: "cart" },
  { key: "schedule", path: "/schedule", label: "Cooking", icon: "clock" },
];
type Tab = "menu" | "shopping" | "schedule";

// The top of an event's three pages: what the event is, and tabs to move
// between its menu, shopping list and cooking schedule.
export function EventHeader({
  event: e,
  current,
  editable,
  jsocName,
}: {
  event: EventRow;
  current: Tab;
  editable: boolean;
  jsocName?: string; // shown to people in more than one JSoc
}) {
  return (
    <header>
      <BackLink href="/events">All events</BackLink>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-2xl font-semibold sm:text-3xl">{eventTitle(e)}</h1>
            <KashrutTag kashrut={e.kashrut} />
          </div>
          <p className="mt-1 text-gray-600">
            {[
              `${formatEventDate(e.event_date)}${e.serve_time ? ` at ${e.serve_time.slice(0, 5)}` : ""}`,
              `${e.expected_attendance} people`,
              e.location,
              jsocName,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
          {e.allergy_notes && (
            <p className="mt-1 max-w-prose text-sm text-gray-600">
              Notes: <span className="font-medium text-gray-800">{e.allergy_notes}</span>
            </p>
          )}
        </div>
        {editable && (
          // On phones these sit on the menu tab only, so the list and schedule start higher up.
          <div className={`gap-2 sm:flex print:hidden ${current === "menu" ? "flex" : "hidden"}`}>
            <Link href={`/events/${e.id}/edit`} className="btn btn-secondary btn-sm">
              <Icon name="edit" className="h-4 w-4" />
              Edit details
            </Link>
            <Link href={`/events/${e.id}/copy`} className="btn btn-secondary btn-sm">
              <Icon name="copy" className="h-4 w-4" />
              Copy plan
            </Link>
          </div>
        )}
      </div>

      <nav aria-label="This event" className="mt-5 flex border-b border-gray-200 sm:gap-2 print:hidden">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/events/${e.id}${t.path}`}
            aria-current={t.key === current ? "page" : undefined}
            className={`-mb-px flex min-h-12 flex-1 items-center justify-center gap-2 border-b-[3px] text-sm font-medium sm:flex-none sm:px-4 ${
              t.key === current
                ? "border-brand-700 text-brand-800"
                : "border-transparent text-gray-600 hover:text-gray-900"
            }`}
          >
            <Icon name={t.icon} />
            {t.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
