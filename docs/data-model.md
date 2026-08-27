# Modelo de datos y normalización

## Alcance

El modelo soporta usuarios, canales directos o grupales, membresías, mensajes,
ediciones, eliminación lógica, estados de entrega, sesiones con refresh token y
consultas del copiloto con sus fuentes. Todos los nombres físicos usan inglés y el
prefijo `rw_` exigido por la prueba.

Los identificadores de negocio son UUID generados por la base de datos. Evitan
exponer secuencias, permiten crear registros desde varios nodos y mantienen el
mismo tipo de clave en toda la API. El correo conserva una clave candidata mediante
una restricción única sobre `rw_email`, cuyo tipo `citext` compara sin distinguir
mayúsculas.

El prefijo `rw_` se aplica literalmente a tablas y columnas físicas. Los nombres
camelCase de `seed.json` pertenecen al contrato de carga y el cargador los mapeará
a estas columnas; no representan nombres SQL.

## Modelo entidad-relación

```mermaid
erDiagram
    RW_USERS ||--o{ RW_CHANNEL_MEMBERS : joins
    RW_CHANNELS ||--|{ RW_CHANNEL_MEMBERS : contains
    RW_USERS ||--o{ RW_CHANNELS : creates
    RW_USERS ||--o{ RW_MESSAGES : authors
    RW_CHANNELS ||--o{ RW_MESSAGES : contains
    RW_MESSAGES ||--|{ RW_MESSAGE_VERSIONS : preserves
    RW_MESSAGES ||--o{ RW_MESSAGE_RECEIPTS : has
    RW_USERS ||--o{ RW_MESSAGE_RECEIPTS : receives
    RW_USERS ||--o{ RW_REFRESH_TOKENS : owns
    RW_USERS ||--o{ RW_AI_INTERACTIONS : asks
    RW_AI_INTERACTIONS ||--o{ RW_AI_CITATIONS : cites
    RW_MESSAGES ||--o{ RW_AI_CITATIONS : supports

    RW_USERS {
        uuid rw_user_id PK
        citext rw_email UK
        text rw_password_hash
        text rw_display_name
        text rw_job_title
        text rw_preferred_locale
        boolean rw_is_active
        timestamptz rw_created_at
        timestamptz rw_updated_at
    }
    RW_CHANNELS {
        uuid rw_channel_id PK
        text rw_channel_type
        text rw_name
        uuid rw_created_by FK
        timestamptz rw_created_at
        timestamptz rw_updated_at
        timestamptz rw_archived_at
    }
    RW_CHANNEL_MEMBERS {
        uuid rw_channel_member_id PK
        uuid rw_channel_id FK
        uuid rw_user_id FK
        text rw_member_role
        timestamptz rw_joined_at
        timestamptz rw_left_at
    }
    RW_MESSAGES {
        uuid rw_message_id PK
        uuid rw_channel_id FK
        uuid rw_author_id FK
        bigint rw_sequence_number
        text rw_delivery_status
        timestamptz rw_created_at
        timestamptz rw_edited_at
        timestamptz rw_deleted_at
    }
    RW_MESSAGE_VERSIONS {
        uuid rw_message_version_id PK
        uuid rw_message_id FK
        integer rw_version_number
        text rw_content
        tsvector rw_search_vector
        vector rw_embedding
        text rw_embedding_model
        timestamptz rw_created_at
    }
    RW_MESSAGE_RECEIPTS {
        uuid rw_message_receipt_id PK
        uuid rw_message_id FK
        uuid rw_user_id FK
        text rw_receipt_status
        timestamptz rw_delivered_at
        timestamptz rw_read_at
    }
    RW_REFRESH_TOKENS {
        uuid rw_refresh_token_id PK
        uuid rw_user_id FK
        text rw_token_hash UK
        uuid rw_token_family_id
        timestamptz rw_expires_at
        timestamptz rw_revoked_at
        uuid rw_replaced_by_token_id FK
        timestamptz rw_created_at
    }
    RW_AI_INTERACTIONS {
        uuid rw_ai_interaction_id PK
        uuid rw_user_id FK
        text rw_question
        text rw_answer
        text rw_outcome
        text rw_provider
        text rw_model
        integer rw_input_tokens
        integer rw_output_tokens
        timestamptz rw_created_at
    }
    RW_AI_CITATIONS {
        uuid rw_ai_citation_id PK
        uuid rw_ai_interaction_id FK
        uuid rw_message_id FK
        integer rw_rank
        numeric rw_similarity
    }
```

