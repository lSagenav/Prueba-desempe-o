\set ON_ERROR_STOP on

begin;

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
    rw_message_id, rw_version_number, rw_content, rw_created_at
  ) values (
    rw_requested_message_id, rw_next_version, rw_requested_content, rw_changed_at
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

revoke all on function rw_edit_message(uuid, text) from public;
revoke all on function rw_delete_message(uuid) from public;
grant execute on function rw_edit_message(uuid, text) to riwi_runtime;
grant execute on function rw_delete_message(uuid) to riwi_runtime;

commit;
