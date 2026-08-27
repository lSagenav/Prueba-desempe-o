\set ON_ERROR_STOP on

begin;

create extension if not exists pgcrypto;
create extension if not exists citext;
create extension if not exists vector;

create table if not exists rw_users (
  rw_user_id uuid primary key default gen_random_uuid(),
  rw_email citext not null,
  rw_password_hash text not null,
  rw_display_name text not null,
  rw_job_title text not null,
  rw_preferred_locale text not null default 'es',
  rw_is_active boolean not null default true,
  rw_created_at timestamptz not null default now(),
  rw_updated_at timestamptz not null default now(),
  constraint rw_users_email_unique unique (rw_email),
  constraint rw_users_email_not_blank_check check (btrim(rw_email::text) <> ''),
  constraint rw_users_password_hash_not_blank_check check (btrim(rw_password_hash) <> ''),
  constraint rw_users_display_name_not_blank_check check (btrim(rw_display_name) <> ''),
  constraint rw_users_job_title_not_blank_check check (btrim(rw_job_title) <> ''),
  constraint rw_users_preferred_locale_check check (rw_preferred_locale in ('es', 'en')),
  constraint rw_users_updated_at_check check (rw_updated_at >= rw_created_at)
);

create table if not exists rw_channels (
  rw_channel_id uuid primary key default gen_random_uuid(),
  rw_channel_type text not null,
  rw_name text,
  rw_created_by uuid not null,
  rw_created_at timestamptz not null default now(),
  rw_updated_at timestamptz not null default now(),
  rw_archived_at timestamptz,
  constraint rw_channels_created_by_fk foreign key (rw_created_by)
    references rw_users (rw_user_id) on delete restrict,
  constraint rw_channels_type_check check (rw_channel_type in ('direct', 'group')),
  constraint rw_channels_name_check check (
    (rw_channel_type = 'direct' and rw_name is null)
    or (rw_channel_type = 'group' and rw_name is not null and btrim(rw_name) <> '')
  ),
  constraint rw_channels_updated_at_check check (rw_updated_at >= rw_created_at),
  constraint rw_channels_archived_at_check check (
    rw_archived_at is null or rw_archived_at >= rw_created_at
  )
);

create table if not exists rw_channel_members (
  rw_channel_member_id uuid primary key default gen_random_uuid(),
  rw_channel_id uuid not null,
  rw_user_id uuid not null,
  rw_member_role text not null default 'member',
  rw_joined_at timestamptz not null default now(),
  rw_left_at timestamptz,
  constraint rw_channel_members_channel_fk foreign key (rw_channel_id)
    references rw_channels (rw_channel_id) on delete restrict,
  constraint rw_channel_members_user_fk foreign key (rw_user_id)
    references rw_users (rw_user_id) on delete restrict,
  constraint rw_channel_members_role_check check (rw_member_role in ('owner', 'member')),
  constraint rw_channel_members_left_at_check check (
    rw_left_at is null or rw_left_at >= rw_joined_at
  )
);

create table if not exists rw_messages (
  rw_message_id uuid primary key default gen_random_uuid(),
  rw_channel_id uuid not null,
  rw_author_id uuid not null,
  rw_sequence_number bigint not null,
  rw_delivery_status text not null default 'pending',
  rw_created_at timestamptz not null default now(),
  rw_edited_at timestamptz,
  rw_deleted_at timestamptz,
  constraint rw_messages_channel_fk foreign key (rw_channel_id)
    references rw_channels (rw_channel_id) on delete restrict,
  constraint rw_messages_author_fk foreign key (rw_author_id)
    references rw_users (rw_user_id) on delete restrict,
  constraint rw_messages_channel_sequence_unique unique (rw_channel_id, rw_sequence_number),
  constraint rw_messages_sequence_positive_check check (rw_sequence_number > 0),
  constraint rw_messages_delivery_status_check check (
    rw_delivery_status in ('pending', 'sent', 'failed')
  ),
  constraint rw_messages_edited_at_check check (
    rw_edited_at is null or rw_edited_at >= rw_created_at
  ),
  constraint rw_messages_deleted_at_check check (
    rw_deleted_at is null or rw_deleted_at >= rw_created_at
  )
);

