\set ON_ERROR_STOP on
begin;

create or replace function rw_get_embedding_candidates(rw_requested_model text, rw_result_limit integer default 50)
returns table (rw_message_version_id uuid, rw_content text)
language plpgsql stable security definer set search_path = pg_catalog, public
as $$
begin
  perform public.rw_require_actor();
  if rw_requested_model is null or btrim(rw_requested_model) = '' then raise exception using errcode = '22023', message = 'embedding model is required'; end if;
  if rw_result_limit is null or rw_result_limit < 1 or rw_result_limit > 100 then raise exception using errcode = '22023', message = 'embedding candidate limit must be between 1 and 100'; end if;
  return query
  select version.rw_message_version_id, version.rw_content
  from public.rw_message_versions version
  join public.rw_messages message on message.rw_message_id = version.rw_message_id
  where message.rw_deleted_at is null
    and public.rw_is_active_channel_member(message.rw_channel_id)
    and (version.rw_embedding is null or version.rw_embedding_model <> rw_requested_model)
    and not exists (select 1 from public.rw_message_versions newer where newer.rw_message_id = version.rw_message_id and newer.rw_version_number > version.rw_version_number)
  order by message.rw_created_at desc, message.rw_message_id
  limit rw_result_limit;
end $$;

create or replace function rw_store_message_embedding(rw_version_id uuid, rw_value vector(1536), rw_model text)
returns void language plpgsql volatile security definer set search_path = pg_catalog, public
as $$
declare rw_updated integer;
begin
  perform public.rw_require_actor();
  if rw_value is null or rw_model is null or btrim(rw_model) = '' then raise exception using errcode = '22023', message = 'embedding and model are required'; end if;
  update public.rw_message_versions version set rw_embedding = rw_value, rw_embedding_model = rw_model
  from public.rw_messages message
  where version.rw_message_version_id = rw_version_id and message.rw_message_id = version.rw_message_id
    and message.rw_deleted_at is null and public.rw_is_active_channel_member(message.rw_channel_id)
    and not exists (select 1 from public.rw_message_versions newer where newer.rw_message_id = version.rw_message_id and newer.rw_version_number > version.rw_version_number);
  get diagnostics rw_updated = row_count;
  if rw_updated <> 1 then raise exception using errcode = '42501', message = 'message version is not available for embedding'; end if;
end $$;

create or replace function rw_record_ai_interaction(
  rw_question text, rw_answer text, rw_outcome text, rw_provider text, rw_model text,
  rw_input_tokens integer, rw_output_tokens integer, rw_message_ids uuid[], rw_similarities real[]
) returns uuid language plpgsql volatile security definer set search_path = pg_catalog, public
as $$
declare rw_actor_id uuid := public.rw_require_actor(); rw_interaction_id uuid; rw_index integer; rw_current_message_id uuid;
begin
  if coalesce(cardinality(rw_message_ids), 0) <> coalesce(cardinality(rw_similarities), 0) then raise exception using errcode = '22023', message = 'citation arrays must have equal length'; end if;
  if coalesce(cardinality(rw_message_ids), 0) > 20 then raise exception using errcode = '22023', message = 'too many citations'; end if;
  if coalesce(cardinality(rw_message_ids), 0) > 0 then
    for rw_index in 1..cardinality(rw_message_ids) loop
      rw_current_message_id := rw_message_ids[rw_index];
      if not exists (select 1 from public.rw_messages message where message.rw_message_id = rw_current_message_id and message.rw_deleted_at is null and public.rw_is_active_channel_member(message.rw_channel_id)) then raise exception using errcode = '42501', message = 'citation is not authorized'; end if;
    end loop;
  end if;
  insert into public.rw_ai_interactions (rw_user_id, rw_question, rw_answer, rw_outcome, rw_provider, rw_model, rw_input_tokens, rw_output_tokens)
  values (rw_actor_id, rw_question, rw_answer, rw_outcome, rw_provider, rw_model, rw_input_tokens, rw_output_tokens)
  returning rw_ai_interaction_id into rw_interaction_id;
  if coalesce(cardinality(rw_message_ids), 0) > 0 then
    for rw_index in 1..cardinality(rw_message_ids) loop
      insert into public.rw_ai_citations (rw_ai_interaction_id, rw_message_id, rw_rank, rw_similarity)
      values (rw_interaction_id, rw_message_ids[rw_index], rw_index, greatest(0, least(1, rw_similarities[rw_index])));
    end loop;
  end if;
  return rw_interaction_id;
end $$;

revoke all on function rw_get_embedding_candidates(text, integer) from public;
revoke all on function rw_store_message_embedding(uuid, vector, text) from public;
revoke all on function rw_record_ai_interaction(text, text, text, text, text, integer, integer, uuid[], real[]) from public;
grant execute on function rw_get_embedding_candidates(text, integer) to riwi_runtime;
grant execute on function rw_store_message_embedding(uuid, vector, text) to riwi_runtime;
grant execute on function rw_record_ai_interaction(text, text, text, text, text, integer, integer, uuid[], real[]) to riwi_runtime;
commit;
