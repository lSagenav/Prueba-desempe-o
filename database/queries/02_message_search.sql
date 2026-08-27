-- Consulta 2: búsqueda full-text con fragmentos resaltados mediante «...». 
begin;
select rw_set_actor(:'actor_id'::uuid);
select * from rw_search_messages(:'search_term', :result_limit);
commit;
