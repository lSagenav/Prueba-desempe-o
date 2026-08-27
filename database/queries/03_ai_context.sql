-- Consulta 3: recuperación vectorial. RLS/membresía se evalúa antes de retornar contexto.
begin;
select rw_set_actor(:'actor_id'::uuid);
select *
from rw_retrieve_ai_context(:'question_embedding'::vector(1536), :result_limit, :minimum_similarity);
commit;
