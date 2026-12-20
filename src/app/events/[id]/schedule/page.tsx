import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { canEdit, getUserAndJsocs } from "@/lib/data";
import { EVENT_COLUMNS, eventTitle, formatEventDate, type EventRow } from "@/lib/events";
import { addDays, daysBetween, weekStart, type BusyTask, type CookDay, type Helper, type Task } from "@/lib/schedule";
import { ScheduleBoard, type Dish, type OtherEvent, type PastEvent } from "./ScheduleBoard";

// The cooking schedule and staff rota for one event.
export default function SchedulePage({ params }: PageProps<"/events/[id]/schedule">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-7xl px-4 py-6 sm:p-6 text-gray-600">Loading…</main>}>
      <Schedule params={params} />
    </Suspense>
  );
}

type TaskRow = {
  id: string;
  day: string | null;
  start_time: string | null;
  duration_minutes: number;
  label: string;
  menu_item_id: string | null;
  recipe_id: string | null;
  helpers_needed: number;
  assignees: string[];
  is_done: boolean;
  is_auto: boolean;
  position: number;
};
const TASK_COLUMNS =
  "id, day, start_time, duration_minutes, label, menu_item_id, recipe_id, helpers_needed, assignees, is_done, is_auto, position";

const toTask = (t: TaskRow): Task => ({
  id: t.id,
  day: t.day!,
  start: t.start_time!.slice(0, 5),
  duration: t.duration_minutes,
  label: t.label,
  menuItemId: t.menu_item_id,
  recipeId: t.recipe_id,
  helpersNeeded: t.helpers_needed,
  assignees: t.assignees ?? [],
  done: t.is_done,
  auto: t.is_auto,
});
const toDay = (d: { id: string; day: string; starts: string; ends: string }): CookDay => ({
  id: d.id,
  day: d.day,
  starts: d.starts.slice(0, 5),
  ends: d.ends.slice(0, 5),
});

