\set ON_ERROR_STOP on

begin;

create temporary table rw_seed_source (rw_document jsonb not null) on commit drop;

\if :{?seed_document}
insert into rw_seed_source (rw_document) values (:'seed_document'::jsonb);
\else
insert into rw_seed_source (rw_document)
values (pg_read_file(:'seed_file')::jsonb);
\endif

insert into rw_users (
  rw_user_id,
  rw_email,
  rw_password_hash,
  rw_display_name,
  rw_job_title,
  rw_preferred_locale,
  rw_is_active
)
select
  seed."id",
  seed."email",
  crypt(:'demo_password', gen_salt('bf', 12)),
  seed."displayName",
  seed."jobTitle",
  seed."preferredLocale",
  seed."isActive"
from rw_seed_source source
cross join lateral jsonb_to_recordset(source.rw_document -> 'users') as seed(
  "id" uuid,
  "email" citext,
  "displayName" text,
  "jobTitle" text,
  "preferredLocale" text,
  "isActive" boolean
)
on conflict (rw_user_id) do update set
  rw_email = excluded.rw_email,
  rw_password_hash = excluded.rw_password_hash,
  rw_display_name = excluded.rw_display_name,
  rw_job_title = excluded.rw_job_title,
  rw_preferred_locale = excluded.rw_preferred_locale,
  rw_is_active = excluded.rw_is_active,
  rw_updated_at = now();

insert into rw_channels (
  rw_channel_id,
  rw_channel_type,
  rw_name,
  rw_created_by,
  rw_created_at,
  rw_updated_at
)
select
  seed."id",
  seed."type",
  seed."name",
  seed."createdBy",
  seed."createdAt",
  seed."createdAt"
from rw_seed_source source
cross join lateral jsonb_to_recordset(source.rw_document -> 'channels') as seed(
  "id" uuid,
  "type" text,
  "name" text,
  "createdBy" uuid,
  "createdAt" timestamptz
)
on conflict (rw_channel_id) do update set
  rw_channel_type = excluded.rw_channel_type,
  rw_name = excluded.rw_name,
  rw_created_by = excluded.rw_created_by,
  rw_updated_at = excluded.rw_updated_at;

insert into rw_channel_members (
  rw_channel_member_id,
  rw_channel_id,
  rw_user_id,
  rw_member_role,
  rw_joined_at,
  rw_left_at
)
select
  seed."id",
  seed."channelId",
  seed."userId",
  seed."role",
  seed."joinedAt",
  seed."leftAt"
from rw_seed_source source
cross join lateral jsonb_to_recordset(source.rw_document -> 'channelMembers') as seed(
  "id" uuid,
  "channelId" uuid,
  "userId" uuid,
  "role" text,
  "joinedAt" timestamptz,
  "leftAt" timestamptz
)
on conflict (rw_channel_member_id) do update set
  rw_member_role = excluded.rw_member_role,
  rw_joined_at = excluded.rw_joined_at,
  rw_left_at = excluded.rw_left_at;

insert into rw_messages (
  rw_message_id,
  rw_channel_id,
  rw_author_id,
  rw_sequence_number,
  rw_delivery_status,
  rw_created_at,
  rw_edited_at,
  rw_deleted_at
)
select
  seed."id",
  seed."channelId",
  seed."authorId",
  seed."sequenceNumber",
  seed."deliveryStatus",
  seed."createdAt",
  seed."editedAt",
  seed."deletedAt"
from rw_seed_source source
cross join lateral jsonb_to_recordset(source.rw_document -> 'messages') as seed(
  "id" uuid,
  "channelId" uuid,
  "authorId" uuid,
  "sequenceNumber" bigint,
  "deliveryStatus" text,
  "createdAt" timestamptz,
  "editedAt" timestamptz,
  "deletedAt" timestamptz,
  "versions" jsonb
)
on conflict (rw_message_id) do update set
  rw_delivery_status = excluded.rw_delivery_status,
  rw_edited_at = excluded.rw_edited_at,
  rw_deleted_at = excluded.rw_deleted_at;

