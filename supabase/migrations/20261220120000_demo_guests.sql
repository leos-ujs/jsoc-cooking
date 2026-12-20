-- Demo mode: no login, just pick your JSoc.
--
-- Visitors choose a JSoc on the landing page. The app signs them in with a
-- Supabase *anonymous* account (a real user id, no email or password; their
-- token carries is_anonymous = true) and makes them a cook of that JSoc.
-- Guests can use everything a cook can, except that they may only edit or
-- delete recipes they created themselves.
--
-- UJS admins (profile.is_ujs_admin) sign in with a real account and can now do
-- everything in every JSoc, without needing a membership row.
--
-- Needs "Allow anonymous sign-ins" switched on in Supabase:
-- Authentication > Sign In / Providers.

-- 1. Is the person asking a guest (anonymous account)?
create or replace function is_guest() returns boolean
language sql stable set search_path = public as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
$$;
revoke execute on function is_guest() from public, anon;
grant execute on function is_guest() to authenticated;

-- 2. UJS admins count as a member, cook and admin of every JSoc.
--    ("create or replace" keeps the grants from the earlier migrations.)
create or replace function is_member(j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_ujs_admin()
      or exists (select 1 from membership where jsoc_id = j and user_id = auth.uid());
$$;

create or replace function can_edit(j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_ujs_admin()
      or exists (select 1 from membership
                 where jsoc_id = j and user_id = auth.uid() and role in ('admin','cook'));
$$;

create or replace function is_jsoc_admin(j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_ujs_admin()
      or exists (select 1 from membership
                 where jsoc_id = j and user_id = auth.uid() and role = 'admin');
$$;

-- 3. Recipes: cooks add recipes to their JSoc; guests change only their own.
drop policy "cooks write recipes" on recipe;
create policy "cooks add recipes" on recipe for insert to authenticated
  with check (can_edit(owner_jsoc_id) and (not is_guest() or created_by = auth.uid()));
create policy "cooks edit recipes" on recipe for update to authenticated
  using (can_edit(owner_jsoc_id) and (not is_guest() or created_by = auth.uid()))
  with check (can_edit(owner_jsoc_id) and (not is_guest() or created_by = auth.uid()));
create policy "cooks delete recipes" on recipe for delete to authenticated
  using (can_edit(owner_jsoc_id) and (not is_guest() or created_by = auth.uid()));

-- Ingredient lines and method steps follow their recipe.
drop policy "cooks write recipe lines" on recipe_ingredient;
create policy "cooks write recipe lines" on recipe_ingredient for all to authenticated
  using (exists (select 1 from recipe r where r.id = recipe_id and can_edit(r.owner_jsoc_id)
                 and (not is_guest() or r.created_by = auth.uid())))
  with check (exists (select 1 from recipe r where r.id = recipe_id and can_edit(r.owner_jsoc_id)
                      and (not is_guest() or r.created_by = auth.uid())));

drop policy "cooks write recipe steps" on recipe_step;
create policy "cooks write recipe steps" on recipe_step for all to authenticated
  using (exists (select 1 from recipe r where r.id = recipe_id and can_edit(r.owner_jsoc_id)
                 and (not is_guest() or r.created_by = auth.uid())))
  with check (exists (select 1 from recipe r where r.id = recipe_id and can_edit(r.owner_jsoc_id)
                      and (not is_guest() or r.created_by = auth.uid())));

-- 4. The landing page lists JSocs before anyone is signed in.
grant select on jsoc to anon;
create policy "anyone reads jsocs" on jsoc for select to anon using (true);

-- 5. A guest picks (or switches) their JSoc. Only anonymous accounts may call
--    this, so a real account can't make itself a cook anywhere.
create or replace function join_demo_jsoc(p_jsoc uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not is_guest() then
    raise exception 'Only demo guests can pick a JSoc';
  end if;
  if not exists (select 1 from jsoc where id = p_jsoc) then
    raise exception 'No such JSoc';
  end if;
  insert into profile (id) values (auth.uid()) on conflict (id) do nothing;
  delete from membership where user_id = auth.uid();
  insert into membership (user_id, jsoc_id, role) values (auth.uid(), p_jsoc, 'cook');
end;
$$;
revoke execute on function join_demo_jsoc(uuid) from public, anon;
grant execute on function join_demo_jsoc(uuid) to authenticated;
