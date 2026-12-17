"use server";

// Server actions for the cooking schedule and staff rota. They run as the
// signed-in user, so the database's security rules decide what's allowed:
// cooks and admins change the schedule; anyone in the JSoc can tick tasks off.
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { SLOT_MINUTES, toMin } from "@/lib/schedule";

type Result = { error?: string };

const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isSlotTime = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):(00|30)$/.test(s);
const isDuration = (n: unknown): n is number =>
  typeof n === "number" && n > 0 && n <= 1440 && n % SLOT_MINUTES === 0;
const isHelpers = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 50;
const cleanNames = (names: unknown) =>
  Array.isArray(names)
    ? [...new Set(names.filter((n): n is string => typeof n === "string").map((n) => n.trim().slice(0, 60)).filter(Boolean))].slice(0, 20)
    : [];

function message(error: { code?: string; message: string }) {
  return error.code === "42501" ? "Only cooks and admins can change the schedule." : error.message;
}

// ---------------------------------------------------------------------------
// Cooking days
// ---------------------------------------------------------------------------

export async function addCookDay(eventId: string, day: string, starts = "10:00", ends = "18:00"): Promise<Result> {
  if (!isDay(day) || !isSlotTime(starts) || !isSlotTime(ends) || toMin(ends) <= toMin(starts))
    return { error: "Pick a day and hours on the half hour." };
  const supabase = await createClient();
  const { error } = await supabase.from("schedule_day").insert({ event_id: eventId, day, starts, ends });
  if (error) return { error: error.code === "23505" ? "That day is already on the schedule." : message(error) };
  refresh();
  return {};
}

export async function setCookDayHours(id: string, starts: string, ends: string): Promise<Result> {
  if (!isSlotTime(starts) || !isSlotTime(ends) || toMin(ends) <= toMin(starts))
    return { error: "The day should finish after it starts." };
  const supabase = await createClient();
  const { error } = await supabase.from("schedule_day").update({ starts, ends }).eq("id", id);
  if (error) return { error: message(error) };
  refresh();
  return {};
}

/** Remove a cooking day and every task on it. */
export async function removeCookDay(eventId: string, id: string, day: string): Promise<Result> {
  if (!isDay(day)) return { error: "Unknown day." };
  const supabase = await createClient();
  const tasks = await supabase.from("schedule_task").delete().eq("event_id", eventId).eq("day", day);
  if (tasks.error) return { error: message(tasks.error) };
  const { error } = await supabase.from("schedule_day").delete().eq("id", id);
  if (error) return { error: message(error) };
  refresh();
  return {};
}

