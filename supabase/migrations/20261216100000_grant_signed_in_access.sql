-- Let signed-in users reach the tables at all.
-- New Supabase projects no longer grant table access to the "authenticated" role
-- automatically, so every query from the app was refused before the row-level
-- security rules even ran (the dashboard showed "not yet part of a JSoc").
-- Every table has RLS switched on, so the policies still decide which rows each
-- person can see or change. Signed-out visitors ("anon") still get nothing.
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Tables added by later migrations get the same access.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
