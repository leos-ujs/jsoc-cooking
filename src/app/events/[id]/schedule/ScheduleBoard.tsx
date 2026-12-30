"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type DragEvent } from "react";
import { Icon } from "@/components/Icons";
import {
  SLOT_MINUTES,
  addDays,
  clashes,
  coversSlot,
  dayCutoff,
  daySlots,
  dishSteps,
  fromMin,
  optimise,
  prepHelpers,
  sameName,
  shortDay,
  slotKey,
  slotLoad,
  toMin,
  weekday,
  type BusyTask,
  type CookDay,
  type DishInput,
  type Helper,
  type OptimiseResult,
  type Task,
} from "@/lib/schedule";
import {
  addCookDay,
  addHelpers,
  addTask,
  applyPlan,
  copySchedule,
  deleteTask,
  removeCookDay,
  removeHelper,
  setCookDayHours,
  setHelperUnavailable,
  setShabbatStarts,
  tickTask,
  updateTask,
  type TaskPatch,
} from "./actions";

export type Dish = DishInput & { course: string | null };
export type OtherEvent = { id: string; title: string; date: string; days: CookDay[]; tasks: BusyTask[] };
export type PastEvent = { id: string; title: string; date: string; taskCount: number };

type EventInfo = {
  id: string;
  date: string;
  serveTime: string | null;
  shabbatStarts: string | null;
  attendance: number;
};

type Result = { error?: string };

// What's being dragged, or picked up with a tap on a phone.
type Carry = { kind: "dish"; menuItemId: string } | { kind: "task"; id: string } | { kind: "blank" };

// Every half hour from 06:00 to 23:30, for the day's hours.
const TIMES = Array.from({ length: 36 }, (_, i) => fromMin(360 + i * SLOT_MINUTES));
const DURATIONS = Array.from({ length: 16 }, (_, i) => (i + 1) * SLOT_MINUTES);

// One colour per dish, so its tasks are easy to follow down the day.
const COLOURS = [
  "border-l-orange-500 bg-orange-50",
  "border-l-sky-500 bg-sky-50",
  "border-l-emerald-500 bg-emerald-50",
  "border-l-fuchsia-500 bg-fuchsia-50",
  "border-l-amber-500 bg-amber-50",
  "border-l-indigo-500 bg-indigo-50",
  "border-l-rose-500 bg-rose-50",
  "border-l-teal-500 bg-teal-50",
];
const OTHER_COLOUR = "border-l-gray-400 bg-gray-50";

