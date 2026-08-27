# Backend y API REST

## Capas

```text
presentation/http
       ↓
application/use-cases → application/ports
       ↓                       ↑
domain/models        infrastructure/database
```

- `domain`: modelos y errores sin imports de NestJS ni PostgreSQL.
- `application`: casos de uso delgados e interfaz `MessagingRepository`; tampoco
  depende del framework ni del driver.
- `infrastructure`: pool PostgreSQL y adaptación de filas SQL al dominio.
- `presentation`: controladores, DTO, validación, Swagger y errores HTTP.

Las dependencias se conectan en `AppModule` mediante el símbolo
`MESSAGING_REPOSITORY`. Esto aplica inversión de dependencias: los casos de uso
conocen el puerto, no el adaptador PostgreSQL.

## Transacciones y actor

`PostgresService.withActor` obtiene una conexión del pool, abre la transacción,
ejecuta `rw_set_actor($1)`, invoca la operación y confirma o revierte. Todas las
consultas usan parámetros `$1`, `$2`, etc.; no se concatena SQL.

Los controladores obtienen el usuario exclusivamente de `request.user`. El guard JWT
global verifica firma, tipo, emisor, audiencia y expiración antes de llenar ese
objeto; no existe bypass por body, query o header de actor.

## Endpoints

| Método | Ruta | Resultado |
|---|---|---|
| GET | `/api/health` | Liveness del proceso. |
| GET | `/api/health/ready` | Disponibilidad de PostgreSQL. |
| GET | `/api/conversations` | Conversaciones autorizadas. |
| GET | `/api/channels/:channelId/messages` | Historial con `limit` y cursor `before`. |
| GET | `/api/messages/search` | Búsqueda mediante `q` y `limit`. |
| GET | `/api/ai/usage` | Consumo acumulado del actor. |
| POST | `/api/channels/:channelId/messages` | Envío atómico. |
| PATCH | `/api/messages/:messageId` | Edición versionada. |
| DELETE | `/api/messages/:messageId` | Borrado lógico con respuesta 204. |
| PATCH | `/api/auth/profile` | Actualiza el perfil del usuario autenticado. |

Swagger UI se publica en `/api/docs` y OpenAPI JSON en `/api/docs-json`.

## Errores y correlación

Cada respuesta recibe `x-correlation-id`. Se conserva un identificador entrante solo
si cumple el formato seguro; de lo contrario se genera un UUID. Los errores usan:

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "You cannot perform this operation",
    "correlationId": "...",
    "timestamp": "...",
    "path": "/api/..."
  }
}
```

El filtro traduce errores de dominio y SQLSTATE a códigos HTTP 400, 401, 403, 404,
409 o 500 sin filtrar detalles internos inesperados.

## Controles operativos

- `ValidationPipe` transforma y valida DTO, elimina propiedades desconocidas y las
  rechaza explícitamente.
- Helmet configura cabeceras defensivas.
- CORS acepta únicamente `FRONTEND_URL`.
- El pool tiene límites, timeout de conexión y timeout de sentencias.
- El healthcheck de Compose usa `/api/health/ready` y el frontend espera a que el
  backend esté saludable.
