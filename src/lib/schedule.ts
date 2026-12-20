// The cooking schedule: 30-minute slots across the days a JSoc cooks for an
// event, tasks placed in those slots, and the autofill that builds a schedule
// from the menu and shares the work out between the helpers.
//
// Everything here is plain maths with no database calls, so the schedule page
// can run it in the browser and show a preview before anything is saved.

export const SLOT_MINUTES = 30;

/** "10:30" → 630 */
export function toMin(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

/** 630 → "10:30" */
export function fromMin(m: number) {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export const roundUpToSlot = (minutes: number) =>
  Math.max(SLOT_MINUTES, Math.ceil(minutes / SLOT_MINUTES) * SLOT_MINUTES);
export const roundDownToSlot = (minutes: number) => Math.floor(minutes / SLOT_MINUTES) * SLOT_MINUTES;

/** "2027-01-15" plus n days, as YYYY-MM-DD. */
export function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string) {
  const ms = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((ms(b) - ms(a)) / 86_400_000);
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** "Thu 14 Jan" */
export function shortDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** Monday of the week a date falls in. */
export function weekStart(iso: string) {
  return addDays(iso, -((weekday(iso) + 6) % 7));
}

/** Identifies one 30-minute slot: "2027-01-15 16:30". */
export const slotKey = (day: string, minute: number) => `${day} ${fromMin(minute)}`;

export type CookDay = { id?: string; day: string; starts: string; ends: string };

export type Task = {
  id: string;
  day: string;
  start: string; // "HH:MM"
  duration: number; // minutes, a whole number of slots
  label: string;
  menuItemId: string | null;
  recipeId: string | null;
  helpersNeeded: number;
  assignees: string[];
  done: boolean;
  auto: boolean;
};

export type Helper = { id: string; name: string; unavailable: string[] };

/** A task from another event in the same week, shown alongside this one. */
export type BusyTask = {
  eventTitle: string;
  day: string;
  start: string;
  duration: number;
  label: string;
  helpersNeeded: number;
  assignees: string[];
};

/** Start minute of every slot in a cooking day. */
export function daySlots(d: CookDay) {
  const out: number[] = [];
  for (let m = toMin(d.starts); m < toMin(d.ends); m += SLOT_MINUTES) out.push(m);
  return out;
}

/** The slot keys a task covers. */
export function taskSlotKeys(t: { day: string; start: string; duration: number }) {
  const s = toMin(t.start);
  const keys: string[] = [];
  for (let m = s; m < s + t.duration; m += SLOT_MINUTES) keys.push(slotKey(t.day, m));
  return keys;
}

export function coversSlot(t: { day: string; start: string; duration: number }, day: string, minute: number) {
  const s = toMin(t.start);
  return t.day === day && minute >= s && minute < s + t.duration;
}

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** People needed and people assigned in each slot. */
export function slotLoad(tasks: { day: string; start: string; duration: number; helpersNeeded: number; assignees: string[] }[]) {
  const load = new Map<string, { needed: number; names: string[] }>();
  for (const t of tasks)
    for (const k of taskSlotKeys(t)) {
      const l = load.get(k) ?? { needed: 0, names: [] };
      l.needed += t.helpersNeeded;
      l.names.push(...t.assignees);
      load.set(k, l);
    }
  return load;
}

/** Names booked twice in the same slot (across this event and any overlaid ones). */
export function clashes(tasks: { day: string; start: string; duration: number; assignees: string[] }[]) {
  const seen = new Map<string, Set<string>>();
  const out = new Set<string>(); // "slotKey|name"
  for (const t of tasks)
    for (const k of taskSlotKeys(t)) {
      const s = seen.get(k) ?? new Set<string>();
      for (const n of t.assignees) {
        const key = n.trim().toLowerCase();
        if (s.has(key)) out.add(`${k}|${key}`);
        s.add(key);
      }
      seen.set(k, s);
    }
  return out;
}

/** The latest a cooking day can run: the day's end, serving time on the
 *  event day, and Shabbat coming in on a Friday. */
export function dayCutoff(d: CookDay, eventDate: string, serveTime: string | null, shabbatStarts: string | null) {
  let end = toMin(d.ends);
  if (serveTime && d.day === eventDate) end = Math.min(end, roundDownToSlot(toMin(serveTime)));
  if (shabbatStarts && weekday(d.day) === 5) end = Math.min(end, roundDownToSlot(toMin(shabbatStarts)));
  return end;
}

// ---------------------------------------------------------------------------
// Turning a dish into tasks
// ---------------------------------------------------------------------------

export type DishInput = {
  menuItemId: string;
  recipeId: string;
  title: string;
  headcount: number;
  prepMinutes: number;
  cookMinutes: number;
  restMinutes: number;
  steps: { instruction: string; dayOffset: number; minutes: number | null; helpersNeeded: number }[];
};

export type PlannedStep = { label: string; duration: number; helpersNeeded: number; dayOffset: number };

/** People to prep for a crowd: one for up to 30, then one more per 30, at most 4. */
export function prepHelpers(headcount: number) {
  return Math.min(4, Math.max(1, Math.ceil(headcount / 30)));
}

/**
 * The tasks a dish needs, in order. Recipes whose method steps carry timings
 * or "the day before" use those; others use the recipe's prep and cook times;
 * a recipe with no timings at all gets one hour of prep.
 */
export function dishSteps(d: DishInput): PlannedStep[] {
  const timed = d.steps.filter((s) => s.minutes != null || s.dayOffset !== 0);
  if (timed.length) {
    return d.steps.map((s) => ({
      label: `${d.title}: ${s.instruction.length > 60 ? s.instruction.slice(0, 57) + "…" : s.instruction}`,
      duration: roundUpToSlot(s.minutes ?? SLOT_MINUTES),
      helpersNeeded: Math.max(0, s.helpersNeeded),
      dayOffset: Math.min(0, s.dayOffset),
    }));
  }
  const out: PlannedStep[] = [];
  const prep = d.prepMinutes > 0 ? d.prepMinutes : d.cookMinutes > 0 ? 0 : 60;
  if (prep > 0)
    out.push({ label: `Prep ${d.title}`, duration: roundUpToSlot(prep), helpersNeeded: prepHelpers(d.headcount), dayOffset: 0 });
  if (d.cookMinutes > 0)
    out.push({ label: `Cook ${d.title}`, duration: roundUpToSlot(d.cookMinutes), helpersNeeded: 1, dayOffset: 0 });
  return out;
}

// ---------------------------------------------------------------------------
// Autofill
// ---------------------------------------------------------------------------

export type OptimiseInput = {
  eventDate: string;
  serveTime: string | null;
  shabbatStarts: string | null;
  days: CookDay[];
  dishes: DishInput[];
  tasks: Task[];
  helpers: Helper[];
  busy: BusyTask[];
  /** "fill": only dishes with nothing scheduled yet. "rebuild": also replace
   *  earlier autofilled tasks that aren't ticked off. Hand-placed tasks stay. */
  mode: "fill" | "rebuild";
  assignStaff: boolean;
  /** People per slot to plan for when no helpers are listed. */
  defaultCapacity: number;
};

export type NewTask = Omit<Task, "id" | "done"> & { key: string };

export type OptimiseResult = {
  add: NewTask[];
  remove: string[];
  assign: { id: string; assignees: string[] }[];
  unplaced: string[];
  peopleShort: number;
};

type Placed = { day: string; start: number; duration: number; helpersNeeded: number };

/**
 * Builds a schedule the way a head cook would: each dish is cooked as late as
 * it can be so it's fresh, finishing before serving (allowing for resting
 * time) and before Shabbat, without ever needing more people in a slot than
 * are free. The longest dishes are placed first, since they're hardest to fit.
 * Then helpers are shared out: people stay on the same dish where they can,
 * nobody is double-booked (here or in another event that week) or put in a
 * slot they marked as unavailable, and the work is spread evenly.
 */
export function optimise(input: OptimiseInput): OptimiseResult {
  const days = [...input.days].filter((d) => weekday(d.day) !== 6).sort((a, b) => a.day.localeCompare(b.day));
  const cutoff = new Map(days.map((d) => [d.day, dayCutoff(d, input.eventDate, input.serveTime, input.shabbatStarts)]));

  const remove = input.mode === "rebuild" ? input.tasks.filter((t) => t.auto && !t.done).map((t) => t.id) : [];
  const kept = input.tasks
    .filter((t) => !remove.includes(t.id))
    .map((t) => ({ ...t, assignees: [...t.assignees] }));

  // Who is free in each slot.
  const busyNames = new Map<string, Set<string>>();
  for (const b of input.busy)
    for (const k of taskSlotKeys(b)) {
      const s = busyNames.get(k) ?? new Set<string>();
      b.assignees.forEach((n) => s.add(n.trim().toLowerCase()));
      busyNames.set(k, s);
    }
  const capacity = (k: string) => {
    if (!input.helpers.length) return input.defaultCapacity;
    const busy = busyNames.get(k);
    return input.helpers.filter((h) => !h.unavailable.includes(k) && !busy?.has(h.name.trim().toLowerCase())).length;
  };
  const used = new Map<string, number>();
  const occupy = (p: Placed, sign: 1 | -1) => {
    for (const k of taskSlotKeys({ day: p.day, start: fromMin(p.start), duration: p.duration }))
      used.set(k, (used.get(k) ?? 0) + sign * p.helpersNeeded);
  };
  for (const t of kept) occupy({ day: t.day, start: toMin(t.start), duration: t.duration, helpersNeeded: t.helpersNeeded }, 1);

  const fits = (day: string, start: number, duration: number, need: number) => {
    const d = days.find((x) => x.day === day);
    if (!d || start < toMin(d.starts) || start + duration > cutoff.get(day)!) return false;
    if (need === 0) return true;
    for (let m = start; m < start + duration; m += SLOT_MINUTES) {
      const k = slotKey(day, m);
      if ((used.get(k) ?? 0) + need > capacity(k)) return false;
    }
    return true;
  };

  const scheduled = new Set(kept.map((t) => t.menuItemId).filter(Boolean));
  const todo = input.dishes
    .filter((d) => !scheduled.has(d.menuItemId))
    .map((d) => ({ dish: d, steps: dishSteps(d) }))
    .sort((a, b) => b.steps.reduce((s, x) => s + x.duration, 0) - a.steps.reduce((s, x) => s + x.duration, 0));

  const add: NewTask[] = [];
  const unplaced: string[] = [];
  for (const { dish, steps } of todo) {
    const placed: Placed[] = [];
    // Work backwards from the last step: as late as possible on the latest day.
    let limitDay = days.length - 1;
    let limitEnd: number | null = null; // end of the next step, on days[limitDay]
    let lastDay: string | null = null;
    const lastOffset = steps.length ? steps[steps.length - 1].dayOffset : 0;
    let ok = true;
    for (let i = steps.length - 1; i >= 0 && ok; i--) {
      const s = steps[i];
      let found: Placed | null = null;
      for (let di = limitDay; di >= 0 && !found; di--) {
        const d = days[di];
        // A "day before" step must land at least that many days before the dish's cook day.
        if (lastDay && daysBetween(lastDay, d.day) > s.dayOffset - lastOffset) continue;
        let end = cutoff.get(d.day)!;
        if (di === limitDay && limitEnd != null) end = Math.min(end, limitEnd);
        // Leave resting time between the last step and serving.
        if (i === steps.length - 1 && d.day === input.eventDate && dish.restMinutes > 0)
          end = Math.min(end, roundDownToSlot(end - dish.restMinutes));
        for (let start = end - s.duration; start >= toMin(d.starts); start -= SLOT_MINUTES)
          if (fits(d.day, start, s.duration, s.helpersNeeded)) {
            found = { day: d.day, start, duration: s.duration, helpersNeeded: s.helpersNeeded };
            limitDay = di;
            limitEnd = start;
            break;
          }
      }
      if (!found) ok = false;
      else {
        if (!lastDay) lastDay = found.day;
        occupy(found, 1);
        placed.unshift(found);
      }
    }
    if (!ok || !steps.length) {
      placed.forEach((p) => occupy(p, -1));
      unplaced.push(dish.title);
      continue;
    }
    placed.forEach((p, i) =>
      add.push({
        key: `${dish.menuItemId}:${i}`,
        day: p.day,
        start: fromMin(p.start),
        duration: p.duration,
        label: steps[i].label,
        menuItemId: dish.menuItemId,
        recipeId: dish.recipeId,
        helpersNeeded: p.helpersNeeded,
        assignees: [],
        auto: true,
      }),
    );
  }

  // Share out the helpers.
  const assign: { id: string; assignees: string[] }[] = [];
  let peopleShort = 0;
  const all: (Task | NewTask)[] = [...kept, ...add].sort(
    (a, b) => a.day.localeCompare(b.day) || toMin(a.start) - toMin(b.start),
  );
  if (input.assignStaff && input.helpers.length) {
    const booked = new Map<string, Set<string>>();
    busyNames.forEach((s, k) => booked.set(k, new Set(s)));
    for (const t of all)
      for (const k of taskSlotKeys(t)) {
        const s = booked.get(k) ?? new Set<string>();
        t.assignees.forEach((n) => s.add(n.trim().toLowerCase()));
        booked.set(k, s);
      }
    const load = new Map<string, number>(); // minutes each helper is working
    const onDish = new Map<string, Set<string>>(); // dish → helpers already on it
    for (const t of all)
      for (const n of t.assignees) {
        const key = n.trim().toLowerCase();
        load.set(key, (load.get(key) ?? 0) + t.duration);
        if (t.menuItemId) onDish.set(t.menuItemId, (onDish.get(t.menuItemId) ?? new Set()).add(key));
      }

    for (const t of all) {
      if ("done" in t && t.done) continue;
      const need = t.helpersNeeded - t.assignees.length;
      if (need <= 0) continue;
      const keys = taskSlotKeys(t);
      const free = input.helpers.filter((h) => {
        const n = h.name.trim().toLowerCase();
        return (
          !t.assignees.some((a) => sameName(a, h.name)) &&
          keys.every((k) => !h.unavailable.includes(k) && !booked.get(k)?.has(n))
        );
      });
      const dishCrew = t.menuItemId ? onDish.get(t.menuItemId) : undefined;
      free.sort((a, b) => {
        const an = a.name.trim().toLowerCase();
        const bn = b.name.trim().toLowerCase();
        const crew = Number(dishCrew?.has(bn) ?? false) - Number(dishCrew?.has(an) ?? false);
        return crew || (load.get(an) ?? 0) - (load.get(bn) ?? 0) || a.name.localeCompare(b.name);
      });
      const picked = free.slice(0, need);
      peopleShort += need - picked.length;
      if (!picked.length) continue;
      for (const h of picked) {
        const n = h.name.trim().toLowerCase();
        keys.forEach((k) => booked.set(k, (booked.get(k) ?? new Set()).add(n)));
        load.set(n, (load.get(n) ?? 0) + t.duration);
        if (t.menuItemId) onDish.set(t.menuItemId, (onDish.get(t.menuItemId) ?? new Set()).add(n));
      }
      t.assignees = [...t.assignees, ...picked.map((h) => h.name)];
      if ("id" in t) assign.push({ id: t.id, assignees: t.assignees });
    }
  } else {
    for (const t of all) if (!("done" in t && t.done)) peopleShort += Math.max(0, t.helpersNeeded - t.assignees.length);
  }

  return { add, remove, assign, unplaced, peopleShort };
}