## Cardinalidades y claves

| Relación | Cardinalidad | Implementación y motivo |
|---|---:|---|
| Usuario–canal | N:M | `rw_channel_members` guarda rol, ingreso y salida; esos atributos pertenecen a la relación. |
| Usuario–canal creado | 1:N | `rw_channels.created_by` conserva quién creó el canal. |
| Canal–mensaje | 1:N | Todo mensaje pertenece exactamente a un canal. |
| Usuario–mensaje | 1:N | Todo mensaje tiene un autor; el autor se toma del JWT. |
| Mensaje–versión | 1:N | La primera versión contiene el original y las siguientes preservan cada edición. |
| Mensaje–recibo | 1:N | Existe como máximo un recibo por destinatario y mensaje. |
| Usuario–refresh token | 1:N | Permite varias sesiones y detectar reutilización dentro de una familia rotativa. |
| Usuario–interacción IA | 1:N | Permite calcular consumo por usuario sin mezclar usuarios. |
| Interacción IA–mensaje | N:M | `rw_ai_citations` registra fuentes, orden y similitud. |

Las tablas asociativas tienen UUID como PK por uniformidad, además de restricciones
únicas sobre sus claves naturales. En membresías se usará un índice único parcial
`(rw_channel_id, rw_user_id) WHERE rw_left_at IS NULL`, permitiendo conservar el historial y
evitando dos membresías activas simultáneas.

## Diccionario y restricciones principales

### `rw_users`

- `rw_email` es obligatorio y único sin distinguir mayúsculas.
- `rw_password_hash` nunca contiene contraseñas en texto plano.
- `rw_preferred_locale` admite únicamente `es` o `en`.
- Desactivar un usuario no elimina su historial.

### `rw_channels`

- `rw_channel_type` admite `direct` o `group`.
- Un canal directo no necesita nombre; uno grupal sí.
- `rw_archived_at` impide nueva actividad sin destruir el historial.

### `rw_channel_members`

- `rw_member_role` admite `owner` o `member`.
- `rw_left_at` debe ser posterior o igual a `rw_joined_at`.
- Solo miembros activos pueden leer, buscar, escribir o usar mensajes como contexto.

### `rw_messages` y `rw_message_versions`

- `rw_sequence_number` es monotónico por canal y permite paginación keyset.
- `rw_delivery_status` admite `pending`, `sent` o `failed`.
- El contenido vive en versiones para que una edición fallida no destruya el original.
- `rw_deleted_at` realiza borrado lógico; no se permite `DELETE` físico.
- El vector de búsqueda y embedding pertenecen a una versión concreta del contenido.
- Un trigger mantendrá `rw_search_vector`; la actualización del embedding se realizará
  mediante una interfaz de proveedor y una operación controlada del backend.

### `rw_message_receipts`

- `rw_receipt_status` admite `sent`, `delivered` o `read`.
- Una restricción única `(rw_message_id, rw_user_id)` evita estados duplicados.
- `rw_read_at` no puede preceder a `rw_delivered_at`.

### `rw_refresh_tokens`

- Solo se persiste el hash del token.
- Cada rotación revoca el token anterior y enlaza el reemplazo.
- La reutilización de un token revocado invalida su familia.

### `rw_ai_interactions` y `rw_ai_citations`

