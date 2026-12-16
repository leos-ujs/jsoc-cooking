"use server";

// Server actions for events and their menus. They run on the server as the
// signed-in user, so the database's security rules still decide what's allowed
// (only cooks and admins of the event's JSoc can change it).
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { EVENT_TYPES, type EventType } from "@/lib/events";
import { COURSES, type Course, type Kashrut } from "@/lib/recipes";

export type EventInput = {
  id?: string;
  jsocId: string;
  type: EventType;
  title: string;
  eventDate: string;
  serveTime: string;
  expectedAttendance: number;
  budgetGbp: number | null;
  kashrut: Kashrut;
  location: string;
  allergyNotes: string;
};

export type SaveState = { error?: string };

export async function saveEvent(_prev: SaveState, formData: FormData): Promise<SaveState> {
  let input: EventInput;
  try {
    input = JSON.parse(String(formData.get("data")));
  } catch {
    return { error: "Something went wrong reading the form. Please try again." };
  }

  if (!EVENT_TYPES.some((t) => t.value === input.type)) return { error: "Pick the kind of meal." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.eventDate)) return { error: "Pick a date." };
  if (!(input.expectedAttendance > 0)) return { error: "Say roughly how many people are coming." };
  if (input.budgetGbp != null && !(input.budgetGbp >= 0))
    return { error: "The budget should be a number of pounds, or left empty." };
  if (!["meat", "milk", "parev"].includes(input.kashrut)) return { error: "Pick meat, milk or parev." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You've been signed out. Sign in again and retry." };

  const fields = {
    type: input.type,
    title: input.title.trim() || null,
    event_date: input.eventDate,
    serve_time: input.serveTime || null,
    expected_attendance: Math.round(input.expectedAttendance),
    budget_gbp: input.budgetGbp,
    kashrut: input.kashrut,
    location: input.location.trim() || null,
    allergy_notes: input.allergyNotes.trim() || null,
  };

  let id = input.id;
  if (id) {
    const { data, error } = await supabase.from("event").update(fields).eq("id", id).select("id");
    if (error) return { error: error.message };
    if (!data?.length) return { error: "You don't have permission to edit this event." };
  } else {
    const { data, error } = await supabase
      .from("event")
      .insert({ ...fields, jsoc_id: input.jsocId, created_by: user.id })
      .select("id")
      .single();
    if (error) return { error: error.message };
    id = data.id;
  }
  redirect(`/events/${id}`);
}

export async function deleteEvent(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const id = String(formData.get("id"));
  const supabase = await createClient();
  const { data, error } = await supabase.from("event").delete().eq("id", id).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You don't have permission to delete this event." };
  redirect("/events");
}

// "Same again next week": copy the event and its menu one week later, then open
// the edit form so the cook can fix the date and headcount.
export async function duplicateEvent(formData: FormData) {
  const id = String(formData.get("id"));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: e } = await supabase
    .from("event")
    .select(
      `jsoc_id, type, title, event_date, serve_time, expected_attendance, budget_gbp, kashrut,
       location, shabbat_starts, diet_counts,
       menu_item ( recipe_id, course, servings_override, position, diet_track )`,
    )
    .eq("id", id)
    .single();
  if (!e) redirect(`/events/${id}`);

  const { menu_item, event_date, ...fields } = e;
  const [y, m, d] = event_date.split("-").map(Number);
  const nextWeek = new Date(Date.UTC(y, m - 1, d + 7)).toISOString().slice(0, 10);

  const { data: copy, error } = await supabase
    .from("event")
    .insert({ ...fields, event_date: nextWeek, created_by: user?.id })
    .select("id")
    .single();
  if (error || !copy) throw new Error(error?.message ?? "Couldn't copy the event");

  if (menu_item.length)
    await supabase.from("menu_item").insert(menu_item.map((mi) => ({ ...mi, event_id: copy.id })));

  redirect(`/events/${copy.id}/edit?copied=1`);
}

// ---------------------------------------------------------------------------
// Menu changes. These are called straight from the planner (not as form posts),
// return an error message if something went wrong, and refresh the page.
// ---------------------------------------------------------------------------

export async function addMenuItem(eventId: string, recipeId: string, course: Course) {
  if (!COURSES.some((c) => c.value === course)) return { error: "Unknown course." };
  const supabase = await createClient();
  // Only recipes you're allowed to see (security rules filter this read).
  const { data: recipe } = await supabase.from("recipe").select("id").eq("id", recipeId).maybeSingle();
  if (!recipe) return { error: "That recipe isn't available to your JSoc." };
  const { count } = await supabase
    .from("menu_item")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId);
  const { error } = await supabase
    .from("menu_item")
    .insert({ event_id: eventId, recipe_id: recipeId, course, position: count ?? 0 });
  if (error) return { error: error.message };
  refresh();
  return {};
}

export async function removeMenuItem(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("menu_item").delete().eq("id", id);
  if (error) return { error: error.message };
  refresh();
  return {};
}

/** How many people a dish is made for. null = everyone coming. */
export async function setMenuServings(id: string, servings: number | null) {
  if (servings != null && !(servings > 0)) return { error: "Servings should be more than 0." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("menu_item")
    .update({ servings_override: servings == null ? null : Math.round(servings) })
    .eq("id", id);
  if (error) return { error: error.message };
  refresh();
  return {};
}
