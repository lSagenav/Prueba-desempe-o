\set ON_ERROR_STOP on

begin;

create or replace function rw_get_user_profile()
returns table (
  rw_user_id uuid,
  rw_email text,
  rw_display_name text,
  rw_job_title text,
  rw_preferred_locale text
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    user_account.rw_user_id,
    user_account.rw_email::text,
    user_account.rw_display_name,
    user_account.rw_job_title,
    user_account.rw_preferred_locale
  from public.rw_users user_account
  where user_account.rw_user_id = public.rw_require_actor()
    and user_account.rw_is_active
$$;

revoke all on function rw_get_user_profile() from public;
grant execute on function rw_get_user_profile() to riwi_runtime;

commit;