export async function setShabbatStarts(eventId: string, time: string | null): Promise<Result> {
  if (time != null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { error: "Enter a time like 16:05." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("event").update({ shabbat_starts: time }).eq("id", eventId).select("id");
  if (error) return { error: message(error) };
  if (!data?.length) return { error: "Only cooks and admins can change this event." };
  refresh();
  return {};
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export type TaskInput = {
  day: string;
  start: string;
  duration: number;
  label: string;
  menuItemId: string | null;
  recipeId: string | null;
  helpersNeeded: number;
  assignees: string[];
  auto?: boolean;
};

function taskRow(eventId: string, t: TaskInput) {
  if (!isDay(t.day) || !isSlotTime(t.start)) return { error: "Tasks start on the hour or half hour." };
  if (!isDuration(t.duration)) return { error: "Tasks last a whole number of half hours." };
  if (!isHelpers(t.helpersNeeded)) return { error: "People needed should be between 0 and 50." };
  const label = String(t.label ?? "").trim().slice(0, 200);
  if (!label) return { error: "Give the task a name." };
  return {
    row: {
      event_id: eventId,
      day: t.day,
      start_time: t.start,
      starts_at: new Date().toISOString(), // replaced by the database from day + start_time
      duration_minutes: t.duration,
      label,
      menu_item_id: t.menuItemId,
      recipe_id: t.recipeId,
      helpers_needed: t.helpersNeeded,
      assignees: cleanNames(t.assignees),
      is_auto: Boolean(t.auto),
    },
  };
}

export async function addTask(eventId: string, t: TaskInput): Promise<Result & { id?: string }> {
  const r = taskRow(eventId, t);
  if (!r.row) return { error: r.error };
  const supabase = await createClient();
  const { data, error } = await supabase.from("schedule_task").insert(r.row).select("id").single();
  if (error) return { error: message(error) };
  refresh();
  return { id: data.id };
}

export type TaskPatch = Partial<{
  day: string;
  start: string;
  duration: number;
  label: string;
  helpersNeeded: number;
  assignees: string[];
}>;

export async function updateTask(id: string, patch: TaskPatch): Promise<Result> {
  const row: Record<string, unknown> = {};
  if (patch.day !== undefined || patch.start !== undefined) {
    if (!isDay(patch.day) || !isSlotTime(patch.start)) return { error: "Tasks start on the hour or half hour." };
    row.day = patch.day;
    row.start_time = patch.start;
  }
  if (patch.duration !== undefined) {
    if (!isDuration(patch.duration)) return { error: "Tasks last a whole number of half hours." };
    row.duration_minutes = patch.duration;
  }
  if (patch.label !== undefined) {
    const label = patch.label.trim().slice(0, 200);
    if (!label) return { error: "Give the task a name." };
    row.label = label;
  }
  if (patch.helpersNeeded !== undefined) {
    if (!isHelpers(patch.helpersNeeded)) return { error: "People needed should be between 0 and 50." };
    row.helpers_needed = patch.helpersNeeded;
  }
  if (patch.assignees !== undefined) row.assignees = cleanNames(patch.assignees);
  // A task someone has moved or changed by hand is theirs: a rebuild keeps it.
  row.is_auto = false;

  const supabase = await createClient();
  const { data, error } = await supabase.from("schedule_task").update(row).eq("id", id).select("id");
  if (error) return { error: message(error) };
  if (!data?.length) return { error: "Only cooks and admins can change the schedule." };
  refresh();
  return {};
}

export async function deleteTask(id: string): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("schedule_task").delete().eq("id", id).select("id");
  if (error) return { error: message(error) };
  if (!data?.length) return { error: "Only cooks and admins can change the schedule." };
  refresh();
  return {};
}

/** Tick a task off (or back on). Anyone in the JSoc can. */
export async function tickTask(id: string, done: boolean): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("tick_schedule_task", { p_task: id, p_done: done });
  if (error) return { error: error.code === "42501" ? "You need to be in this JSoc to tick tasks off." : error.message };
  refresh();
  return {};
}

/** Save an autofill: drop the replaced tasks, add the new ones, and save who's on what. */
export async function applyPlan(
  eventId: string,
  plan: { remove: string[]; add: TaskInput[]; assign: { id: string; assignees: string[] }[] },
): Promise<Result> {
  const rows = [];
  for (const t of plan.add) {
    const r = taskRow(eventId, { ...t, auto: true });
    if (!r.row) return { error: r.error };
    rows.push(r.row);
  }
  const supabase = await createClient();
  if (plan.remove.length) {
    const { error } = await supabase
      .from("schedule_task")
      .delete()
      .eq("event_id", eventId)
      .eq("is_auto", true)
      .eq("is_done", false)
      .in("id", plan.remove);
    if (error) return { error: message(error) };
  }
  if (rows.length) {
    const { error } = await supabase.from("schedule_task").insert(rows);
    if (error) return { error: message(error) };
  }
  for (const a of plan.assign) {
    const { error } = await supabase
      .from("schedule_task")
      .update({ assignees: cleanNames(a.assignees) })
      .eq("id", a.id)
      .eq("event_id", eventId);
    if (error) return { error: message(error) };
  }
  refresh();
  return {};
}

/** Copy another event's cooking days, helpers and tasks into this one. */
export async function copySchedule(
  eventId: string,
  fromEventId: string,
  replace: boolean,
): Promise<Result & { copied?: number; skipped?: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("copy_schedule", { p_from: fromEventId, p_to: eventId, p_replace: replace })
    .single();
  if (error) return { error: message(error) };
  refresh();
  const r = data as { copied: number; skipped: number };
  return { copied: r.copied, skipped: r.skipped };
}

// ---------------------------------------------------------------------------
// Helpers (staff)
// ---------------------------------------------------------------------------

export async function addHelpers(eventId: string, names: string[]): Promise<Result> {
  const clean = cleanNames(names);
  if (!clean.length) return { error: "Type a name." };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("event_helper").select("name, position").eq("event_id", eventId);
  const have = new Set((existing ?? []).map((h) => h.name.trim().toLowerCase()));
  const start = Math.max(-1, ...(existing ?? []).map((h) => h.position)) + 1;
  const rows = clean
    .filter((n) => !have.has(n.toLowerCase()))
    .map((name, i) => ({ event_id: eventId, name, position: start + i }));
  if (!rows.length) return { error: "They're already on the list." };
  const { error } = await supabase.from("event_helper").insert(rows);
  if (error) return { error: message(error) };
  refresh();
  return {};
}

/** Take someone off the rota, and off every task they were on. */
export async function removeHelper(eventId: string, id: string, name: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("event_helper").delete().eq("id", id);
  if (error) return { error: message(error) };
  const { data: tasks } = await supabase.from("schedule_task").select("id, assignees").eq("event_id", eventId);
  const key = name.trim().toLowerCase();
  for (const t of tasks ?? []) {
    const left = (t.assignees as string[]).filter((n) => n.trim().toLowerCase() !== key);
    if (left.length !== t.assignees.length)
      await supabase.from("schedule_task").update({ assignees: left }).eq("id", t.id);
  }
  refresh();
  return {};
}

/** Slots someone can't do, as keys like "2027-01-15 16:30". */
export async function setHelperUnavailable(id: string, slots: string[]): Promise<Result> {
  const clean = [...new Set(slots.filter((s) => /^\d{4}-\d{2}-\d{2} \d{2}:(00|30)$/.test(s)))].slice(0, 500);
  const supabase = await createClient();
  const { error } = await supabase.from("event_helper").update({ unavailable: clean }).eq("id", id);
  if (error) return { error: message(error) };
  refresh();
  return {};
}
