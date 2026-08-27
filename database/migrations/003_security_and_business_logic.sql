\set ON_ERROR_STOP on

begin;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'riwi_runtime') then
    create role riwi_runtime
      login
      nosuperuser
      nocreatedb
      nocreaterole
      noinherit
      nobypassrls;
  end if;
end
$$;

select format('alter role riwi_runtime password %L', :'app_db_password') \gexec
alter role riwi_runtime set timezone to 'UTC';
alter role riwi_runtime set statement_timeout to '10s';
alter role riwi_runtime set lock_timeout to '3s';

revoke create on schema public from public;
revoke all on all tables in schema public from public;
revoke all on all functions in schema public from public;
grant connect on database :DBNAME to riwi_runtime;
grant usage on schema public to riwi_runtime;

create or replace function rw_current_user_id()
returns uuid
language sql
stable
security invoker
set search_path = pg_catalog
as $$
  select nullif(current_setting('app.current_user_id', true), '')::uuid
$$;

create or replace function rw_require_actor()
returns uuid
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  rw_actor_id uuid := public.rw_current_user_id();
begin
  if rw_actor_id is null then
    raise exception using
      errcode = '28000',
      message = 'authenticated actor is required';
  end if;

  if not exists (
    select 1
    from public.rw_users
    where rw_user_id = rw_actor_id
      and rw_is_active
  ) then
    raise exception using
      errcode = '28000',
      message = 'authenticated actor is inactive or unknown';
  end if;

  return rw_actor_id;
end
$$;

