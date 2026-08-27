\set ON_ERROR_STOP on

begin;

grant usage on type vector to riwi_runtime;
grant execute on function array_to_vector(real[], integer, boolean) to riwi_runtime;
grant execute on function vector_in(cstring, oid, integer) to riwi_runtime;

commit;
