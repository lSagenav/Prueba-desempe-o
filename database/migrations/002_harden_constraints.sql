\set ON_ERROR_STOP on

begin;

alter table rw_channels
  drop constraint if exists rw_channels_name_check,
  add constraint rw_channels_name_check check (
    (rw_channel_type = 'direct' and rw_name is null)
    or (rw_channel_type = 'group' and rw_name is not null and btrim(rw_name) <> '')
  );

alter table rw_message_versions
  drop constraint if exists rw_message_versions_embedding_model_check,
  add constraint rw_message_versions_embedding_model_check check (
    (rw_embedding is null and rw_embedding_model is null)
    or (rw_embedding is not null and rw_embedding_model is not null
      and btrim(rw_embedding_model) <> '')
  );

alter table rw_ai_interactions
  drop constraint if exists rw_ai_interactions_answer_check,
  add constraint rw_ai_interactions_answer_check check (
    (rw_outcome = 'answered' and rw_answer is not null and btrim(rw_answer) <> '')
    or (rw_outcome <> 'answered' and rw_answer is null)
  );

create index if not exists rw_channel_members_channel_idx
  on rw_channel_members (rw_channel_id);

create index if not exists rw_refresh_tokens_replacement_idx
  on rw_refresh_tokens (rw_replaced_by_token_id)
  where rw_replaced_by_token_id is not null;

commit;
