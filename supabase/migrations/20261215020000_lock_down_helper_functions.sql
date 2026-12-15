-- Security hardening flagged by the Supabase security advisor.
-- The helper functions are SECURITY DEFINER, so nobody signed out should be able to call them
-- directly through the API. Signed-in users still need them, because every RLS policy uses them.
-- handle_new_user only runs as the sign-up trigger, so no API role needs to call it.

revoke execute on function public.handle_new_user() from public, anon, authenticated;

revoke execute on function public.is_member(uuid) from public, anon;
revoke execute on function public.can_edit(uuid) from public, anon;
revoke execute on function public.is_jsoc_admin(uuid) from public, anon;
revoke execute on function public.is_ujs_admin() from public, anon;

grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.can_edit(uuid) to authenticated;
grant execute on function public.is_jsoc_admin(uuid) to authenticated;
grant execute on function public.is_ujs_admin() to authenticated;
