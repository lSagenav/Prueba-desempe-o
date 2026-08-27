\set ON_ERROR_STOP on

begin;

-- Bruno is not a member of the Carla–Diego private channel.
select public.rw_set_actor('10000000-0000-4000-8000-000000000002'::uuid);

do $$
begin
  begin
    perform *
    from public.rw_get_channel_history(
      '20000000-0000-4000-8000-000000000003'::uuid,
      30,
      null
    );
    raise exception 'non-member was allowed to read a private channel';
  exception
    when sqlstate '42501' then
      raise notice 'PASS: non-member access was rejected by PostgreSQL';
  end;
end
$$;

do $$
declare
  rw_visible_messages integer;
begin
  select count(*)::integer
  into rw_visible_messages
  from public.rw_messages
  where rw_channel_id = '20000000-0000-4000-8000-000000000003'::uuid;

  if rw_visible_messages <> 0 then
    raise exception 'private messages leaked through RLS: % rows', rw_visible_messages;
  end if;

  raise notice 'PASS: private messages are not returned to a non-member';
end
$$;

rollback;
