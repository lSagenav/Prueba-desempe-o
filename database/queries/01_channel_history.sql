-- Consulta 1: historial keyset. El cursor es la secuencia más baja de la página anterior.
begin;
select rw_set_actor(:'actor_id'::uuid);
select *
from rw_get_channel_history(:'channel_id'::uuid, :page_size, :before_sequence);
commit;