async function Schedule({ params }: { params: PageProps<"/events/[id]/schedule">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ jsocs }, { data }] = await Promise.all([
    getUserAndJsocs(supabase),
    supabase
      .from("event")
      .select(
        `${EVENT_COLUMNS}, shabbat_starts,
        menu_item ( id, recipe_id, course, servings_override, position,
          recipe:recipe_id ( title, prep_minutes, cook_minutes, rest_minutes,
            recipe_step ( position, instruction, day_offset, minutes, helpers_needed ) ) ),
        schedule_day ( id, day, starts, ends ),
        schedule_task ( ${TASK_COLUMNS} ),
        event_helper ( id, name, unavailable, position )`,
      )
      .eq("id", id)
      .maybeSingle(),
  ]);
  if (!data) notFound();

  const e = data as unknown as EventRow & {
    shabbat_starts: string | null;
    menu_item: {
      id: string;
      recipe_id: string;
      course: string | null;
      servings_override: number | null;
      position: number;
      recipe: {
        title: string;
        prep_minutes: number;
        cook_minutes: number;
        rest_minutes: number;
        recipe_step: { position: number; instruction: string; day_offset: number; minutes: number | null; helpers_needed: number }[];
      } | null;
    }[];
    schedule_day: { id: string; day: string; starts: string; ends: string }[];
    schedule_task: TaskRow[];
    event_helper: { id: string; name: string; unavailable: string[]; position: number }[];
  };

  const dishes: Dish[] = e.menu_item
    .sort((a, b) => a.position - b.position)
    .map((m) => ({
      menuItemId: m.id,
      recipeId: m.recipe_id,
      title: m.recipe?.title ?? "Dish",
      course: m.course,
      headcount: m.servings_override ?? e.expected_attendance,
      prepMinutes: m.recipe?.prep_minutes ?? 0,
      cookMinutes: m.recipe?.cook_minutes ?? 0,
      restMinutes: m.recipe?.rest_minutes ?? 0,
      steps: (m.recipe?.recipe_step ?? [])
        .sort((a, b) => a.position - b.position)
        .map((s) => ({
          instruction: s.instruction,
          dayOffset: s.day_offset,
          minutes: s.minutes,
          helpersNeeded: s.helpers_needed,
        })),
    }));
  const days = e.schedule_day.map(toDay).sort((a, b) => a.day.localeCompare(b.day));
  const tasks = e.schedule_task
    .filter((t) => t.day && t.start_time)
    .sort((a, b) => a.position - b.position)
    .map(toTask);
  const helpers: Helper[] = e.event_helper
    .sort((a, b) => a.position - b.position)
    .map((h) => ({ id: h.id, name: h.name, unavailable: h.unavailable ?? [] }));

  // Other events of the same JSoc cooked in the same week, or on the same
  // days, so their schedules can be shown alongside this one.
  const { data: nearby } = await supabase
    .from("event")
    .select(`id, title, type, event_date, schedule_day ( id, day, starts, ends ), schedule_task ( ${TASK_COLUMNS} )`)
    .eq("jsoc_id", e.jsoc_id)
    .neq("id", e.id)
    .gte("event_date", addDays(e.event_date, -8))
    .lte("event_date", addDays(e.event_date, 8));
  const ourDays = new Set(days.map((d) => d.day));
  const week = weekStart(e.event_date);
  const others: OtherEvent[] = (
    (nearby ?? []) as unknown as (Pick<EventRow, "id" | "title" | "type" | "event_date"> & {
      schedule_day: { id: string; day: string; starts: string; ends: string }[];
      schedule_task: TaskRow[];
    })[]
  )
    .filter(
      (o) =>
        weekStart(o.event_date) === week ||
        o.schedule_day.some((d) => ourDays.has(d.day)) ||
        Math.abs(daysBetween(o.event_date, e.event_date)) <= 3,
    )
    .map((o) => {
      const title = eventTitle(o);
      return {
        id: o.id,
        title,
        date: o.event_date,
        days: o.schedule_day.map(toDay),
        tasks: o.schedule_task
          .filter((t) => t.day && t.start_time)
          .map((t): BusyTask => {
            const x = toTask(t);
            return { eventTitle: title, day: x.day, start: x.start, duration: x.duration, label: x.label, helpersNeeded: x.helpersNeeded, assignees: x.assignees };
          }),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  // Earlier (and later) events of this JSoc with a schedule to copy from.
  const { data: copyable } = await supabase
    .from("event")
    .select("id, title, type, event_date, schedule_task ( count )")
    .eq("jsoc_id", e.jsoc_id)
    .neq("id", e.id)
    .order("event_date", { ascending: false })
    .limit(60);
  const past: PastEvent[] = (
    (copyable ?? []) as unknown as (Pick<EventRow, "id" | "title" | "type" | "event_date"> & {
      schedule_task: { count: number }[];
    })[]
  )
    .map((p) => ({ id: p.id, title: eventTitle(p), date: p.event_date, taskCount: p.schedule_task[0]?.count ?? 0 }))
    .filter((p) => p.taskCount > 0)
    // Most recent earlier event first, then any later ones.
    .sort((a, b) => Number(a.date > e.event_date) - Number(b.date > e.event_date));

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <Link href={`/events/${e.id}`} className="text-sm text-blue-700 hover:underline">
        ← {eventTitle(e)}
      </Link>
      <h1 className="mt-3 text-3xl font-semibold">Cooking schedule</h1>
      <p className="mt-1 text-sm text-gray-600">
        {eventTitle(e)}, {formatEventDate(e.event_date)}
        {e.serve_time && `, serving at ${e.serve_time.slice(0, 5)}`} · {e.expected_attendance} people
      </p>

      <ScheduleBoard
        event={{
          id: e.id,
          date: e.event_date,
          serveTime: e.serve_time ? e.serve_time.slice(0, 5) : null,
          shabbatStarts: e.shabbat_starts ? e.shabbat_starts.slice(0, 5) : null,
          attendance: e.expected_attendance,
        }}
        dishes={dishes}
        days={days}
        tasks={tasks}
        helpers={helpers}
        others={others}
        past={past}
        editable={canEdit(jsocs, e.jsoc_id)}
      />
    </main>
  );
}