insert into rw_message_versions (
  rw_message_id,
  rw_version_number,
  rw_content,
  rw_created_at
)
select
  message."id",
  version."versionNumber",
  version."content",
  version."createdAt"
from rw_seed_source source
cross join lateral jsonb_to_recordset(source.rw_document -> 'messages') as message(
  "id" uuid,
  "versions" jsonb
)
cross join lateral jsonb_to_recordset(message."versions") as version(
  "versionNumber" integer,
  "content" text,
  "createdAt" timestamptz
)
on conflict (rw_message_id, rw_version_number) do update set
  rw_content = excluded.rw_content,
  rw_created_at = excluded.rw_created_at;

insert into rw_message_receipts (
  rw_message_receipt_id,
  rw_message_id,
  rw_user_id,
  rw_receipt_status,
  rw_delivered_at,
  rw_read_at
)
select
  seed."id",
  seed."messageId",
  seed."userId",
  seed."status",
  seed."deliveredAt",
  seed."readAt"
from rw_seed_source source
cross join lateral jsonb_to_recordset(source.rw_document -> 'messageReceipts') as seed(
  "id" uuid,
  "messageId" uuid,
  "userId" uuid,
  "status" text,
  "deliveredAt" timestamptz,
  "readAt" timestamptz
)
on conflict (rw_message_receipt_id) do update set
  rw_receipt_status = excluded.rw_receipt_status,
  rw_delivered_at = excluded.rw_delivered_at,
  rw_read_at = excluded.rw_read_at;

insert into rw_ai_interactions (
  rw_ai_interaction_id,
  rw_user_id,
  rw_question,
  rw_answer,
  rw_outcome,
  rw_provider,
  rw_model,
  rw_input_tokens,
  rw_output_tokens,
  rw_created_at
)
select
  seed."id",
  seed."userId",
  seed."question",
  seed."answer",
  seed."outcome",
  seed."provider",
  seed."model",
  seed."inputTokens",
  seed."outputTokens",
  seed."createdAt"
from rw_seed_source source
cross join lateral jsonb_to_recordset(source.rw_document -> 'aiInteractions') as seed(
  "id" uuid,
  "userId" uuid,
  "question" text,
  "answer" text,
  "outcome" text,
  "provider" text,
  "model" text,
  "inputTokens" integer,
  "outputTokens" integer,
  "createdAt" timestamptz,
  "citations" jsonb
)
on conflict (rw_ai_interaction_id) do update set
  rw_question = excluded.rw_question,
  rw_answer = excluded.rw_answer,
  rw_outcome = excluded.rw_outcome,
  rw_provider = excluded.rw_provider,
  rw_model = excluded.rw_model,
  rw_input_tokens = excluded.rw_input_tokens,
  rw_output_tokens = excluded.rw_output_tokens;

insert into rw_ai_citations (
  rw_ai_interaction_id,
  rw_message_id,
  rw_rank,
  rw_similarity
)
select
  interaction."id",
  citation."messageId",
  citation."rank",
  citation."similarity"
from rw_seed_source source
cross join lateral jsonb_to_recordset(source.rw_document -> 'aiInteractions') as interaction(
  "id" uuid,
  "citations" jsonb
)
cross join lateral jsonb_to_recordset(interaction."citations") as citation(
  "messageId" uuid,
  "rank" integer,
  "similarity" numeric
)
on conflict (rw_ai_interaction_id, rw_message_id) do update set
  rw_rank = excluded.rw_rank,
  rw_similarity = excluded.rw_similarity;

commit;

select 'rw_users' as rw_entity, count(*) as rw_rows from rw_users
union all select 'rw_channels', count(*) from rw_channels
union all select 'rw_channel_members', count(*) from rw_channel_members
union all select 'rw_messages', count(*) from rw_messages
union all select 'rw_message_versions', count(*) from rw_message_versions
union all select 'rw_message_receipts', count(*) from rw_message_receipts
union all select 'rw_ai_interactions', count(*) from rw_ai_interactions
union all select 'rw_ai_citations', count(*) from rw_ai_citations
order by rw_entity;