create or replace function rw_set_actor(rw_actor_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
begin
  if rw_actor_id is null or not exists (
    select 1
    from public.rw_users
    where rw_user_id = rw_actor_id
      and rw_is_active
  ) then
    raise exception using
      errcode = '28000',
      message = 'cannot set an inactive or unknown actor';
  end if;

  perform set_config('app.current_user_id', rw_actor_id::text, true);
  return rw_actor_id;
end
$$;

create or replace function rw_is_active_channel_member(rw_requested_channel_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.rw_channel_members
    where rw_channel_id = rw_requested_channel_id
      and rw_user_id = public.rw_current_user_id()
      and rw_left_at is null
  )
$$;

create or replace function rw_can_access_message(rw_requested_message_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.rw_messages
    where rw_message_id = rw_requested_message_id
      and public.rw_is_active_channel_member(rw_channel_id)
  )
$$;

alter table rw_channels enable row level security;
alter table rw_channels force row level security;
alter table rw_messages enable row level security;
alter table rw_messages force row level security;
alter table rw_message_versions enable row level security;
alter table rw_message_versions force row level security;

drop policy if exists rw_channels_member_select_policy on rw_channels;
create policy rw_channels_member_select_policy
  on rw_channels
  for select
  to riwi_runtime
  using ((select public.rw_is_active_channel_member(rw_channel_id)));

drop policy if exists rw_messages_member_select_policy on rw_messages;
create policy rw_messages_member_select_policy
  on rw_messages
  for select
  to riwi_runtime
  using ((select public.rw_is_active_channel_member(rw_channel_id)));

drop policy if exists rw_message_versions_member_select_policy on rw_message_versions;
create policy rw_message_versions_member_select_policy
  on rw_message_versions
  for select
  to riwi_runtime
  using ((select public.rw_can_access_message(rw_message_id)));

grant select on rw_channels, rw_messages, rw_message_versions to riwi_runtime;

create or replace view rw_user_conversations
with (security_barrier = true)
as
select
  channel.rw_channel_id,
  channel.rw_channel_type,
  case
    when channel.rw_channel_type = 'group' then channel.rw_name
    else coalesce(other_user.rw_display_name, 'Direct conversation')
  end as rw_display_name,
  channel.rw_archived_at,
  last_message.rw_message_id as rw_last_message_id,
  last_version.rw_content as rw_last_message_content,
  last_message.rw_created_at as rw_last_message_at,
  coalesce(unread.rw_unread_count, 0) as rw_unread_count
from rw_channels channel
join rw_channel_members actor_membership
  on actor_membership.rw_channel_id = channel.rw_channel_id
 and actor_membership.rw_user_id = public.rw_current_user_id()
 and actor_membership.rw_left_at is null
left join lateral (
  select user_account.rw_display_name
  from rw_channel_members membership
  join rw_users user_account on user_account.rw_user_id = membership.rw_user_id
  where membership.rw_channel_id = channel.rw_channel_id
    and membership.rw_user_id <> public.rw_current_user_id()
    and membership.rw_left_at is null
  order by membership.rw_joined_at, membership.rw_user_id
  limit 1
) other_user on true
left join lateral (
  select message.rw_message_id, message.rw_created_at
  from rw_messages message
  where message.rw_channel_id = channel.rw_channel_id
    and message.rw_deleted_at is null
  order by message.rw_sequence_number desc, message.rw_message_id desc
  limit 1
) last_message on true
left join lateral (
  select version.rw_content
  from rw_message_versions version
  where version.rw_message_id = last_message.rw_message_id
  order by version.rw_version_number desc
  limit 1
) last_version on true
left join lateral (
  select count(*)::bigint as rw_unread_count
  from rw_messages message
  left join rw_message_receipts receipt
    on receipt.rw_message_id = message.rw_message_id
   and receipt.rw_user_id = public.rw_current_user_id()
  where message.rw_channel_id = channel.rw_channel_id
    and message.rw_author_id <> public.rw_current_user_id()
    and message.rw_deleted_at is null
    and (receipt.rw_message_receipt_id is null or receipt.rw_receipt_status <> 'read')
) unread on true;

revoke all on rw_user_conversations from public;
grant select on rw_user_conversations to riwi_runtime;

create or replace function rw_send_message(
  rw_requested_channel_id uuid,
  rw_requested_content text
)
returns table (
  rw_message_id uuid,
  rw_sequence_number bigint,
  rw_delivery_status text,
  rw_created_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  rw_actor_id uuid := public.rw_require_actor();
  rw_next_sequence bigint;
  rw_new_message_id uuid;
  rw_new_created_at timestamptz;
  rw_archived_at timestamptz;
begin
  if rw_requested_content is null or btrim(rw_requested_content) = '' then
    raise exception using errcode = '22023', message = 'message content is required';
  end if;

  select channel.rw_archived_at
  into rw_archived_at
  from public.rw_channels channel
  where channel.rw_channel_id = rw_requested_channel_id
  for share;

  if not found then
    raise exception using errcode = 'P0002', message = 'channel not found';
  end if;

  if rw_archived_at is not null then
    raise exception using errcode = '55000', message = 'channel is archived';
  end if;

  if not public.rw_is_active_channel_member(rw_requested_channel_id) then
    raise exception using errcode = '42501', message = 'actor is not a channel member';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(rw_requested_channel_id::text, 0));

  select coalesce(max(message.rw_sequence_number), 0) + 1
  into rw_next_sequence
  from public.rw_messages message
  where message.rw_channel_id = rw_requested_channel_id;

  insert into public.rw_messages (
    rw_channel_id,
    rw_author_id,
    rw_sequence_number,
    rw_delivery_status
  ) values (
    rw_requested_channel_id,
    rw_actor_id,
    rw_next_sequence,
    'sent'
  )
  returning public.rw_messages.rw_message_id, public.rw_messages.rw_created_at
  into rw_new_message_id, rw_new_created_at;

  insert into public.rw_message_versions (
    rw_message_id,
    rw_version_number,
    rw_content
  ) values (
    rw_new_message_id,
    1,
    rw_requested_content
  );

  return query select rw_new_message_id, rw_next_sequence, 'sent'::text, rw_new_created_at;
end
$$;

create or replace function rw_edit_message(
  rw_requested_message_id uuid,
  rw_requested_content text
)
returns table (
  rw_message_id uuid,
  rw_version_number integer,
  rw_edited_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  rw_actor_id uuid := public.rw_require_actor();
  rw_message rw_messages%rowtype;
  rw_next_version integer;
  rw_changed_at timestamptz;
begin
  if rw_requested_content is null or btrim(rw_requested_content) = '' then
    raise exception using errcode = '22023', message = 'message content is required';
  end if;

  select * into rw_message
  from public.rw_messages
  where public.rw_messages.rw_message_id = rw_requested_message_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'message not found';
  end if;

  if rw_message.rw_author_id <> rw_actor_id
    or not public.rw_is_active_channel_member(rw_message.rw_channel_id) then
    raise exception using errcode = '42501', message = 'actor cannot edit this message';
  end if;

  if rw_message.rw_deleted_at is not null then
    raise exception using errcode = '55000', message = 'deleted messages cannot be edited';
  end if;

  rw_changed_at := greatest(clock_timestamp(), rw_message.rw_created_at);

  select max(version.rw_version_number) + 1
  into rw_next_version
  from public.rw_message_versions version
  where version.rw_message_id = rw_requested_message_id;

  insert into public.rw_message_versions (
    rw_message_id,
    rw_version_number,
    rw_content,
    rw_created_at
  ) values (
    rw_requested_message_id,
    rw_next_version,
    rw_requested_content,
    rw_changed_at
  );

  update public.rw_messages
  set rw_edited_at = rw_changed_at
  where public.rw_messages.rw_message_id = rw_requested_message_id;

  return query select rw_requested_message_id, rw_next_version, rw_changed_at;
end
$$;

create or replace function rw_delete_message(rw_requested_message_id uuid)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  rw_actor_id uuid := public.rw_require_actor();
  rw_message rw_messages%rowtype;
  rw_changed_at timestamptz;
begin
  select * into rw_message
  from public.rw_messages
  where public.rw_messages.rw_message_id = rw_requested_message_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'message not found';
  end if;

  if rw_message.rw_author_id <> rw_actor_id
    or not public.rw_is_active_channel_member(rw_message.rw_channel_id) then
    raise exception using errcode = '42501', message = 'actor cannot delete this message';
  end if;

  rw_changed_at := greatest(clock_timestamp(), rw_message.rw_created_at);

  if rw_message.rw_deleted_at is null then
    update public.rw_messages
    set rw_deleted_at = rw_changed_at
    where public.rw_messages.rw_message_id = rw_requested_message_id;
  else
    rw_changed_at := rw_message.rw_deleted_at;
  end if;

  return rw_changed_at;
end
$$;

create or replace procedure rw_search_users(
  rw_search_term text,
  rw_result_limit integer,
  inout rw_results refcursor
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.rw_require_actor();

  if rw_result_limit is null or rw_result_limit < 1 or rw_result_limit > 100 then
    raise exception using errcode = '22023', message = 'result limit must be between 1 and 100';
  end if;

  open rw_results for
    select
      user_account.rw_user_id,
      user_account.rw_display_name,
      user_account.rw_job_title
    from public.rw_users user_account
    where user_account.rw_is_active
      and (
        rw_search_term is null
        or btrim(rw_search_term) = ''
        or user_account.rw_display_name ilike '%' || rw_search_term || '%'
        or user_account.rw_email ilike '%' || rw_search_term || '%'
      )
    order by user_account.rw_display_name, user_account.rw_user_id
    limit rw_result_limit;
end
$$;

create or replace procedure rw_manage_user(
  rw_action text,
  rw_target_user_id uuid,
  rw_display_name text default null,
  rw_job_title text default null,
  rw_preferred_locale text default null
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  rw_actor_id uuid := public.rw_require_actor();
begin
  if rw_target_user_id <> rw_actor_id then
    raise exception using errcode = '42501', message = 'users can only manage their own profile';
  end if;

  if rw_action = 'edit' then
    if rw_display_name is null or btrim(rw_display_name) = ''
      or rw_job_title is null or btrim(rw_job_title) = ''
      or rw_preferred_locale not in ('es', 'en') then
      raise exception using errcode = '22023', message = 'valid profile fields are required';
    end if;

    update public.rw_users
    set
      rw_display_name = rw_manage_user.rw_display_name,
      rw_job_title = rw_manage_user.rw_job_title,
      rw_preferred_locale = rw_manage_user.rw_preferred_locale,
      rw_updated_at = clock_timestamp()
    where rw_user_id = rw_target_user_id;
  elsif rw_action = 'delete' then
    update public.rw_users
    set
      rw_is_active = false,
      rw_updated_at = clock_timestamp()
    where rw_user_id = rw_target_user_id;
  else
    raise exception using errcode = '22023', message = 'action must be edit or delete';
  end if;

  if not found then
    raise exception using errcode = 'P0002', message = 'user not found';
  end if;
end
$$;

revoke all on function rw_current_user_id() from public;
revoke all on function rw_require_actor() from public;
revoke all on function rw_set_actor(uuid) from public;
revoke all on function rw_is_active_channel_member(uuid) from public;
revoke all on function rw_can_access_message(uuid) from public;
revoke all on function rw_send_message(uuid, text) from public;
revoke all on function rw_edit_message(uuid, text) from public;
revoke all on function rw_delete_message(uuid) from public;
revoke all on procedure rw_search_users(text, integer, refcursor) from public;
revoke all on procedure rw_manage_user(text, uuid, text, text, text) from public;

grant execute on function rw_current_user_id() to riwi_runtime;
grant execute on function rw_set_actor(uuid) to riwi_runtime;
grant execute on function rw_is_active_channel_member(uuid) to riwi_runtime;
grant execute on function rw_can_access_message(uuid) to riwi_runtime;
grant execute on function rw_send_message(uuid, text) to riwi_runtime;
grant execute on function rw_edit_message(uuid, text) to riwi_runtime;
grant execute on function rw_delete_message(uuid) to riwi_runtime;
grant execute on procedure rw_search_users(text, integer, refcursor) to riwi_runtime;
grant execute on procedure rw_manage_user(text, uuid, text, text, text) to riwi_runtime;

alter default privileges in schema public revoke all on tables from public;
alter default privileges in schema public revoke all on functions from public;

commit;