const formatDuration = (m: number) =>
  m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60} h`;

/**
 * The cooking schedule. Cooks pick the days they're cooking on, then drag
 * dishes from the menu into half-hour slots, add tasks beside them, say how
 * many people each needs and who's on it. Anyone in the JSoc can tick tasks
 * off on the day. The staff rota shows the same tasks by person.
 *
 * Changes show straight away and save in the background; if saving fails the
 * schedule goes back to what's saved and the error shows at the top.
 */
export function ScheduleBoard(props: {
  event: EventInfo;
  dishes: Dish[];
  days: CookDay[];
  tasks: Task[];
  helpers: Helper[];
  others: OtherEvent[];
  past: PastEvent[];
  editable: boolean;
}) {
  const { event, dishes, days, helpers, others, past, editable } = props;
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Local copy of the tasks, so moves and ticks show instantly. It's replaced
  // whenever the server sends a fresh list.
  const [savedTasks, setSavedTasks] = useState(props.tasks);
  const [tasks, setTasks] = useState(props.tasks);
  if (props.tasks !== savedTasks) {
    setSavedTasks(props.tasks);
    setTasks(props.tasks);
  }

  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const day =
    days.find((d) => d.day === selectedDay) ?? days.find((d) => d.day === event.date) ?? days[days.length - 1];
  const [view, setView] = useState<"plan" | "rota">("plan");
  const [panel, setPanel] = useState<"autofill" | "copy" | null>(null);
  const [carry, setCarry] = useState<Carry | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set()); // other events not shown

  const save = (action: () => Promise<Result>, rollback = true) =>
    startTransition(async () => {
      setError(null);
      const r = await action();
      if (r.error) {
        setError(r.error);
        if (rollback) setTasks(savedTasks);
      }
    });

  const dishIndex = useMemo(() => new Map(dishes.map((d, i) => [d.menuItemId, i])), [dishes]);
  const colourFor = (t: { menuItemId: string | null }) =>
    t.menuItemId != null && dishIndex.has(t.menuItemId)
      ? COLOURS[dishIndex.get(t.menuItemId)! % COLOURS.length]
      : "border-l-gray-700 bg-white";

  const shownOthers = others.filter((o) => !hidden.has(o.id));
  const busy = shownOthers.flatMap((o) => o.tasks);
  const allBusy = others.flatMap((o) => o.tasks); // clashes count whether or not shown
  const load = useMemo(() => slotLoad([...tasks, ...busy]), [tasks, busy]);
  const clash = useMemo(() => clashes([...tasks, ...allBusy]), [tasks, allBusy]);
  const isClash = (dayIso: string, minute: number, name: string) =>
    clash.has(`${slotKey(dayIso, minute)}|${name.trim().toLowerCase()}`);
  const freeIn = (k: string) => helpers.filter((h) => !h.unavailable.includes(k)).length;

  // ---- task changes ----
  const patchTask = (id: string, patch: TaskPatch) => {
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch, auto: false } : t)));
    save(() => updateTask(id, patch));
  };

  const place = (c: Carry, dayIso: string, minute: number) => {
    setCarry(null);
    if (!editable) return;
    const start = fromMin(minute);
    if (c.kind === "task") {
      const t = tasks.find((x) => x.id === c.id);
      if (!t || (t.day === dayIso && t.start === start)) return;
      patchTask(c.id, { day: dayIso, start });
      return;
    }
    const dish = c.kind === "dish" ? dishes.find((d) => d.menuItemId === c.menuItemId) : null;
    const steps = dish ? dishSteps(dish) : [];
    const input = {
      day: dayIso,
      start,
      duration: dish ? Math.min(480, steps.reduce((s, x) => s + x.duration, 0) || 60) : SLOT_MINUTES,
      label: dish ? dish.title : "New task",
      menuItemId: dish?.menuItemId ?? null,
      recipeId: dish?.recipeId ?? null,
      helpersNeeded: dish ? prepHelpers(dish.headcount) : 1,
      assignees: [],
    };
    const tempId = `new-${Date.now()}`;
    setTasks((ts) => [...ts, { ...input, id: tempId, done: false, auto: false }]);
    save(() => addTask(event.id, input));
  };

  const onDrop = (e: DragEvent, dayIso: string, minute: number) => {
    e.preventDefault();
    try {
      place(JSON.parse(e.dataTransfer.getData("application/json")) as Carry, dayIso, minute);
    } catch {
      /* something else was dropped */
    }
  };
  const dragProps = (c: Carry) =>
    editable
      ? {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.setData("application/json", JSON.stringify(c));
            e.dataTransfer.effectAllowed = c.kind === "task" ? "move" : "copy";
          },
        }
      : {};

  // ---- dish progress, worked out from ticks ----
  const dishProgress = (menuItemId: string) => {
    const mine = tasks.filter((t) => t.menuItemId === menuItemId);
    return { total: mine.length, done: mine.filter((t) => t.done).length };
  };

  return (
    <div className="mt-6">
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p className="mb-4 flex justify-between gap-3 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-900">
          {notice}
          <button onClick={() => setNotice(null)} className="text-green-800 hover:underline">
            OK
          </button>
        </p>
      )}

      <DayPicker
        event={event}
        days={days}
        others={others}
        current={day?.day ?? null}
        taskCount={(d) => tasks.filter((t) => t.day === d).length}
        editable={editable}
        onSelect={setSelectedDay}
        onAdd={(d) => {
          setSelectedDay(d);
          const friday = weekday(d) === 5;
          save(() => addCookDay(event.id, d, friday ? "09:00" : "17:00", friday ? "16:00" : "22:00"), false);
        }}
        onRemove={(d) => {
          setTasks((ts) => ts.filter((t) => t.day !== d.day));
          save(() => removeCookDay(event.id, d.id!, d.day));
        }}
        onHours={(d, starts, ends) => save(() => setCookDayHours(d.id!, starts, ends), false)}
        onShabbat={(t) => save(() => setShabbatStarts(event.id, t), false)}
      />

      {/* Toolbar */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl bg-gray-200/70 p-1 text-sm">
          {(["plan", "rota"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              aria-pressed={view === v}
              className={`min-h-9 rounded-lg px-3 font-medium ${view === v ? "bg-white shadow-sm" : "text-gray-600 hover:text-gray-900"}`}
            >
              {v === "plan" ? "Cooking plan" : "Staff rota"}
            </button>
          ))}
        </div>
        {editable && (
          <>
            <button
              onClick={() => setPanel(panel === "autofill" ? null : "autofill")}
              disabled={!days.length}
              className="btn btn-primary"
              title={days.length ? "" : "Pick a cooking day first"}
            >
              <Icon name="wand" className="h-4 w-4" />
              Autofill
            </button>
            <button onClick={() => setPanel(panel === "copy" ? null : "copy")} className="btn btn-secondary">
              Copy from another event
            </button>
          </>
        )}
        {others.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-sm text-gray-700 sm:ml-auto">
            <span className="text-gray-500">Same week:</span>
            {others.map((o) => (
              <label key={o.id} className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={!hidden.has(o.id)}
                  onChange={(e) =>
                    setHidden((h) => {
                      const n = new Set(h);
                      if (e.target.checked) n.delete(o.id);
                      else n.add(o.id);
                      return n;
                    })
                  }
                />
                <a href={`/events/${o.id}/schedule`} className="hover:underline">
                  {o.title}, {shortDay(o.date)}
                </a>
                <span className="text-gray-400">({o.tasks.length} tasks)</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {panel === "autofill" && (
        <AutofillPanel
          event={event}
          days={days}
          dishes={dishes}
          tasks={tasks}
          helpers={helpers}
          busy={allBusy}
          onClose={() => setPanel(null)}
          onApply={(r) => {
            setPanel(null);
            setNotice(
              `Autofill added ${r.add.length} task${r.add.length === 1 ? "" : "s"}` +
                (r.unplaced.length ? `. Couldn't fit: ${r.unplaced.join(", ")}` : "") +
                (r.peopleShort ? `. Still ${r.peopleShort} ${r.peopleShort === 1 ? "person" : "people"} short` : "") +
                ".",
            );
            save(() =>
              applyPlan(event.id, {
                remove: r.remove,
                add: r.add.map((t) => ({ ...t })),
                assign: r.assign,
              }),
            );
          }}
        />
      )}
      {panel === "copy" && (
        <CopyPanel
          past={past}
          hasTasks={tasks.length > 0}
          onClose={() => setPanel(null)}
          onCopy={(from, replace) =>
            startTransition(async () => {
              setError(null);
              const r = await copySchedule(event.id, from, replace);
              if (r.error) return setError(r.error);
              setPanel(null);
              setNotice(
                `Copied ${r.copied} task${r.copied === 1 ? "" : "s"}` +
                  (r.skipped ? `. ${r.skipped} were for dishes that aren't on this menu, so were left out` : "") +
                  ".",
              );
            })
          }
        />
      )}

      {carry && (
        <p className="sticky top-2 z-20 mt-4 flex items-center justify-between gap-3 rounded-md bg-brand-700 px-4 py-2 text-sm text-white shadow">
          Tap a time to place{" "}
          {carry.kind === "dish"
            ? dishes.find((d) => d.menuItemId === carry.menuItemId)?.title
            : carry.kind === "task"
              ? tasks.find((t) => t.id === carry.id)?.label
              : "a new task"}
          <button onClick={() => setCarry(null)} className="underline">
            Cancel
          </button>
        </p>
      )}

      {/* Laptops: the menu to drag from and the helpers sit beside the day.
          Phones: the menu is a strip above the day, and the helpers come after it. */}
      <div className="mt-4 grid gap-5 lg:grid-cols-[17rem_1fr] lg:grid-rows-[auto_1fr] lg:gap-6">
        <section className="card min-w-0 p-4">
          <h2 className="font-semibold">Menu</h2>
          <p className="mt-0.5 text-xs text-gray-500">
            {editable
              ? "Tap a dish, then tap a time. On a laptop you can drag it."
              : "Dishes and how far along they are."}
          </p>
          {dishes.length === 0 && (
            <p className="mt-3 text-sm text-gray-600">
              No dishes yet.{" "}
              <a href={`/events/${event.id}`} className="link">
                Plan the menu
              </a>{" "}
              first.
            </p>
          )}
          <ul className="scroll-row -mx-4 mt-3 flex gap-2 px-4 pb-1 lg:mx-0 lg:block lg:space-y-2 lg:overflow-visible lg:px-0">
            {dishes.map((d) => {
              const p = dishProgress(d.menuItemId);
              const finished = p.total > 0 && p.done === p.total;
              return (
                <li
                  key={d.menuItemId}
                  {...dragProps({ kind: "dish", menuItemId: d.menuItemId })}
                  onClick={() => editable && setCarry({ kind: "dish", menuItemId: d.menuItemId })}
                  className={`w-44 shrink-0 rounded-md border-l-4 px-3 py-2 text-sm lg:w-auto ${colourFor(d)} ${
                    editable ? "cursor-grab active:cursor-grabbing" : ""
                  } ${carry?.kind === "dish" && carry.menuItemId === d.menuItemId ? "ring-2 ring-brand-600" : ""}`}
                >
                  <div className="truncate font-medium lg:whitespace-normal">
                    {finished && "✓ "}
                    {d.title}
                  </div>
                  <div className="text-xs text-gray-600">
                    {p.total === 0
                      ? "Not scheduled"
                      : finished
                        ? "All done"
                        : `${p.done} of ${p.total} task${p.total === 1 ? "" : "s"} done`}
                  </div>
                </li>
              );
            })}
            {editable && (
              <li
                {...dragProps({ kind: "blank" })}
                onClick={() => setCarry({ kind: "blank" })}
                className="w-44 shrink-0 cursor-grab rounded-md border border-dashed border-gray-400 px-3 py-2 text-sm text-gray-700 lg:w-auto"
              >
                + Other task (set tables, wash up…)
              </li>
            )}
          </ul>
        </section>

        {/* The day */}
        <section className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {!day ? (
            <div className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-gray-600">
              Pick the days you&apos;re cooking on above to start the schedule.
            </div>
          ) : view === "plan" ? (
            <PlanView
              day={day}
              event={event}
              tasks={tasks}
              busy={busy}
              helpers={helpers}
              load={load}
              freeIn={freeIn}
              isClash={isClash}
              colourFor={colourFor}
              editable={editable}
              carry={carry}
              setCarry={setCarry}
              onDrop={onDrop}
              place={place}
              dragProps={dragProps}
              patchTask={patchTask}
              onTick={(t) => {
                setTasks((ts) => ts.map((x) => (x.id === t.id ? { ...x, done: !t.done } : x)));
                save(() => tickTask(t.id, !t.done));
              }}
              onDelete={(t) => {
                setTasks((ts) => ts.filter((x) => x.id !== t.id));
                save(() => deleteTask(t.id));
              }}
            />
          ) : (
            <RotaView
              day={day}
              event={event}
              tasks={tasks}
              busy={busy}
              helpers={helpers}
              load={load}
              isClash={isClash}
              colourFor={colourFor}
              editable={editable}
              onToggleUnavailable={(h, k) => {
                const next = h.unavailable.includes(k) ? h.unavailable.filter((x) => x !== k) : [...h.unavailable, k];
                save(() => setHelperUnavailable(h.id, next), false);
              }}
            />
          )}
        </section>

        <HelpersPanel eventId={event.id} helpers={helpers} tasks={tasks} editable={editable} save={save} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cooking days
