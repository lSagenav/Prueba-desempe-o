# Riwi Messaging

Aplicación fullstack de mensajería interna segura con PostgreSQL, RLS,
autenticación JWT, tiempo real y un copiloto RAG con contexto autorizado.

## Estructura

- `frontend/`: React + Vite + TypeScript.
- `backend/`: NestJS + TypeScript.
- `database/`: PostgreSQL + pgvector.
- `docs/`: espacio para modelo ER y documentación.
- `prompts/`: espacio para prompts versionados.

## Ejecutar con Docker

1. Copia `.env.example` a `.env`.
2. Ajusta `POSTGRES_DB` al formato exigido por la prueba.
3. Ejecuta:

```bash
docker compose up --build
```

Servicios esperados:

- Frontend: http://localhost:5173
- Backend: http://localhost:3000
- Health check: http://localhost:3000/api/health
- Readiness: http://localhost:3000/api/health/ready
- Swagger: http://localhost:3000/api/docs
- Socket.IO: http://localhost:3000/messaging

Los usuarios del corpus comparten únicamente en desarrollo la contraseña definida
por `DEMO_USER_PASSWORD`. El login entrega el refresh token como cookie HttpOnly;
el access token se usa como `Authorization: Bearer <token>`.
- PostgreSQL: localhost:5433

## Preparar la base de datos

Con los contenedores en ejecución, aplica el esquema y carga el corpus:

```bash
npm run db:setup
```

También pueden ejecutarse por separado:

```bash
npm run db:migrate
npm run db:seed
```

Las pruebas automatizadas de seguridad requieren que la base esté levantada y
las migraciones aplicadas:

```bash
npm run db:test
```

Estas pruebas verifican contra PostgreSQL real que un usuario no miembro sea
rechazado y que RLS no devuelva mensajes de un canal privado ajeno. Cada prueba
se ejecuta dentro de una transacción que termina con `ROLLBACK`.

La carga es idempotente y asigna a los cuatro usuarios de demostración la
contraseña definida en `DEMO_USER_PASSWORD`. El JSON nunca contiene contraseñas.
Si Docker requiere privilegios en la máquina local, usa los scripts mediante
`sudo sh database/scripts/migrate.sh` y `sudo sh database/scripts/seed.sh`.

## Ejecutar sin Docker

Instala dependencias:

```bash
npm install
npm run install:all
```

Luego:

```bash
npm run dev
```

La base de datos se puede ejecutar aparte con Docker:

```bash
docker compose up db
```

## Verificación de entrega

En una máquina limpia, el flujo completo es:

```bash
cp .env.example .env
# Ajusta PostgreSQL, secretos JWT, AI_PROVIDER y la API key del proveedor elegido.
npm install
npm run install:all
npm run docker:up
npm run db:setup
npm run db:test
```

El Copilot usa Gemini por defecto. Para cambiarlo sin modificar código, configura
`AI_PROVIDER=gemini` o `AI_PROVIDER=openai` y agrega la clave correspondiente.
Consulta [`docs/copilot-rag.md`](./docs/copilot-rag.md) para ver todas las variables.

La aplicación queda disponible en:

- Frontend: http://localhost:5173
- API: http://localhost:3000
- Health: http://localhost:3000/api/health
- Readiness: http://localhost:3000/api/health/ready
- Swagger: http://localhost:3000/api/docs
- PostgreSQL: localhost:5433

## Evidencias de sustentación

La evidencia final debe mostrar en un máximo de cinco minutos: inicio de
sesión, envío de mensaje, búsqueda, respuesta del Copilot con citas y una
negativa por falta de permisos. Las pruebas técnicas reproducibles se ejecutan
con `npm run db:test`; las capturas o el video deben conservarse fuera del
repositorio si contienen información sensible.
