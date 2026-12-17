"use server";

// Server actions for events and their menus. They run on the server as the
// signed-in user, so the database's security rules still decide what's allowed
// (only cooks and admins of the event's JSoc can change it).
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { EVENT_TYPES, type EventType } from "@/lib/events";
import { COURSES, type Course, type Kashrut } from "@/lib/recipes";
import { parseDietCounts, type DietCounts } from "@/lib/diets";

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
  dietCounts: DietCounts;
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
    diet_counts: parseDietCounts(input.dietCounts),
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
    await addStandardExtras(supabase, id!, input.jsocId, input.type);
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

// Copy the usual extras (challah, grape juice, drinks, plates…) onto an event:
// the JSoc's own list if it has one, otherwise UJS's defaults.
async function addStandardExtras(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  jsocId: string,
  type: EventType,
) {
  const { data: templates } = await supabase
    .from("event_extra_template")
    .select("jsoc_id, ingredient_id, per_person, unit, position, event_types")
    .not("ingredient_id", "is", null)
    .order("position");
  const usable = (templates ?? []).filter(
    (t) => !t.event_types?.length || (t.event_types as string[]).includes(type),
  );
  const own = usable.filter((t) => t.jsoc_id === jsocId);
  const chosen = own.length ? own : usable.filter((t) => t.jsoc_id === null);
  if (!chosen.length) return { error: "No standard extras are set up yet." };
  const { error } = await supabase.from("event_extra").insert(
    chosen.map((t, i) => ({
      event_id: eventId,
      ingredient_id: t.ingredient_id,
      per_person: t.per_person,
      unit: t.unit,
      position: i,
    })),
  );
  return error ? { error: error.message } : {};
}

// Copy a whole event plan to a new date: the event's details plus whichever of
// its menu, extras, shopping list changes, to-dos and cooking schedule the cook
// picked. The copy happens in one database call, so it's all or nothing.
const PLAN_PARTS = ["menu", "extras", "shopping", "todos", "schedule"];

export async function copyEventPlan(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const id = String(formData.get("id"));
  const date = String(formData.get("date") ?? "");
  const attendance = Number(formData.get("attendance"));
  const title = String(formData.get("title") ?? "").trim().slice(0, 120);
  const parts = formData.getAll("parts").map(String).filter((p) => PLAN_PARTS.includes(p));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Pick a date for the new event." };
  if (!(attendance > 0)) return { error: "Say roughly how many people are coming." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("copy_event_plan", {
    p_source: id,
    p_date: date,
    p_title: title,
    p_attendance: Math.round(attendance),
    p_parts: parts,
  });
  if (error) return { error: error.code === "42501" ? "Only cooks and admins can copy this event." : error.message };
  redirect(`/events/${data}`);
}

// ---------------------------------------------------------------------------
// Menu changes. These are called straight from the planner (not as form posts),
// return an error message if something went wrong, and refresh the page.
// ---------------------------------------------------------------------------

export async function addMenuItem(eventId: string, recipeId: string, course: Course, dietTrack = "all") {
  if (!COURSES.some((c) => c.value === course)) return { error: "Unknown course." };
  if (!/^(all|vegetarian|vegan|gluten_free|allergen:[a-z_]+)$/.test(dietTrack))
    return { error: "Unknown dietary group." };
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
    .insert({ event_id: eventId, recipe_id: recipeId, course, position: count ?? 0, diet_track: dietTrack });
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

// ---------------------------------------------------------------------------
// Extras: challah, grape juice, drinks and disposables, sized per head.
// ---------------------------------------------------------------------------

export async function addExtras(eventId: string) {
  const supabase = await createClient();
  const { data: e } = await supabase.from("event").select("jsoc_id, type").eq("id", eventId).single();
  if (!e) return { error: "Event not found." };
  const res = await addStandardExtras(supabase, eventId, e.jsoc_id, e.type);
  if (res.error) return res;
  refresh();
  return {};
}

export async function addExtra(eventId: string, ingredientId: string, perPerson: number, unit: string) {
  if (!(perPerson >= 0)) return { error: "Enter an amount per person." };
  const supabase = await createClient();
  const { count } = await supabase
    .from("event_extra")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId);
  const { error } = await supabase
    .from("event_extra")
    .insert({ event_id: eventId, ingredient_id: ingredientId, per_person: perPerson, unit, position: count ?? 0 });
  if (error) return { error: error.code === "23505" ? "That's already on the list." : error.message };
  refresh();
  return {};
}

export async function setExtraPerPerson(id: string, perPerson: number) {
  if (!(perPerson >= 0) || perPerson > 1000) return { error: "Enter an amount per person." };
  const supabase = await createClient();
  const { error } = await supabase.from("event_extra").update({ per_person: perPerson }).eq("id", id);
  if (error) return { error: error.message };
  refresh();
  return {};
}

export async function removeExtra(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("event_extra").delete().eq("id", id);
  if (error) return { error: error.message };
  refresh();
  return {};
}
