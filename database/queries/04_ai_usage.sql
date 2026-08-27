-- Consulta 4: consumo acumulado exclusivamente del actor autenticado.
begin;
select rw_set_actor(:'actor_id'::uuid);
select * from rw_get_ai_usage();
commit;
