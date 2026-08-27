\set ON_ERROR_STOP on

begin;

create or replace function rw_store_message_embedding(
  rw_version_id uuid,
  rw_value text,
  rw_model text
)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.rw_store_message_embedding(
    rw_version_id,
    rw_value::vector(1536),
    rw_model
  );
end
$$;

create or replace function rw_retrieve_ai_context(
  rw_question_embedding text,
  rw_result_limit integer default 5,
  rw_minimum_similarity real default 0.25
)
returns table (
  rw_message_id uuid,
  rw_channel_id uuid,
  rw_author_id uuid,
  rw_author_name text,
  rw_content text,
  rw_created_at timestamptz,
  rw_similarity real
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  return query
  select *
  from public.rw_retrieve_ai_context(
    rw_question_embedding::vector(1536),
    rw_result_limit,
    rw_minimum_similarity
  );
end
$$;

revoke all on function rw_store_message_embedding(uuid, text, text) from public;
revoke all on function rw_retrieve_ai_context(text, integer, real) from public;
grant execute on function rw_store_message_embedding(uuid, text, text) to riwi_runtime;
grant execute on function rw_retrieve_ai_context(text, integer, real) to riwi_runtime;

commit;
