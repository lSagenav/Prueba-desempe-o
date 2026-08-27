\set ON_ERROR_STOP on

begin;

create or replace function rw_search_users(
  rw_search_term text,
  rw_result_limit integer default 20
)
returns table (
  rw_user_id uuid,
  rw_email text,
  rw_display_name text,
  rw_job_title text
)
language plpgsql stable security definer
set search_path = pg_catalog, public
as $$
declare
  rw_actor_id uuid := public.rw_require_actor();
begin
  if rw_result_limit is null or rw_result_limit < 1 or rw_result_limit > 100 then
    raise exception using errcode = '22023', message = 'result limit must be between 1 and 100';
  end if;

  return query
  select user_account.rw_user_id, user_account.rw_email::text,
    user_account.rw_display_name, user_account.rw_job_title
  from public.rw_users user_account
  where user_account.rw_is_active
    and user_account.rw_user_id <> rw_actor_id
    and (
      rw_search_term is null or btrim(rw_search_term) = ''
      or user_account.rw_display_name ilike '%' || rw_search_term || '%'
      or user_account.rw_email ilike '%' || rw_search_term || '%'
    )
  order by user_account.rw_display_name, user_account.rw_user_id
  limit rw_result_limit;
end
$$;

create or replace function rw_open_direct_channel(rw_target_user_id uuid)
returns table (rw_channel_id uuid)
language plpgsql volatile security definer
set search_path = pg_catalog, public
as $$
declare
  rw_actor_id uuid := public.rw_require_actor();
  rw_existing_channel uuid;
  rw_channel uuid;
begin
  if rw_target_user_id = rw_actor_id then
    raise exception using errcode = '22023', message = 'cannot create a conversation with yourself';
  end if;
  if not exists (
    select 1 from public.rw_users
    where rw_user_id = rw_target_user_id and rw_is_active
  ) then
    raise exception using errcode = 'P0002', message = 'target user not found';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(least(rw_actor_id::text, rw_target_user_id::text)
      || ':' || greatest(rw_actor_id::text, rw_target_user_id::text), 0)
  );

  select channel.rw_channel_id
  into rw_existing_channel
  from public.rw_channels channel
  where channel.rw_channel_type = 'direct'
    and (select count(*) from public.rw_channel_members member
      where member.rw_channel_id = channel.rw_channel_id and member.rw_left_at is null) = 2
    and exists (select 1 from public.rw_channel_members member
      where member.rw_channel_id = channel.rw_channel_id and member.rw_user_id = rw_actor_id and member.rw_left_at is null)
    and exists (select 1 from public.rw_channel_members member
      where member.rw_channel_id = channel.rw_channel_id and member.rw_user_id = rw_target_user_id and member.rw_left_at is null)
  limit 1;

  if rw_existing_channel is not null then
    return query select rw_existing_channel;
    return;
  end if;

  insert into public.rw_channels (rw_channel_type, rw_created_by)
  values ('direct', rw_actor_id)
  returning rw_channels.rw_channel_id into rw_channel;

  insert into public.rw_channel_members (rw_channel_id, rw_user_id, rw_member_role)
  values (rw_channel, rw_actor_id, 'owner'), (rw_channel, rw_target_user_id, 'member');

  return query select rw_channel;
end
$$;

revoke all on function rw_search_users(text, integer) from public;
revoke all on function rw_open_direct_channel(uuid) from public;
grant execute on function rw_search_users(text, integer) to riwi_runtime;
grant execute on function rw_open_direct_channel(uuid) to riwi_runtime;

commit;