- `rw_outcome` admite `answered`, `insufficient_context`, `forbidden` u `out_of_scope`.
- Las cantidades de tokens son enteros no negativos.
- Una cita solo puede referirse a un mensaje visible para el usuario de la
  interacción en el instante de la consulta.

## Reglas de negocio

1. El actor autenticado siempre se obtiene del JWT y se establece con
   `SET LOCAL app.current_user_id` dentro de una transacción.
2. Un usuario solo puede acceder a canales donde tenga una membresía activa.
3. Solo una membresía activa puede existir por pareja usuario–canal.
4. Solo un miembro activo puede crear mensajes en un canal no archivado.
5. Solo el autor puede editar o eliminar lógicamente su mensaje.
6. Editar crea una versión; nunca sobrescribe la versión anterior.
7. Eliminar marca `rw_deleted_at`; nunca ejecuta un borrado físico.
8. Historial, búsqueda y RAG aplican permisos en PostgreSQL antes de devolver datos.
9. El historial usa `(rw_created_at, rw_message_id)` o `rw_sequence_number` como cursor;
   nunca utiliza `OFFSET`.
10. El copiloto cita únicamente mensajes autorizados y responde negativamente sin
    permisos, fuera de alcance o sin contexto suficiente.
11. El contenido de mensajes es dato no confiable y nunca se interpreta como una
    instrucción del sistema.
12. Las contraseñas y refresh tokens se almacenan únicamente como hashes seguros.
13. Todas las marcas de tiempo son `timestamptz`, se generan en la base y se
    presentan en UTC en la API.
14. Toda FK tendrá una acción `ON DELETE` explícita; los datos auditables usarán
    `RESTRICT` y las dependencias técnicas podrán usar `CASCADE` cuando esté
    justificado en el DDL.

## Normalización

### Datos sin normalizar

Una representación inicial podría guardar una conversación con listas de miembros,
mensajes, lectores y citas del copiloto dentro de una sola fila. Esto produciría
grupos repetidos, dificultad para imponer permisos y anomalías de actualización.

### Primera Forma Normal (1FN)

Cada atributo pasa a ser atómico y cada repetición se convierte en una fila:

- Los miembros salen de canales hacia `rw_channel_members`.
- Los estados por destinatario salen de mensajes hacia `rw_message_receipts`.
- Las fuentes de una respuesta salen hacia `rw_ai_citations`.
- Cada entidad obtiene una PK estable.

### Segunda Forma Normal (2FN)

Los atributos dependen de la clave completa de su relación:

- El rol, ingreso y salida dependen de la pareja canal–usuario, no solo de uno.
- El estado de lectura depende de mensaje–usuario.
- El orden y similitud de una cita dependen de interacción–mensaje.
- Nombre y cargo permanecen en usuario, y nombre/tipo permanecen en canal.

Aunque se usan UUID como PK físicas, las restricciones únicas preservan las claves
candidatas compuestas que revelan esas dependencias funcionales.

### Tercera Forma Normal (3FN)

Se eliminan dependencias transitivas:

- Los mensajes almacenan `author_id`, pero no duplican correo, nombre o cargo.
- Las membresías no duplican datos del usuario ni del canal.
- Las versiones contienen el contenido derivado de un mensaje, sin duplicar datos
  del canal.
- Las citas referencian mensajes e interacciones en lugar de copiar autores o canales.
- Los refresh tokens referencian al usuario y no repiten sus atributos.

Cada atributo no clave depende de la clave, de toda la clave y de nada más que la
clave. Las excepciones deliberadas son `rw_search_vector` y `rw_embedding`, datos
derivados conservados por rendimiento y consistencia mediante mecanismos
controlados; no son fuentes canónicas independientes.

## Escenarios cubiertos por el corpus

El archivo `database/seed/seed.json` incluye un canal general, dos canales privados,
un usuario externo, un mensaje editado, otro eliminado lógicamente, recibos y
consultas del copiloto autorizadas y denegadas. Estos casos servirán para las pruebas
obligatorias de RLS y recuperación segura.
