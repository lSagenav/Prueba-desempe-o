\set ON_ERROR_STOP on

begin;

grant execute on function rw_is_active_channel_member(uuid) to riwi_runtime;
grant execute on function rw_can_access_message(uuid) to riwi_runtime;

commit;
