# Seguridad y lógica de negocio en PostgreSQL

## Roles

| Rol | Uso | Privilegios |
|---|---|---|
| `riwi_app` | Migraciones y seed | Propietario; nunca se usa desde el backend. |
| `riwi_runtime` | API | Login sin `BYPASSRLS`, sin privilegios administrativos y sin escritura directa. |

## Contexto del actor

El backend debe iniciar una transacción y ejecutar `rw_set_actor($1)` con el UUID
extraído exclusivamente del JWT. La función valida que el usuario exista y esté
activo, y fija `app.current_user_id` con alcance local a la transacción.

Una consulta sin actor devuelve cero canales y mensajes. Una función de escritura
sin actor produce SQLSTATE `28000`.

## Políticas RLS

- `rw_channels`: un miembro activo puede consultar su canal.
- `rw_messages`: un miembro activo puede consultar mensajes de su canal.
- `rw_message_versions`: solo se ven versiones cuyo mensaje pertenece a un canal
  accesible.
- No existen políticas ni grants de escritura directa para `riwi_runtime`.
- Las tablas tienen `FORCE ROW LEVEL SECURITY` además de `ENABLE ROW LEVEL
  SECURITY`.

Los helpers de política son `STABLE`, usan `SECURITY DEFINER` con `search_path`
fijo y realizan búsquedas indexadas en `rw_channel_members`.

## Operaciones transaccionales

| Operación | Comportamiento |
|---|---|
| `rw_send_message(channel, content)` | Verifica actor, membresía y canal activo; serializa la secuencia por canal e inserta mensaje y versión atómicamente. |
| `rw_edit_message(message, content)` | Bloquea el mensaje, exige autoría, crea una versión y actualiza `rw_edited_at`. |
| `rw_delete_message(message)` | Exige autoría y asigna `rw_deleted_at`; es idempotente y no ejecuta `DELETE`. |
| `rw_search_users(term, limit, cursor)` | Procedimiento de consulta de usuarios activos mediante cursor parametrizado. |
| `rw_manage_user(action, ...)` | Procedimiento para editar el perfil propio o desactivarlo lógicamente. |

La búsqueda de usuarios concatena únicamente comodines a un valor tipado dentro de
una sentencia estática. No genera ni ejecuta SQL dinámico.

## Vista de conversaciones

`rw_user_conversations` devuelve únicamente canales del actor e incluye nombre de
presentación, último mensaje visible, fecha y cantidad de mensajes no leídos. Su
filtro de membresía es explícito y la vista tiene `security_barrier`.

## Evidencia de validación

Las pruebas manuales contra PostgreSQL real confirmaron:

- Cero filas protegidas cuando no existe actor.
- Bruno ve dos canales, cuatro mensajes y cinco versiones.
- Bruno no ve el mensaje del canal privado Carla–Diego.
- Envío, edición, borrado lógico, consulta y edición de perfil funcionan dentro de
  una transacción y se revierten con `ROLLBACK`.
- Enviar al canal privado ajeno produce SQLSTATE `42501` y conserva cinco mensajes,
  demostrando ausencia de rastros parciales.