create table if not exists rw_message_versions (
  rw_message_version_id uuid primary key default gen_random_uuid(),
  rw_message_id uuid not null,
  rw_version_number integer not null,
  rw_content text not null,
  rw_search_vector tsvector not null default ''::tsvector,
  rw_embedding vector(1536),
  rw_embedding_model text,
  rw_created_at timestamptz not null default now(),
  constraint rw_message_versions_message_fk foreign key (rw_message_id)
    references rw_messages (rw_message_id) on delete cascade,
  constraint rw_message_versions_number_unique unique (rw_message_id, rw_version_number),
  constraint rw_message_versions_number_positive_check check (rw_version_number > 0),
  constraint rw_message_versions_content_not_blank_check check (btrim(rw_content) <> ''),
  constraint rw_message_versions_embedding_model_check check (
    (rw_embedding is null and rw_embedding_model is null)
    or (rw_embedding is not null and rw_embedding_model is not null
      and btrim(rw_embedding_model) <> '')
  )
);

create table if not exists rw_message_receipts (
  rw_message_receipt_id uuid primary key default gen_random_uuid(),
  rw_message_id uuid not null,
  rw_user_id uuid not null,
  rw_receipt_status text not null default 'sent',
  rw_delivered_at timestamptz,
  rw_read_at timestamptz,
  constraint rw_message_receipts_message_fk foreign key (rw_message_id)
    references rw_messages (rw_message_id) on delete cascade,
  constraint rw_message_receipts_user_fk foreign key (rw_user_id)
    references rw_users (rw_user_id) on delete restrict,
  constraint rw_message_receipts_message_user_unique unique (rw_message_id, rw_user_id),
  constraint rw_message_receipts_status_check check (
    rw_receipt_status in ('sent', 'delivered', 'read')
  ),
  constraint rw_message_receipts_timestamps_check check (
    (rw_receipt_status = 'sent' and rw_delivered_at is null and rw_read_at is null)
    or (rw_receipt_status = 'delivered' and rw_delivered_at is not null and rw_read_at is null)
    or (rw_receipt_status = 'read' and rw_delivered_at is not null and rw_read_at is not null
      and rw_read_at >= rw_delivered_at)
  )
);

create table if not exists rw_refresh_tokens (
  rw_refresh_token_id uuid primary key default gen_random_uuid(),
  rw_user_id uuid not null,
  rw_token_hash text not null,
  rw_token_family_id uuid not null,
  rw_expires_at timestamptz not null,
  rw_revoked_at timestamptz,
  rw_replaced_by_token_id uuid,
  rw_created_at timestamptz not null default now(),
  constraint rw_refresh_tokens_user_fk foreign key (rw_user_id)
    references rw_users (rw_user_id) on delete restrict,
  constraint rw_refresh_tokens_replacement_fk foreign key (rw_replaced_by_token_id)
    references rw_refresh_tokens (rw_refresh_token_id) on delete set null,
  constraint rw_refresh_tokens_hash_unique unique (rw_token_hash),
  constraint rw_refresh_tokens_hash_not_blank_check check (btrim(rw_token_hash) <> ''),
  constraint rw_refresh_tokens_expires_at_check check (rw_expires_at > rw_created_at),
  constraint rw_refresh_tokens_revoked_at_check check (
    rw_revoked_at is null or rw_revoked_at >= rw_created_at
  ),
  constraint rw_refresh_tokens_not_self_replaced_check check (
    rw_replaced_by_token_id is null or rw_replaced_by_token_id <> rw_refresh_token_id
  )
);

