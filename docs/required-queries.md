# Consultas SQL requeridas

Las cuatro consultas están implementadas como funciones parametrizadas. Todas
exigen un actor activo fijado dentro de la transacción; ninguna construye SQL
dinámico ni utiliza `OFFSET`.

## 1. Historial keyset

`rw_get_channel_history(channel_id, page_size, before_sequence)` ordena por
`rw_sequence_number DESC`. El cliente usa la secuencia más baja recibida como
`before_sequence` de la página siguiente. El índice
`rw_messages_channel_history_idx` mantiene el costo estable en páginas profundas.

Los mensajes eliminados aparecen como tombstones: conservan identidad y fecha,
pero la función retorna contenido `NULL`.

## 2. Búsqueda con resaltado

`rw_search_messages(term, limit)` usa:

- `to_tsvector('simple', content)` para contenido bilingüe.
- `websearch_to_tsquery` para entrada segura del usuario.
- Índice GIN sobre `rw_search_vector`.
- `ts_rank_cd` para relevancia.
- `ts_headline` con delimitadores `««` y `»»` para resaltar sin generar HTML.

Solo considera la última versión, mensajes no eliminados y canales con membresía
activa.

## 3. Recuperación de contexto

`rw_retrieve_ai_context(embedding, limit, minimum_similarity)` calcula similitud
coseno y ordena mediante el operador `<=>`. Un índice parcial HNSW contiene
únicamente versiones que ya tienen embedding.

La membresía se filtra dentro de PostgreSQL antes de devolver contenido. La prueba
de aislamiento insertó temporalmente el mismo vector en un mensaje autorizado y uno
privado ajeno; Bruno recibió solo el autorizado. La transacción terminó con
`ROLLBACK`.

## 4. Consumo acumulado

`rw_get_ai_usage()` retorna para el actor:

- Número de interacciones.
- Tokens de entrada.
- Tokens de salida.
- Total acumulado.

La vista propietaria `rw_ai_usage_by_user` permite generar el reporte global en un
contexto administrativo, pero no está concedida al rol runtime.

## Consistencia del vector de búsqueda

El trigger `rw_message_versions_search_vector_trigger` recalcula `rw_search_vector`
antes de insertar o cambiar contenido. Si cambia contenido existente, también
invalida el embedding y su modelo para impedir que un vector antiguo represente un
texto nuevo.

Los ejemplos ejecutables se encuentran en `database/queries/01_...sql` hasta
`04_...sql`.
