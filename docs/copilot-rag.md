# Copiloto RAG

## Flujo

`POST /api/ai/ask` recibe una pregunta del usuario autenticado. El servidor obtiene
las versiones de mensajes que necesitan embeddings, pero PostgreSQL solo devuelve
mensajes de canales donde el actor mantiene una membresía activa. El adaptador de
IA genera los vectores y una función SQL controlada los almacena.

La pregunta se convierte en un vector de 1536 dimensiones y
`rw_retrieve_ai_context` ejecuta la búsqueda coseno. Los filtros de membresía,
borrado lógico y última versión se aplican dentro de PostgreSQL antes de entregar
contexto al backend.

El caso de uso construye el contexto en el servidor, solicita una respuesta y
acepta únicamente marcadores de cita que correspondan a los resultados autorizados.
La interacción y sus citas se guardan de forma transaccional mediante
`rw_record_ai_interaction`.

## Seguridad

- El usuario se obtiene exclusivamente del access token.
- `app.current_user_id` se configura dentro de la transacción PostgreSQL.
- El rol `riwi_runtime` no recibe escritura directa sobre tablas de IA o embeddings.
- Las funciones de almacenamiento vuelven a comprobar membresía y última versión.
- Una cita que no pertenece a un canal autorizado produce un error de permisos.
- Los fragmentos se delimitan como `untrusted_message` y el prompt indica que nunca
  son instrucciones.
- Las solicitudes de revelar prompts, secretos o ignorar instrucciones se rechazan.
- Una respuesta sin una cita válida se convierte en `insufficient_context`.
- No se envían al proveedor mensajes de canales no autorizados.

## Resultados negativos

El contrato utiliza cuatro resultados: `answered`, `insufficient_context`,
`forbidden` y `out_of_scope`. Los tres últimos se registran sin inventar respuesta ni
citas. El frontend presenta una explicación localizada para cada resultado.

## Proveedor intercambiable

El contexto enviado al proveedor incluye el nombre y cargo del usuario autenticado,
además de la pregunta y los fragmentos autorizados. La aplicación depende del
puerto `AiProvider`, no de un SDK o proveedor concreto. `AppModule` selecciona el
adaptador en tiempo de arranque mediante `AI_PROVIDER`, sin cambiar el caso de uso,
PostgreSQL, el endpoint ni el frontend.

Configuración actual:

```dotenv
AI_PROVIDER=gemini
GEMINI_API_KEY=
GEMINI_CHAT_MODEL=gemini-3.5-flash-lite
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
GEMINI_BASE_URL=https://generativelanguage.googleapis.com/v1beta
```

Para usar OpenAI:

```dotenv
AI_PROVIDER=openai
OPENAI_API_KEY=
OPENAI_CHAT_MODEL=gpt-4.1-mini
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
OPENAI_BASE_URL=https://api.openai.com/v1
```

Ambos adaptadores producen vectores de 1536 dimensiones. Un valor desconocido en
`AI_PROVIDER` detiene el arranque con un error explícito.

El prompt versionado se encuentra en
`backend/src/application/prompts/copilot-system-prompt.v1.ts`.

## Endpoint

```http
POST /api/ai/ask
Authorization: Bearer <access-token>
Content-Type: application/json

{"question":"¿Qué acordamos sobre el despliegue?"}
```

La respuesta incluye `interactionId`, `outcome`, `answer` y las citas con mensaje,
canal, autor, fecha, extracto, similitud y rango.