create table if not exists rw_ai_interactions (
  rw_ai_interaction_id uuid primary key default gen_random_uuid(),
  rw_user_id uuid not null,
  rw_question text not null,
  rw_answer text,
  rw_outcome text not null,
  rw_provider text not null,
  rw_model text not null,
  rw_input_tokens integer not null default 0,
  rw_output_tokens integer not null default 0,
  rw_created_at timestamptz not null default now(),
  constraint rw_ai_interactions_user_fk foreign key (rw_user_id)
    references rw_users (rw_user_id) on delete restrict,
  constraint rw_ai_interactions_question_not_blank_check check (btrim(rw_question) <> ''),
  constraint rw_ai_interactions_outcome_check check (
    rw_outcome in ('answered', 'insufficient_context', 'forbidden', 'out_of_scope')
  ),
  constraint rw_ai_interactions_answer_check check (
    (rw_outcome = 'answered' and rw_answer is not null and btrim(rw_answer) <> '')
    or (rw_outcome <> 'answered' and rw_answer is null)
  ),
  constraint rw_ai_interactions_provider_not_blank_check check (btrim(rw_provider) <> ''),
  constraint rw_ai_interactions_model_not_blank_check check (btrim(rw_model) <> ''),
  constraint rw_ai_interactions_tokens_check check (
    rw_input_tokens >= 0 and rw_output_tokens >= 0
  )
);

create table if not exists rw_ai_citations (
  rw_ai_citation_id uuid primary key default gen_random_uuid(),
  rw_ai_interaction_id uuid not null,
  rw_message_id uuid not null,
  rw_rank integer not null,
  rw_similarity numeric(6, 5) not null,
  constraint rw_ai_citations_interaction_fk foreign key (rw_ai_interaction_id)
    references rw_ai_interactions (rw_ai_interaction_id) on delete cascade,
  constraint rw_ai_citations_message_fk foreign key (rw_message_id)
    references rw_messages (rw_message_id) on delete restrict,
  constraint rw_ai_citations_interaction_message_unique unique (rw_ai_interaction_id, rw_message_id),
  constraint rw_ai_citations_interaction_rank_unique unique (rw_ai_interaction_id, rw_rank),
  constraint rw_ai_citations_rank_positive_check check (rw_rank > 0),
  constraint rw_ai_citations_similarity_check check (rw_similarity between 0 and 1)
);

-- Índice único parcial exigido: conserva historial y evita membresías activas duplicadas.
create unique index if not exists rw_channel_members_active_unique_idx
  on rw_channel_members (rw_channel_id, rw_user_id)
  where rw_left_at is null;

-- Índices para FKs y patrones de consulta previstos.
create index if not exists rw_channels_created_by_idx
  on rw_channels (rw_created_by);
create index if not exists rw_channel_members_user_active_idx
  on rw_channel_members (rw_user_id, rw_channel_id)
  where rw_left_at is null;
create index if not exists rw_channel_members_channel_idx
  on rw_channel_members (rw_channel_id);
create index if not exists rw_messages_author_idx
  on rw_messages (rw_author_id);
create index if not exists rw_messages_channel_history_idx
  on rw_messages (rw_channel_id, rw_sequence_number desc, rw_message_id desc);
create index if not exists rw_messages_channel_visible_idx
  on rw_messages (rw_channel_id, rw_created_at desc, rw_message_id desc)
  where rw_deleted_at is null;
create index if not exists rw_message_versions_search_idx
  on rw_message_versions using gin (rw_search_vector);
create index if not exists rw_message_receipts_user_idx
  on rw_message_receipts (rw_user_id, rw_message_id);
create index if not exists rw_refresh_tokens_user_family_idx
  on rw_refresh_tokens (rw_user_id, rw_token_family_id);
create index if not exists rw_refresh_tokens_replacement_idx
  on rw_refresh_tokens (rw_replaced_by_token_id)
  where rw_replaced_by_token_id is not null;
create index if not exists rw_refresh_tokens_active_idx
  on rw_refresh_tokens (rw_user_id, rw_expires_at)
  where rw_revoked_at is null;
create index if not exists rw_ai_interactions_user_created_idx
  on rw_ai_interactions (rw_user_id, rw_created_at desc, rw_ai_interaction_id desc);
create index if not exists rw_ai_citations_message_idx
  on rw_ai_citations (rw_message_id);

commit;