// ---------------------------------------------------------------------------

function DayPicker({
  event,
  days,
  others,
  current,
  taskCount,
  editable,
  onSelect,
  onAdd,
  onRemove,
  onHours,
  onShabbat,
}: {
  event: EventInfo;
  days: CookDay[];
  others: OtherEvent[];
  current: string | null;
  taskCount: (day: string) => number;
  editable: boolean;
  onSelect: (day: string) => void;
  onAdd: (day: string) => void;
  onRemove: (d: CookDay) => void;
  onHours: (d: CookDay, starts: string, ends: string) => void;
  onShabbat: (t: string | null) => void;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  // On phones the days scroll sideways: keep the chosen one in view.
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = strip.current;
    const chip = row?.querySelector<HTMLElement>("[data-current=true]");
    if (row && chip) row.scrollLeft = chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
  }, [current]);
  // The week leading up to the event (and the event day itself).
  const candidates = Array.from({ length: 7 }, (_, i) => addDays(event.date, i - 6));
  for (const d of days) if (!candidates.includes(d.day)) candidates.push(d.day);
  candidates.sort();
  const sel = days.find((d) => d.day === current);
  const cutoff = sel ? dayCutoff(sel, event.date, event.serveTime, event.shabbatStarts) : null;

  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Cooking days</h2>
        <p className="text-xs text-gray-500">
          {editable ? "Tap a day to cook on it. Saturdays are left out for Shabbat." : ""}
        </p>
      </div>
      <div ref={strip} className="scroll-row relative -mx-4 mt-3 flex gap-2 px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {candidates.map((iso) => {
          const d = days.find((x) => x.day === iso);
          const shabbat = weekday(iso) === 6;
          const otherHere = others.filter((o) => o.days.some((x) => x.day === iso) || o.date === iso);
          return (
            <button
              key={iso}
              data-current={!!d && current === iso}
              disabled={shabbat || (!d && !editable)}
              onClick={() => (d ? onSelect(iso) : onAdd(iso))}
              className={`min-w-24 shrink-0 rounded-lg border px-3 py-2 text-left text-sm ${
                d
                  ? current === iso
                    ? "border-brand-700 bg-brand-700 text-white"
                    : "border-gray-400 bg-white font-medium hover:bg-gray-50"
                  : "border-dashed border-gray-300 text-gray-500 hover:bg-gray-50 disabled:opacity-40"
              }`}
              title={shabbat ? "Shabbat" : d ? "" : "Add as a cooking day"}
            >
              <div>{shortDay(iso)}</div>
              <div className={`text-xs ${current === iso && d ? "text-brand-100" : "text-gray-500"}`}>
                {iso === event.date ? "Event day" : shabbat ? "Shabbat" : d ? `${d.starts}–${d.ends}` : "Add"}
                {d && taskCount(iso) > 0 && `, ${taskCount(iso)} ${taskCount(iso) === 1 ? "task" : "tasks"}`}
              </div>
              {otherHere.length > 0 && (
                <div className={`text-xs ${current === iso && d ? "text-gold" : "text-amber-700"}`}>
                  also {otherHere.map((o) => o.title).join(", ")}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {sel && (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <span className="font-medium">{shortDay(sel.day)}</span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <label className="inline-flex items-center gap-1.5">
              From
              <select
                value={sel.starts}
                disabled={!editable}
                onChange={(e) => onHours(sel, e.target.value, sel.ends)}
                className="field field-sm"
              >
                {TIMES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5">
              to
              <select
                value={sel.ends}
                disabled={!editable}
                onChange={(e) => onHours(sel, sel.starts, e.target.value)}
                className="field field-sm"
              >
                {[...TIMES, "23:30"]
                  .filter((t, i, a) => a.indexOf(t) === i)
                  .map((t) => (
                    <option key={t}>{t}</option>
                  ))}
              </select>
            </label>
          </span>
          {weekday(sel.day) === 5 && (
            <label className="inline-flex items-center gap-1.5">
              Shabbat comes in
              <input
                type="time"
                defaultValue={event.shabbatStarts ?? ""}
                disabled={!editable}
                onBlur={(e) => e.target.value !== (event.shabbatStarts ?? "") && onShabbat(e.target.value || null)}
                className="field field-sm"
              />
            </label>
          )}
          {cutoff != null && cutoff < toMin(sel.ends) && (
            <span className="text-amber-800">Cooking has to stop by {fromMin(cutoff)}.</span>
          )}
          {editable &&
            (confirming === sel.day ? (
              <span className="inline-flex items-center gap-2">
                Remove {shortDay(sel.day)}
                {taskCount(sel.day) > 0 && ` and its ${taskCount(sel.day)} tasks`}?
                <button
                  onClick={() => {
                    setConfirming(null);
                    onRemove(sel);
                  }}
                  className="btn btn-danger btn-sm"
                >
                  Remove
                </button>
                <button onClick={() => setConfirming(null)} className="text-gray-600 hover:underline">
                  Keep
                </button>
              </span>
            ) : (
              <button onClick={() => setConfirming(sel.day)} className="text-red-700 hover:underline sm:ml-auto">
                Remove this day
              </button>
            ))}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Cooking plan: one row per half hour
// ---------------------------------------------------------------------------

type DragPropsFn = (c: Carry) => object;

function PlanView({
  day,
  event,
  tasks,
  busy,
  helpers,
  load,
  freeIn,
  isClash,
  colourFor,
  editable,
  carry,
  setCarry,
  onDrop,
  place,
  dragProps,
  patchTask,
  onTick,
  onDelete,
}: {
  day: CookDay;
  event: EventInfo;
  tasks: Task[];
  busy: BusyTask[];
  helpers: Helper[];
  load: Map<string, { needed: number; names: string[] }>;
  freeIn: (k: string) => number;
  isClash: (day: string, minute: number, name: string) => boolean;
  colourFor: (t: { menuItemId: string | null }) => string;
  editable: boolean;
  carry: Carry | null;
  setCarry: (c: Carry | null) => void;
  onDrop: (e: DragEvent, day: string, minute: number) => void;
  place: (c: Carry, day: string, minute: number) => void;
  dragProps: DragPropsFn;
  patchTask: (id: string, patch: TaskPatch) => void;
  onTick: (t: Task) => void;
  onDelete: (t: Task) => void;
}) {
  const [over, setOver] = useState<number | null>(null);
  const cutoff = dayCutoff(day, event.date, event.serveTime, event.shabbatStarts);
  const now = new Date();
  const today = now.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const nowMin = (() => {
    const [h, m] = now
      .toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" })
      .split(":")
      .map(Number);
    return roundSlot(h * 60 + m);
  })();
  const dayTasks = tasks.filter((t) => t.day === day.day);
  // Tasks that start before the day's hours still show, in the first row.
  const firstSlot = toMin(day.starts);
  const startsIn = (t: { start: string }, m: number) =>
    toMin(t.start) === m || (m === firstSlot && toMin(t.start) < firstSlot);

  return (
    <div className="card overflow-hidden">
      {daySlots(day).map((m) => {
        const k = slotKey(day.day, m);
        const l = load.get(k);
        const starting = dayTasks.filter((t) => startsIn(t, m));
        const continuing = dayTasks.filter((t) => coversSlot(t, day.day, m) && !startsIn(t, m));
        const theirs = busy.filter((b) => b.day === day.day && toMin(b.start) === m);
        const free = helpers.length ? freeIn(k) : null;
        const short = l && free != null && l.needed > free;
        const late = m >= cutoff;
        return (
          <div
            key={m}
            onDragOver={(e) => {
              if (!editable) return;
              e.preventDefault();
              setOver(m);
            }}
            onDragLeave={() => setOver((o) => (o === m ? null : o))}
            onDrop={(e) => {
              setOver(null);
              onDrop(e, day.day, m);
            }}
            className={`grid grid-cols-[4.5rem_1fr] border-b border-gray-100 last:border-b-0 sm:grid-cols-[5.5rem_1fr_6.5rem] ${
              over === m ? "bg-brand-50" : late ? "bg-red-50/40" : m % 60 === 0 ? "" : "bg-gray-50/50"
            } ${today === day.day && nowMin === m ? "ring-2 ring-inset ring-green-500" : ""}`}
          >
            <div className="px-3 py-2 text-sm">
              <div className={`tabular-nums ${m % 60 === 0 ? "font-semibold" : "text-gray-500"}`}>{fromMin(m)}</div>
              {today === day.day && nowMin === m && <div className="text-xs font-medium text-green-700">Now</div>}
              {late && m === cutoff && (
                <div className="text-xs text-red-700">
                  {event.shabbatStarts && weekday(day.day) === 5 ? "Shabbat" : "Serving"}
                </div>
              )}
            </div>

            <div className="min-h-12 space-y-1.5 py-1.5 pr-2">
              {starting.map((t) => (
                <TaskCard
                  key={t.id}
                  task={t}
                  helpers={helpers}
                  colour={colourFor(t)}
                  clashFor={(name) => taskMinutes(t).some((mm) => isClash(t.day, mm, name))}
                  late={toMin(t.start) + t.duration > cutoff}
                  editable={editable}
                  dragProps={dragProps({ kind: "task", id: t.id })}
                  onPickUp={() => setCarry({ kind: "task", id: t.id })}
                  onPatch={(p) => patchTask(t.id, p)}
                  onTick={() => onTick(t)}
                  onDelete={() => onDelete(t)}
                />
              ))}
              {continuing.map((t) => (
                <div
                  key={t.id}
                  className={`rounded border-l-4 px-2 py-0.5 text-xs text-gray-600 opacity-70 ${colourFor(t)} ${t.done ? "line-through" : ""}`}
                >
                  ↳ {t.label}
                  {t.assignees.length > 0 && `, ${t.assignees.join(", ")}`}
                </div>
              ))}
              {theirs.map((b, i) => (
                <div
                  key={`o${i}`}
                  className={`rounded border border-dashed border-gray-300 border-l-4 px-2 py-1 text-xs text-gray-700 ${OTHER_COLOUR}`}
                  title={`From ${b.eventTitle}`}
                >
                  <span className="font-medium">{b.eventTitle}:</span> {b.label}, {formatDuration(b.duration)}
                  {b.assignees.length > 0 && `, ${b.assignees.join(", ")}`}
                </div>
              ))}
              {editable && carry && (
                <button
                  onClick={() => place(carry, day.day, m)}
                  className="w-full rounded border border-dashed border-brand-500 py-1 text-xs font-medium text-brand-700"
                >
                  Place at {fromMin(m)}
                </button>
              )}
              {editable && !carry && (
                <button
                  onClick={() => place({ kind: "blank" }, day.day, m)}
                  className="py-1 text-xs text-gray-500 hover:text-brand-700"
                  aria-label={`Add a task at ${fromMin(m)}`}
                >
                  + Add task
                </button>
              )}
            </div>

            <div
              className={`col-span-2 px-3 pb-2 text-xs sm:col-span-1 sm:py-2 sm:text-right ${short ? "font-medium text-red-700" : "text-gray-500"}`}
            >
              {l && l.needed > 0 && (
                <>
                  {l.needed} needed
                  {free != null && `, ${free} free`}
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const roundSlot = (m: number) => Math.floor(m / SLOT_MINUTES) * SLOT_MINUTES;
const taskMinutes = (t: { start: string; duration: number }) =>
  Array.from({ length: t.duration / SLOT_MINUTES }, (_, i) => toMin(t.start) + i * SLOT_MINUTES);

function TaskCard({
  task: t,
  helpers,
  colour,
  clashFor,
  late,
  editable,
  dragProps,
  onPickUp,
  onPatch,
  onTick,
  onDelete,
}: {
  task: Task;
  helpers: Helper[];
  colour: string;
  clashFor: (name: string) => boolean;
  late: boolean;
  editable: boolean;
  dragProps: object;
  onPickUp: () => void;
  onPatch: (p: TaskPatch) => void;
  onTick: () => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(t.label);
  const unassigned = helpers.filter((h) => !t.assignees.some((a) => sameName(a, h.name)));
  const short = t.helpersNeeded - t.assignees.length;

  return (
    <div
      {...dragProps}
      className={`rounded-md border-l-4 px-2.5 py-1.5 text-sm shadow-sm ${colour} ${t.done ? "opacity-60" : ""}`}
    >
      <div className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={t.done}
          onChange={onTick}
          className="mt-0.5 h-5 w-5 shrink-0"
          aria-label={`Done: ${t.label}`}
        />
        {editing ? (
          <form
            className="flex flex-1 gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              setEditing(false);
              if (label.trim() && label !== t.label) onPatch({ label });
            }}
          >
            <input
              autoFocus
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onBlur={(e) => e.currentTarget.form?.requestSubmit()}
              maxLength={200}
              className="field field-sm w-full"
            />
          </form>
        ) : (
          <button
            className={`flex-1 text-left font-medium ${t.done ? "line-through" : ""}`}
            onClick={() => editable && setEditing(true)}
            disabled={!editable}
          >
            {t.label}
          </button>
        )}
        {editable && (
          <span className="-my-1 flex shrink-0 text-xs text-gray-500">
            <button onClick={onPickUp} className="px-2 py-1.5 hover:text-brand-700" title="Move to another time">
              Move
            </button>
            <button onClick={onDelete} className="px-2 py-1.5 hover:text-red-700" aria-label={`Remove ${t.label}`}>
              <Icon name="close" className="h-4 w-4" />
            </button>
          </span>
        )}
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-6 text-xs text-gray-700">
        <span>
          {t.start}–{fromMin(toMin(t.start) + t.duration)}
          {editable ? (
            <select
              value={t.duration}
              onChange={(e) => onPatch({ duration: Number(e.target.value) })}
              className="field field-sm ml-1"
              aria-label="How long"
            >
              {[...new Set([...DURATIONS, t.duration])]
                .sort((a, b) => a - b)
                .map((d) => (
                  <option key={d} value={d}>
                    {formatDuration(d)}
                  </option>
                ))}
            </select>
          ) : (
            ` (${formatDuration(t.duration)})`
          )}
        </span>
        <span className="inline-flex items-center gap-1">
          <Icon name="people" className="h-4 w-4 text-gray-500" />
          {editable ? (
            <>
              <button
                onClick={() => onPatch({ helpersNeeded: Math.max(0, t.helpersNeeded - 1) })}
                className="field field-sm"
                aria-label="One fewer person"
              >
                −
              </button>
              <span className="w-4 text-center">{t.helpersNeeded}</span>
              <button
                onClick={() => onPatch({ helpersNeeded: Math.min(50, t.helpersNeeded + 1) })}
                className="field field-sm"
                aria-label="One more person"
              >
                +
              </button>
            </>
          ) : (
            t.helpersNeeded
          )}{" "}
          needed
        </span>
        {late && <span className="font-medium text-red-700">runs past the cut-off</span>}
        {t.auto && <span className="text-gray-400">autofilled</span>}
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-1 pl-6 text-xs">
        {t.assignees.map((n) => (
          <span
            key={n}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
              clashFor(n) ? "bg-red-100 text-red-800" : "bg-white text-gray-800 ring-1 ring-gray-300"
            }`}
            title={clashFor(n) ? `${n} is booked on something else at the same time` : ""}
          >
            {n}
            {clashFor(n) && " ⚠"}
            {editable && (
              <button
                onClick={() => onPatch({ assignees: t.assignees.filter((a) => a !== n) })}
                aria-label={`Take ${n} off`}
                className="text-gray-500 hover:text-red-700"
              >
                ×
              </button>
            )}
          </span>
        ))}
        {editable && unassigned.length > 0 && (
          <select
            value=""
            onChange={(e) => e.target.value && onPatch({ assignees: [...t.assignees, e.target.value] })}
            className="field field-sm"
            aria-label="Add a person"
          >
            <option value="">+ person</option>
            {unassigned.map((h) => (
              <option key={h.id} value={h.name}>
                {h.name}
              </option>
            ))}
          </select>
        )}
        {short > 0 && <span className="text-amber-800">{short} more needed</span>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Staff rota: who's doing what in each slot
// ---------------------------------------------------------------------------

function RotaView({
  day,
  event,
  tasks,
  busy,
  helpers,
  load,
  isClash,
  colourFor,
  editable,
  onToggleUnavailable,
}: {
  day: CookDay;
  event: EventInfo;
  tasks: Task[];
  busy: BusyTask[];
  helpers: Helper[];
  load: Map<string, { needed: number; names: string[] }>;
  isClash: (day: string, minute: number, name: string) => boolean;
  colourFor: (t: { menuItemId: string | null }) => string;
  editable: boolean;
  onToggleUnavailable: (h: Helper, slot: string) => void;
}) {
  const slots = daySlots(day);
  const cutoff = dayCutoff(day, event.date, event.serveTime, event.shabbatStarts);
  if (!helpers.length)
    return (
      <div className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-gray-600">
        Add the people helping to see who&apos;s doing what, when.
      </div>
    );
  return (
    <div className="card overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-gray-50">
            <th className="sticky left-0 z-10 bg-gray-50 px-3 py-2 text-left text-sm font-semibold">Person</th>
            {slots.map((m) => (
              <th
                key={m}
                className={`min-w-24 border-l border-gray-200 px-2 py-2 text-left tabular-nums font-medium ${m >= cutoff ? "text-red-700" : ""}`}
              >
                {fromMin(m)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {helpers.map((h) => (
            <tr key={h.id} className="border-t border-gray-100">
              <th className="sticky left-0 z-10 bg-white px-3 py-2 text-left text-sm font-medium">{h.name}</th>
              {slots.map((m) => {
                const k = slotKey(day.day, m);
                const mine = tasks.filter(
                  (t) => coversSlot(t, day.day, m) && t.assignees.some((a) => sameName(a, h.name)),
                );
                const theirs = busy.filter(
                  (b) => coversSlot(b, day.day, m) && b.assignees.some((a) => sameName(a, h.name)),
                );
                const off = h.unavailable.includes(k);
                const clash = isClash(day.day, m, h.name);
                return (
                  <td
                    key={m}
                    onClick={() => editable && !mine.length && onToggleUnavailable(h, k)}
                    className={`border-l border-gray-100 px-1.5 py-1 align-top ${
                      off
                        ? "bg-[repeating-linear-gradient(45deg,#f3f4f6,#f3f4f6_4px,#e5e7eb_4px,#e5e7eb_8px)] text-gray-500"
                        : ""
                    } ${clash ? "bg-red-50 ring-1 ring-inset ring-red-400" : ""} ${editable && !mine.length ? "cursor-pointer hover:bg-gray-50" : ""}`}
                    title={
                      off
                        ? "Not available (click to change)"
                        : !mine.length && editable
                          ? "Click to mark as not available"
                          : ""
                    }
                  >
                    {mine.map((t) => (
                      <div
                        key={t.id}
                        className={`mb-0.5 truncate rounded border-l-4 px-1 ${colourFor(t)} ${t.done ? "line-through opacity-60" : ""}`}
                      >
                        {t.label}
                      </div>
                    ))}
                    {theirs.map((b, i) => (
                      <div key={i} className={`mb-0.5 truncate rounded border-l-4 px-1 ${OTHER_COLOUR}`}>
                        {b.eventTitle}: {b.label}
                      </div>
                    ))}
                    {off && !mine.length && "away"}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="border-t-2 border-gray-200 bg-gray-50">
            <th className="sticky left-0 z-10 bg-gray-50 px-3 py-2 text-left text-sm font-medium">Still needed</th>
            {slots.map((m) => {
              const l = load.get(slotKey(day.day, m));
              const gap = l ? Math.max(0, l.needed - l.names.length) : 0;
              return (
                <td
                  key={m}
                  className={`border-l border-gray-100 px-2 py-2 ${gap ? "font-semibold text-red-700" : "text-gray-400"}`}
                >
                  {gap || "–"}
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers list
// ---------------------------------------------------------------------------

function HelpersPanel({
  eventId,
  helpers,
  tasks,
  editable,
  save,
}: {
  eventId: string;
  helpers: Helper[];
  tasks: Task[];
  editable: boolean;
  save: (action: () => Promise<Result>, rollback?: boolean) => void;
}) {
  const [names, setNames] = useState("");
  const minutes = (name: string) =>
    tasks.filter((t) => t.assignees.some((a) => sameName(a, name))).reduce((s, t) => s + t.duration, 0);
  return (
    <section className="card p-4">
      <h2 className="font-semibold">People helping</h2>
      <p className="mt-0.5 text-xs text-gray-500">
        {helpers.length
          ? `${helpers.length} ${helpers.length === 1 ? "person" : "people"}. Mark when they're away in the staff rota.`
          : "Add the committee and volunteers who are cooking."}
      </p>
      <ul className="mt-3 space-y-1 text-sm">
        {helpers.map((h) => (
          <li key={h.id} className="flex items-center justify-between gap-2">
            <span>
              {h.name}
              <span className="ml-1.5 text-xs text-gray-500">
                {formatDuration(minutes(h.name) || 0).replace(/^0 min$/, "free")}
              </span>
            </span>
            {editable && (
              <button
                onClick={() => save(() => removeHelper(eventId, h.id, h.name), false)}
                className="-m-1 rounded-lg p-2 text-gray-400 hover:text-red-700"
                aria-label={`Remove ${h.name}`}
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {editable && (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const list = names
              .split(/[,\n]/)
              .map((n) => n.trim())
              .filter(Boolean);
            if (!list.length) return;
            setNames("");
            save(() => addHelpers(eventId, list), false);
          }}
        >
          <input
            value={names}
            onChange={(e) => setNames(e.target.value)}
            placeholder="Names, comma separated"
            className="field field-sm min-w-0 flex-1"
          />
          <button className="btn btn-secondary btn-sm">Add</button>
        </form>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Autofill
// ---------------------------------------------------------------------------

function AutofillPanel({
  event,
  days,
  dishes,
  tasks,
  helpers,
  busy,
  onClose,
  onApply,
}: {
  event: EventInfo;
  days: CookDay[];
  dishes: Dish[];
  tasks: Task[];
  helpers: Helper[];
  busy: BusyTask[];
  onClose: () => void;
  onApply: (r: OptimiseResult) => void;
}) {
  const [mode, setMode] = useState<"fill" | "rebuild">("fill");
  const [assignStaff, setAssignStaff] = useState(true);
  const [capacity, setCapacity] = useState(4);
  const result = useMemo(
    () =>
      optimise({
        eventDate: event.date,
        serveTime: event.serveTime,
        shabbatStarts: event.shabbatStarts,
        days,
        dishes,
        tasks,
        helpers,
        busy,
        mode,
        assignStaff,
        defaultCapacity: capacity,
      }),
    [event, days, dishes, tasks, helpers, busy, mode, assignStaff, capacity],
  );
  const nothing = !result.add.length && !result.remove.length && !result.assign.length;

  return (
    <section className="mt-4 rounded-lg border border-brand-200 bg-brand-50/50 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Autofill the schedule</h2>
          <p className="mt-0.5 max-w-3xl text-sm text-gray-700">
            Each dish is cooked as late as it can be so it&apos;s fresh, finishing before serving
            {event.shabbatStarts ? " and before Shabbat" : ""}, using the recipe&apos;s prep and cook times. It never
            needs more people at once than are free, and it shares the work out so nobody is double-booked, including
            with other events that week. Tasks you placed by hand stay where they are.
          </p>
        </div>
        <button onClick={onClose} className="text-sm text-gray-600 hover:underline">
          Close
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <label className="inline-flex items-center gap-1.5">
          <input type="radio" checked={mode === "fill"} onChange={() => setMode("fill")} />
          Only dishes not scheduled yet
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input type="radio" checked={mode === "rebuild"} onChange={() => setMode("rebuild")} />
          Redo earlier autofill too
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" checked={assignStaff} onChange={(e) => setAssignStaff(e.target.checked)} />
          Assign people to tasks
        </label>
        {!helpers.length && (
          <label className="inline-flex items-center gap-1.5">
            People in the kitchen at once
            <input
              type="number"
              min={1}
              max={30}
              value={capacity}
              onChange={(e) => setCapacity(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
              className="field field-sm w-16"
            />
          </label>
        )}
      </div>

      <div className="mt-3 rounded-md bg-white p-3 text-sm">
        {nothing ? (
          <p className="text-gray-600">
            Nothing to change: every dish is already scheduled
            {assignStaff && helpers.length ? " and everyone free is assigned" : ""}.
          </p>
        ) : (
          <>
            <p className="font-medium">
              Adds {result.add.length} task{result.add.length === 1 ? "" : "s"}
              {result.remove.length > 0 && `, replaces ${result.remove.length} earlier autofilled`}
              {result.assign.length > 0 && `, adds people to ${result.assign.length} existing`}.
            </p>
            <ul className="mt-2 max-h-60 space-y-0.5 overflow-y-auto text-gray-700">
              {result.add.map((t) => (
                <li key={t.key}>
                  <span className="tabular-nums text-xs text-gray-500">
                    {shortDay(t.day)} {t.start}–{fromMin(toMin(t.start) + t.duration)}
                  </span>{" "}
                  {t.label}, {t.helpersNeeded} needed
                  {t.assignees.length > 0 && `, ${t.assignees.join(", ")}`}
                </li>
              ))}
            </ul>
          </>
        )}
        {result.unplaced.length > 0 && (
          <p className="mt-2 text-amber-800">
            Couldn&apos;t fit {result.unplaced.join(", ")}. Add another cooking day, longer hours or more people.
          </p>
        )}
        {assignStaff && result.peopleShort > 0 && helpers.length > 0 && (
          <p className="mt-2 text-amber-800">
            Still {result.peopleShort} {result.peopleShort === 1 ? "person" : "people"} short across the schedule.
          </p>
        )}
      </div>

      <div className="mt-3 flex gap-2">
        <button disabled={nothing} onClick={() => onApply(result)} className="btn btn-primary">
          Apply
        </button>
        <button onClick={onClose} className="field">
          Cancel
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Copy from another event
// ---------------------------------------------------------------------------

function CopyPanel({
  past,
  hasTasks,
  onClose,
  onCopy,
}: {
  past: PastEvent[];
  hasTasks: boolean;
  onClose: () => void;
  onCopy: (from: string, replace: boolean) => void;
}) {
  const [from, setFrom] = useState(past[0]?.id ?? "");
  const [replace, setReplace] = useState(false);
  return (
    <section className="card mt-4 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Copy a schedule from another event</h2>
          <p className="mt-0.5 text-sm text-gray-700">
            Cooking days, people and tasks come across, moved to the same days before this event. Dish tasks join the
            same dish on this menu. Ticks are cleared.
          </p>
        </div>
        <button onClick={onClose} className="text-sm text-gray-600 hover:underline">
          Close
        </button>
      </div>
      {past.length === 0 ? (
        <p className="mt-3 text-sm text-gray-600">No other event in your JSoc has a schedule yet.</p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <select value={from} onChange={(e) => setFrom(e.target.value)} className="field field-sm">
            {past.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}, {shortDay(p.date)} {p.date.slice(0, 4)} ({p.taskCount} tasks)
              </option>
            ))}
          </select>
          {hasTasks && (
            <>
              <label className="inline-flex items-center gap-1.5">
                <input type="radio" checked={!replace} onChange={() => setReplace(false)} />
                Add to this schedule
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="radio" checked={replace} onChange={() => setReplace(true)} />
                Replace this schedule
              </label>
            </>
          )}
          <button onClick={() => onCopy(from, replace)} className="btn btn-primary">
            Copy
          </button>
        </div>
      )}
    </section>
  );
}
