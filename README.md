# UJ-Cook

A web app for JSoc committee cooks to plan Friday night dinners and Shabbat lunches:
menus from their own and shared recipes, shopping lists sized to attendance and budget,
and an optional cooking schedule. Pilot: Leeds, Cambridge, Birmingham and Warwick JSocs; York, Bristol and Sheffield join for the demo.

Stack: Next.js (TypeScript) on Vercel, Supabase (PostgreSQL + Auth), Tailwind CSS.

## Run it locally

1. Install Node.js 20 or later.
2. Create a free project at [supabase.com](https://supabase.com).
3. In Supabase, open **SQL Editor** and run, in order:
   - `supabase/migrations/20261215000000_initial_schema.sql` (all tables and security rules)
   - `supabase/migrations/20261215010000_lessons_from_past_plans.sql` (additions from past planning sheets)
   - `supabase/migrations/20261215020000_lock_down_helper_functions.sql` (security hardening)
   - `supabase/migrations/20261216100000_grant_signed_in_access.sql` (lets signed-in users reach the tables; RLS still filters rows)
   - `supabase/migrations/20261216120000_recipe_course.sql` (starter/main/side/dessert on every recipe)
   - `supabase/migrations/20261216140000_events_and_price_book.sql` (event location and kashrut, item weights for costing)
   - `supabase/migrations/20261216160000_diets_extras_shopping.sql` (meal extras, shopping list changes, ticking)
   - `supabase/migrations/20261217120000_cooking_schedule.sql` (cooking days, schedule tasks, helpers, copying plans)
   - `supabase/migrations/20261220120000_demo_guests.sql` (no-login demo guests, admins can do everything)
   - `supabase/seed.sql` (the 7 JSocs and starter ingredients)
   - `supabase/seed_leeds_recipes.sql` (21 Leeds JSoc recipes, stored per person)
   - `supabase/seed_leeds_jsoc_recipes.sql` (19 more Leeds recipes from past FND and Shabbat lunch sheets)
   - `supabase/seed_price_book.sql` (a UJS-wide starting price for every ingredient)
   - `supabase/seed_extras_and_shops.sql` (supermarkets, Leeds' butcher and bakery, default extras)
4. In Supabase, open **Authentication > URL Configuration** and add
   `http://localhost:3000/auth/callback` as a redirect URL.
   For Google sign-in, also enable the Google provider under **Authentication > Providers**.
5. Copy `.env.example` to `.env.local` and paste your project URL, anon key and service role
   key from **Project Settings > API**. The service role key is only used on the server, to
   create demo accounts; on Vercel add it as `SUPABASE_SERVICE_ROLE_KEY`.
6. `npm install`, then `npm run dev`, and open http://localhost:3000.
7. After signing in once, give yourself access in the SQL Editor:
   ```sql
   update profile set is_ujs_admin = true where display_name = 'your@email';
   insert into membership (user_id, jsoc_id, role)
   select p.id, j.id, 'admin' from profile p, jsoc j
   where p.display_name = 'your@email' and j.name = 'Leeds JSoc';
   ```

## How the backend works

**Where data lives.** Everything is in one PostgreSQL database run by Supabase. Each table is
like a spreadsheet tab with fixed columns; rows link by IDs. The full list is in the migration
file, which is commented section by section and matches the "Data model" in the framework doc.

**Who can see what.** Security is enforced inside the database with *row-level security* (RLS).
Every table has rules ("policies") such as:

- a member sees their own JSoc's recipes, plus any recipe with `is_shared = true`;
- only cooks and admins of a JSoc can create or edit its recipes, events and lists;
- viewers can tick off shopping items and schedule tasks, but not change them.

Because the rules live in the database, a bug in a page cannot leak another JSoc's data.
The helper functions `is_member`, `can_edit`, `is_jsoc_admin` and `is_ujs_admin` keep the rules short.

**How a page gets data.** Pages under `src/app` run on the server. They call
`createClient()` from `src/lib/supabase/server.ts`, which forwards the user's login cookie to
Supabase, so every query runs *as that user* and RLS filters the results.
See `src/app/dashboard/page.tsx` for the simplest example.

**The demo sign-in.** The landing page (`src/app/page.tsx`) asks for an email and lists every
JSoc. Picking one runs `enterDemo` in `src/app/demo.ts`: it signs in to (or creates) a demo
account for that email, whose password is worked out on the server from the email and the
service role key, so nobody types or sets one. Demo accounts carry `app_metadata.demo`, and
`join_demo_jsoc` makes them a cook of the JSoc picked. Guests can do everything a cook can,
except edit or delete recipes they didn't add: the recipe rules check `is_guest()` and
`created_by`. The same email on any device gets the same account back. There's no email
check, so anyone who knows a guest's email can sign in as them; full accounts (like UJS
admins) can't be reached this way and sign in at `/login`, where admins
(`profile.is_ujs_admin`) can do everything in every JSoc.

**How sign-in works.** `src/app/login` offers Google, email + password, or an emailed one-time link.
Anyone can set or change a password at `/account/password` (linked from the dashboard), and
`/login/forgot` emails a reset link that signs you in and opens that page.
Supabase sends the user back to `src/app/auth/callback/route.ts`, which turns the one-time code
into a session cookie. `src/proxy.ts` runs before every request, keeps that session fresh,
and sends signed-out users to the JSoc picker at `/`. A database trigger creates a `profile` row on first sign-in.

## Project layout

```
supabase/migrations/   database schema and security rules (SQL)
supabase/seed*.sql     pilot JSocs, starter ingredients, Leeds recipes
src/proxy.ts           session refresh and sign-in redirect
src/lib/supabase/      database clients for server and browser code
src/app/               pages: / (landing), /login, /auth/callback, /dashboard
src/app/recipes/       recipe book: list + search, recipe page with headcount scaler,
                       add/edit form, and server actions that save, copy and delete
src/app/events/        events: list, new/edit form, and the menu planner with cost per head
src/app/events/[id]/schedule/  cooking schedule: cooking days, half-hour slots, drag-and-drop
                       dishes and tasks, people needed and assigned, ticks, staff rota,
                       autofill, copy from another event, and other events that week
src/app/events/[id]/copy/      copy a whole event plan (menu, extras, shopping changes,
                       to-dos, schedule) to a new date
src/app/prices/        price book: UJS estimates plus each JSoc's own prices
src/lib/recipes.ts     tag labels and the maths that scales a recipe to a headcount
src/lib/costing.ts     unit conversion, price lookup and the cost of a recipe or menu
src/lib/schedule.ts    slot maths and the autofill that builds and staffs a schedule
src/lib/events.ts      event labels and the reads the planner and price book share
src/lib/data.ts        shared database reads (your JSocs and roles, ingredient list)
src/lib/eventSummaries.ts  dishes, cost a head and progress for the home page and events list
src/components/        page frame (top bar, phone tab bar, account menu), icons, event rows and tags
src/app/globals.css    the look: colours, buttons, cards and form fields, all in one place
```

## The look

Colours and the shared building blocks live in `src/app/globals.css`: `btn btn-primary`,
`btn btn-secondary`, `card`, `field`, `chip` and `link`. Change one there and it changes everywhere.
Blue means "you can press this". Red, sky blue and green tags are only for meat, milk and parev,
and gold is only for progress. Phones get a tab bar along the bottom; laptops get links at the top.

The home page (`/dashboard`) opens on your next event with its three jobs: menu, shopping and
cooking. Those are also the three tabs on every event (`src/app/events/[id]/EventHeader.tsx`).

## The recipe book

- Every recipe has a **course** (starter/soup, main, side or dessert); the list is grouped by it,
  it can be filtered on, and the add/edit form requires it, ready for building menus.
- **/recipes** lists every recipe you may see: your JSocs' own, plus any another JSoc has
  marked "Share with other JSocs". Search matches dish names and ingredients; filters cover
  JSoc, meat/milk/parev, vegetarian/vegan and "free from" allergens.
- **/recipes/[id]** shows one recipe, credited to the JSoc that made it. Type a headcount and
  every amount rescales (amounts are stored per person, so 0.12 kg potatoes × 120 = 14.4 kg).
  Ingredients that need a hechsher get a link to KLBD's isitkosher.uk.
- Cooks and admins see **New recipe** and **Edit**. The form warns when the meat/milk/parev
  label or allergens don't match the ingredients. Another JSoc's shared recipe can be
  **copied** to your JSoc; the copy says which JSoc it's based on.

## Events and menus

- **/events** lists your JSocs' events, coming up first, with each menu's cost a head against budget.
- **New event**: FND, Shabbat lunch or other; date, serving time, expected attendance, total budget
  (it suggests £5.50 a head, in line with past Leeds FNDs), meat/milk/parev, location, and
  anonymised allergy notes.
- **/events/[id]** is the menu planner. Add dishes course by course from your recipes or shared
  ones. Each dish is scaled to the headcount (or a smaller number, e.g. a veggie main for 12),
  shows its scaled quantities and cost, and the side panel shows cost a head, a budget bar and
  kashrut warnings (a milk dish at a meat meal, or a menu mixing meat and milk).
- **Same again next week** copies an event, its menu and extras one week on.
- **Dietary needs**: the event form takes how many people are vegetarian, vegan, gluten free,
  or avoiding an allergen, plus other needs like kiwi. When adding a dish, the cook says who it's
  for; an alternative is sized to the groups that eat it and the main dish shrinks to match
  (120 coming, 12 vegetarian: chicken for 108). The side panel says which groups still need a
  dish in each course. Logic in `src/lib/diets.ts`.
- **Extras**: challah, grape juice, soft drinks and disposables, set per person (UJS defaults in
  `event_extra_template`, copied onto each new event) and included in the cost a head.

## The shopping list

`/events/[id]/shopping` (`src/lib/shopping.ts`) is worked out fresh from the menu and extras every
time, so it never goes out of date: each dish is scaled, the same ingredient is added up across
dishes, rounded up to whole packs and priced. Items are grouped by shop. Meat goes to the JSoc's
butcher and bakery items to its bakery (once added as shops), everything else to the event's main
shop. Cooks can change any item's shop, move a whole shop's items at once, mark items "have it",
change the number of packs, add items by hand and add local shops. Anyone in the JSoc can tick
items off. Only those changes are stored, in `shopping_item`. Print and "Copy for WhatsApp" are
on the page.

**How a dish is costed** (`src/lib/costing.ts`): each ingredient line is scaled to the headcount,
converted to the unit its price is in, and charged pro rata. 0.12 kg potatoes × 120 = 14.4 kg;
at £1.65 for 2.5 kg that is £9.50. Weights and volumes count as equal (1 ml ≈ 1 g), and items
bought by count use `ingredient.grams_each` (an onion ≈ 150 g). Whole-pack rounding comes with the
shopping list.

## The price book

- **/prices** shows every ingredient's UJS-wide estimate and your JSoc's own price, with Tesco
  and Sainsbury's search links to check today's price (neither shop has a public price feed).
- Cooks set their JSoc's price from receipts; menus use it instead of the UJS estimate.
  In the database a price with `jsoc_id` empty is the UJS estimate; one with a `jsoc_id` belongs
  to that JSoc, and the security rules only let its cooks change it.

## Install it on a phone

The site is an installable web app, so there's no App Store step.

- **iPhone:** open the site in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open it in Chrome, tap the ⋮ menu, then **Install app** (or Add to Home screen).

It then opens full screen with its own icon. In the home-screen app on iPhone, sign in with a
password: email sign-in links open in Safari, which keeps its login separate from the app.

The pieces: `src/app/manifest.ts` (name, colours, icons), `public/icons/` and
`src/app/apple-icon.png`, and `public/sw.js`, a small offline helper that shows
`public/offline.html` when there's no signal. Pages always load fresh from the network.

## Roadmap

Done: schema, security rules, sign-in, dashboard (week 1); recipe book (week 2);
price book (week 3); events and menus (week 4); shopping list (week 5).
Next: paste-to-import recipes (from week 3), cooking schedule and shared library (week 6), testing (week 7),
pilot launch (week 8).
