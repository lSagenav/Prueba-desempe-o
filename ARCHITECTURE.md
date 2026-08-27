# Architecture

La solución coloca la autorización crítica en PostgreSQL y mantiene las
dependencias de aplicación orientadas hacia el dominio.

## Clean Architecture del backend

El dominio y los casos de uso son TypeScript puro. La aplicación define el puerto
`MessagingRepository`; PostgreSQL lo implementa desde infraestructura y NestJS
realiza la composición en el borde. De esta forma, el flujo de dependencias apunta
hacia el dominio y ni NestJS ni `pg` son dependencias internas.

## Frontera de seguridad de datos

El contenedor crea la base con el rol propietario `riwi_app`, pero el backend se
conecta exclusivamente como `riwi_runtime`. Este segundo rol tiene `NOSUPERUSER`,
`NOCREATEDB`, `NOCREATEROLE`, `NOINHERIT` y `NOBYPASSRLS`; tampoco puede insertar,
actualizar o eliminar directamente las tablas de negocio.

Cada petición autenticada deberá usar una transacción corta:

```text
BEGIN
  → validar JWT en el backend
  → SELECT rw_set_actor(user_id_del_token)
  → ejecutar consulta o función de negocio
COMMIT / ROLLBACK
```

`rw_set_actor` utiliza `set_config(..., true)`, equivalente a `SET LOCAL`, por lo
que el actor desaparece al terminar la transacción y no contamina una conexión
reutilizada del pool. RLS está habilitado y forzado en canales, mensajes y versiones.
La membresía activa es la frontera común para historial, búsqueda y RAG.

Las escrituras de mensajes pasan por funciones `SECURITY DEFINER` con
`search_path` fijo, validación explícita y permisos mínimos. La numeración por canal
usa un advisory lock transaccional para evitar secuencias duplicadas concurrentes.

Más detalles y comandos de prueba están en
[`docs/database-security.md`](./docs/database-security.md).

## Copiloto RAG y proveedores

El caso de uso depende del puerto `AiProvider`. Los adaptadores de Gemini y OpenAI
implementan el mismo contrato, y `AI_PROVIDER` selecciona uno al arrancar. La
recuperación y las citas permanecen protegidas en PostgreSQL independientemente del
proveedor configurado.

## Tiempo real

Los casos de uso publican eventos mediante el puerto `MessageEventPublisher` solo
después del commit. Un adaptador basado en `EventEmitter2` alimenta el gateway
Socket.IO, que emite por salas obtenidas desde membresías autorizadas. Las escrituras
permanecen en REST para evitar dos caminos de validación y persistencia.
