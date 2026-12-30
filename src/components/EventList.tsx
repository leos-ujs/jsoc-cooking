import Link from "next/link";
import { formatGbp } from "@/lib/costing";
import type { EventSummary } from "@/lib/eventSummaries";
import { eventTitle } from "@/lib/events";
import { Icon } from "./Icons";
import { KashrutTag } from "./Tags";

// Events as rows, each led by its date like a page of a calendar.
export function EventList({
  title,
  events,
  jsocName,
}: {
  title: string;
  events: EventSummary[];
  jsocName?: Map<string, string>; // pass it when events from several JSocs are mixed
}) {
  if (events.length === 0) return null;
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="card mt-3 divide-y divide-gray-100 overflow-hidden">
        {events.map((e) => {
          const over = e.budgetPerHead != null && e.perHead > e.budgetPerHead;
          return (
            <li key={e.id}>
              <Link href={`/events/${e.id}`} className="flex items-center gap-4 p-4 hover:bg-gray-50">
                <DateBlock iso={e.event_date} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold">{eventTitle(e)}</span>
                    <KashrutTag kashrut={e.kashrut} />
                  </div>
                  <p className="mt-0.5 text-sm text-gray-600">
                    {[`${e.expected_attendance} people`, e.location, jsocName?.get(e.jsoc_id)]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  <p className="mt-0.5 text-sm">
                    {e.dishes === 0 ? (
                      <span className="text-gray-500">No menu yet</span>
                    ) : (
                      <>
                        <span className={over ? "font-medium text-red-700" : "font-medium"}>
                          {formatGbp(e.perHead)} a head
                        </span>
                        {e.budgetPerHead != null && (
                          <span className="text-gray-500"> (budget {formatGbp(e.budgetPerHead)})</span>
                        )}
                      </>
                    )}
                  </p>
                </div>
                <Icon name="right" className="h-5 w-5 text-gray-400" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function DateBlock({ iso }: { iso: string }) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const part = (o: Intl.DateTimeFormatOptions) => date.toLocaleDateString("en-GB", o);
  return (
    <time
      dateTime={iso}
      className="flex w-14 shrink-0 flex-col items-center rounded-lg bg-gray-50 py-2 text-xs text-gray-600"
    >
      {part({ weekday: "short" })}
      <span className="text-xl font-semibold leading-tight text-gray-900">{d}</span>
      {part({ month: "short" })}
    </time>
  );
}
