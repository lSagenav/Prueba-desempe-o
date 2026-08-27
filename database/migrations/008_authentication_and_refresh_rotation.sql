\set ON_ERROR_STOP on

begin;

create or replace function rw_find_user_for_auth(rw_requested_email text)
returns table (
  rw_user_id uuid,
  rw_email text,
  rw_password_hash text,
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
    user_account.rw_password_hash,
    user_account.rw_display_name,
    user_account.rw_job_title,
    user_account.rw_preferred_locale
  from public.rw_users user_account
  where user_account.rw_email = btrim(rw_requested_email)::citext
    and user_account.rw_is_active
  limit 1
$$;

create or replace function rw_store_refresh_token(
  rw_requested_token_id uuid,
  rw_requested_user_id uuid,
  rw_requested_token_hash text,
  rw_requested_family_id uuid,
  rw_requested_expires_at timestamptz
)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
begin
  if not exists (
    select 1 from public.rw_users
    where rw_user_id = rw_requested_user_id and rw_is_active
  ) then
    raise exception using errcode = '28000', message = 'invalid credentials';
  end if;

  insert into public.rw_refresh_tokens (
    rw_refresh_token_id,
    rw_user_id,
    rw_token_hash,
    rw_token_family_id,
    rw_expires_at
  ) values (
    rw_requested_token_id,
    rw_requested_user_id,
    rw_requested_token_hash,
    rw_requested_family_id,
    rw_requested_expires_at
  );
end
$$;

create or replace function rw_rotate_refresh_token(
  rw_presented_token_hash text,
  rw_new_token_id uuid,
  rw_new_token_hash text,
  rw_new_expires_at timestamptz
)
returns table (
  rw_status text,
  rw_user_id uuid,
  rw_email text,
  rw_display_name text,
  rw_job_title text,
  rw_preferred_locale text,
  rw_token_family_id uuid
)
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  rw_current_token rw_refresh_tokens%rowtype;
begin
  select * into rw_current_token
  from public.rw_refresh_tokens token_record
  where token_record.rw_token_hash = rw_presented_token_hash
  for update;

  if not found then
    return query select 'invalid'::text, null::uuid, null::text, null::text,
      null::text, null::text, null::uuid;
    return;
  end if;

  if rw_current_token.rw_revoked_at is not null then
    update public.rw_refresh_tokens token_record
    set rw_revoked_at = coalesce(token_record.rw_revoked_at, clock_timestamp())
    where token_record.rw_user_id = rw_current_token.rw_user_id
      and token_record.rw_token_family_id = rw_current_token.rw_token_family_id;

    return query select 'reuse_detected'::text, null::uuid, null::text, null::text,
      null::text, null::text, null::uuid;
    return;
  end if;

  if rw_current_token.rw_expires_at <= clock_timestamp() then
    update public.rw_refresh_tokens token_record
    set rw_revoked_at = clock_timestamp()
    where token_record.rw_refresh_token_id = rw_current_token.rw_refresh_token_id;

    return query select 'expired'::text, null::uuid, null::text, null::text,
      null::text, null::text, null::uuid;
    return;
  end if;

  if not exists (
    select 1 from public.rw_users
    where public.rw_users.rw_user_id = rw_current_token.rw_user_id
      and public.rw_users.rw_is_active
  ) then
    update public.rw_refresh_tokens token_record
    set rw_revoked_at = coalesce(token_record.rw_revoked_at, clock_timestamp())
    where token_record.rw_user_id = rw_current_token.rw_user_id
      and token_record.rw_token_family_id = rw_current_token.rw_token_family_id;

    return query select 'inactive'::text, null::uuid, null::text, null::text,
      null::text, null::text, null::uuid;
    return;
  end if;

  insert into public.rw_refresh_tokens (
    rw_refresh_token_id,
    rw_user_id,
    rw_token_hash,
    rw_token_family_id,
    rw_expires_at
  ) values (
    rw_new_token_id,
    rw_current_token.rw_user_id,
    rw_new_token_hash,
    rw_current_token.rw_token_family_id,
    rw_new_expires_at
  );

  update public.rw_refresh_tokens token_record
  set
    rw_revoked_at = clock_timestamp(),
    rw_replaced_by_token_id = rw_new_token_id
  where token_record.rw_refresh_token_id = rw_current_token.rw_refresh_token_id;

  return query
  select
    'rotated'::text,
    user_account.rw_user_id,
    user_account.rw_email::text,
    user_account.rw_display_name,
    user_account.rw_job_title,
    user_account.rw_preferred_locale,
    rw_current_token.rw_token_family_id
  from public.rw_users user_account
  where user_account.rw_user_id = rw_current_token.rw_user_id;
end
$$;

create or replace function rw_revoke_refresh_family(
  rw_presented_token_hash text,
  rw_expected_user_id uuid
)
returns boolean
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  rw_token rw_refresh_tokens%rowtype;
begin
  select * into rw_token
  from public.rw_refresh_tokens token_record
  where token_record.rw_token_hash = rw_presented_token_hash
  for update;

  if not found or rw_token.rw_user_id <> rw_expected_user_id then
    return false;
  end if;

  update public.rw_refresh_tokens
  set rw_revoked_at = coalesce(rw_revoked_at, clock_timestamp())
  where rw_user_id = rw_token.rw_user_id
    and rw_token_family_id = rw_token.rw_token_family_id;

  return true;
end
$$;

revoke all on function rw_find_user_for_auth(text) from public;
revoke all on function rw_store_refresh_token(uuid, uuid, text, uuid, timestamptz) from public;
revoke all on function rw_rotate_refresh_token(text, uuid, text, timestamptz) from public;
revoke all on function rw_revoke_refresh_family(text, uuid) from public;

grant execute on function rw_find_user_for_auth(text) to riwi_runtime;
grant execute on function rw_store_refresh_token(uuid, uuid, text, uuid, timestamptz) to riwi_runtime;
grant execute on function rw_rotate_refresh_token(text, uuid, text, timestamptz) to riwi_runtime;
grant execute on function rw_revoke_refresh_family(text, uuid) to riwi_runtime;

commit;
