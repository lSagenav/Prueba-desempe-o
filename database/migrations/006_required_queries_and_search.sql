\set ON_ERROR_STOP on

begin;

create or replace function rw_sync_message_search_vector()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  new.rw_search_vector := to_tsvector('simple', new.rw_content);

  if tg_op = 'UPDATE' and new.rw_content is distinct from old.rw_content then
    new.rw_embedding := null;
    new.rw_embedding_model := null;
  end if;

  return new;
end
$$;

drop trigger if exists rw_message_versions_search_vector_trigger on rw_message_versions;
create trigger rw_message_versions_search_vector_trigger
before insert or update of rw_content
on rw_message_versions
for each row
execute function rw_sync_message_search_vector();

update rw_message_versions
set rw_search_vector = to_tsvector('simple', rw_content)
where rw_search_vector is distinct from to_tsvector('simple', rw_content);

create index if not exists rw_message_versions_embedding_hnsw_idx
  on rw_message_versions
  using hnsw (rw_embedding vector_cosine_ops)
  where rw_embedding is not null;

create or replace function rw_get_channel_history(
  rw_requested_channel_id uuid,
  rw_page_size integer default 30,
  rw_before_sequence bigint default null
)
returns table (
  rw_message_id uuid,
  rw_sequence_number bigint,
  rw_author_id uuid,
  rw_author_name text,
  rw_content text,
  rw_delivery_status text,
  rw_created_at timestamptz,
  rw_edited_at timestamptz,
  rw_deleted_at timestamptz,
  rw_is_deleted boolean
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.rw_require_actor();

  if rw_page_size is null or rw_page_size < 1 or rw_page_size > 100 then
    raise exception using errcode = '22023', message = 'page size must be between 1 and 100';
  end if;

  if not public.rw_is_active_channel_member(rw_requested_channel_id) then
    raise exception using errcode = '42501', message = 'actor is not a channel member';
  end if;

  return query
  select
    message.rw_message_id,
    message.rw_sequence_number,
    message.rw_author_id,
    author.rw_display_name,
    case when message.rw_deleted_at is null then version.rw_content else null end,
    message.rw_delivery_status,
    message.rw_created_at,
    message.rw_edited_at,
    message.rw_deleted_at,
    message.rw_deleted_at is not null
  from public.rw_messages message
  join public.rw_users author on author.rw_user_id = message.rw_author_id
  left join lateral (
    select candidate.rw_content
    from public.rw_message_versions candidate
    where candidate.rw_message_id = message.rw_message_id
    order by candidate.rw_version_number desc
    limit 1
  ) version on true
  where message.rw_channel_id = rw_requested_channel_id
    and (rw_before_sequence is null or message.rw_sequence_number < rw_before_sequence)
  order by message.rw_sequence_number desc, message.rw_message_id desc
  limit rw_page_size;
end
$$;

create or replace function rw_search_messages(
  rw_search_term text,
  rw_result_limit integer default 20
)
returns table (
  rw_message_id uuid,
  rw_channel_id uuid,
  rw_sequence_number bigint,
  rw_author_name text,
  rw_highlighted_content text,
  rw_rank real,
  rw_created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  rw_query tsquery;
begin
  perform public.rw_require_actor();

  if rw_search_term is null or btrim(rw_search_term) = '' then
    raise exception using errcode = '22023', message = 'search term is required';
  end if;

  if rw_result_limit is null or rw_result_limit < 1 or rw_result_limit > 100 then
    raise exception using errcode = '22023', message = 'result limit must be between 1 and 100';
  end if;

  rw_query := websearch_to_tsquery('simple', rw_search_term);

  if numnode(rw_query) = 0 then
    return;
  end if;

  return query
  select
    message.rw_message_id,
    message.rw_channel_id,
    message.rw_sequence_number,
    author.rw_display_name,
    ts_headline(
      'simple',
      version.rw_content,
      rw_query,
      'StartSel=««, StopSel=»», MaxFragments=2, MaxWords=30, MinWords=10'
    ),
    ts_rank_cd(version.rw_search_vector, rw_query),
    message.rw_created_at
  from public.rw_message_versions version
  join public.rw_messages message on message.rw_message_id = version.rw_message_id
  join public.rw_users author on author.rw_user_id = message.rw_author_id
  where version.rw_search_vector @@ rw_query
    and message.rw_deleted_at is null
    and public.rw_is_active_channel_member(message.rw_channel_id)
    and not exists (
      select 1
      from public.rw_message_versions newer
      where newer.rw_message_id = version.rw_message_id
        and newer.rw_version_number > version.rw_version_number
    )
  order by
    ts_rank_cd(version.rw_search_vector, rw_query) desc,
    message.rw_created_at desc,
    message.rw_message_id desc
  limit rw_result_limit;
end
$$;

create or replace function rw_retrieve_ai_context(
  rw_question_embedding vector(1536),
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
  perform public.rw_require_actor();

  if rw_question_embedding is null then
    raise exception using errcode = '22023', message = 'question embedding is required';
  end if;

  if rw_result_limit is null or rw_result_limit < 1 or rw_result_limit > 20 then
    raise exception using errcode = '22023', message = 'context limit must be between 1 and 20';
  end if;

  if rw_minimum_similarity is null or rw_minimum_similarity < -1 or rw_minimum_similarity > 1 then
    raise exception using errcode = '22023', message = 'minimum similarity must be between -1 and 1';
  end if;

  return query
  select
    message.rw_message_id,
    message.rw_channel_id,
    message.rw_author_id,
    author.rw_display_name,
    version.rw_content,
    message.rw_created_at,
    (1 - (version.rw_embedding <=> rw_question_embedding))::real
  from public.rw_message_versions version
  join public.rw_messages message on message.rw_message_id = version.rw_message_id
  join public.rw_users author on author.rw_user_id = message.rw_author_id
  where version.rw_embedding is not null
    and message.rw_deleted_at is null
    and public.rw_is_active_channel_member(message.rw_channel_id)
    and not exists (
      select 1
      from public.rw_message_versions newer
      where newer.rw_message_id = version.rw_message_id
        and newer.rw_version_number > version.rw_version_number
    )
    and (1 - (version.rw_embedding <=> rw_question_embedding)) >= rw_minimum_similarity
  order by version.rw_embedding <=> rw_question_embedding
  limit rw_result_limit;
end
$$;

create or replace view rw_ai_usage_by_user
with (security_barrier = true)
as
select
  user_account.rw_user_id,
  user_account.rw_display_name,
  count(interaction.rw_ai_interaction_id)::bigint as rw_interaction_count,
  coalesce(sum(interaction.rw_input_tokens), 0)::bigint as rw_input_tokens,
  coalesce(sum(interaction.rw_output_tokens), 0)::bigint as rw_output_tokens,
  coalesce(sum(interaction.rw_input_tokens + interaction.rw_output_tokens), 0)::bigint as rw_total_tokens
from rw_users user_account
left join rw_ai_interactions interaction
  on interaction.rw_user_id = user_account.rw_user_id
group by user_account.rw_user_id, user_account.rw_display_name;

create or replace function rw_get_ai_usage()
returns table (
  rw_user_id uuid,
  rw_display_name text,
  rw_interaction_count bigint,
  rw_input_tokens bigint,
  rw_output_tokens bigint,
  rw_total_tokens bigint
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  rw_actor_id uuid := public.rw_require_actor();
begin
  return query
  select
    usage.rw_user_id,
    usage.rw_display_name,
    usage.rw_interaction_count,
    usage.rw_input_tokens,
    usage.rw_output_tokens,
    usage.rw_total_tokens
  from public.rw_ai_usage_by_user usage
  where usage.rw_user_id = rw_actor_id;
end
$$;

revoke all on function rw_sync_message_search_vector() from public;
revoke all on function rw_get_channel_history(uuid, integer, bigint) from public;
revoke all on function rw_search_messages(text, integer) from public;
revoke all on function rw_retrieve_ai_context(vector, integer, real) from public;
revoke all on function rw_get_ai_usage() from public;
revoke all on rw_ai_usage_by_user from public;

grant execute on function rw_get_channel_history(uuid, integer, bigint) to riwi_runtime;
grant execute on function rw_search_messages(text, integer) to riwi_runtime;
grant execute on function rw_retrieve_ai_context(vector, integer, real) to riwi_runtime;
grant execute on function rw_get_ai_usage() to riwi_runtime;
grant usage on type vector to riwi_runtime;
grant execute on function array_to_vector(real[], integer, boolean) to riwi_runtime;
grant execute on function vector_in(cstring, oid, integer) to riwi_runtime;

commit;
