# Documentación

## Artefactos de análisis

- [Modelo de datos y normalización](./data-model.md): modelo ER, diccionario,
  cardinalidades, reglas de negocio y normalización hasta 3FN.
- [Diagrama ER exportado](./er-diagram.svg): imagen entregable del modelo.
- [Seguridad y lógica PostgreSQL](./database-security.md): roles, RLS, actor,
  funciones transaccionales, procedimientos y evidencias.
- [Consultas SQL requeridas](./required-queries.md): historial keyset, búsqueda,
  contexto vectorial, consumo y estrategia de índices.
- [Backend y API REST](./backend-api.md): Clean Architecture, endpoints, errores,
  correlación, validación y Swagger.
- [Autenticación](./authentication.md): JWT, cookies, rotación, detección de
  reutilización, logout y pruebas de seguridad.
- [Mensajería en tiempo real](./realtime-messaging.md): handshake JWT, salas,
  eventos, aislamiento y pruebas multiusuario.
- `asssesment _empleabilidad_cohorte6.pdf`: enunciado original de la prueba.
- [`../database/seed/seed.json`](../database/seed/seed.json): corpus reproducible
  con escenarios autorizados y no autorizados.

## Pruebas y evidencias

Las pruebas automatizadas de seguridad contra PostgreSQL real se ejecutan desde
la raíz con:

```bash
npm run db:test
```

El script valida el rechazo de un usuario no miembro y el aislamiento de
mensajes privados mediante RLS. Para la sustentación todavía deben generarse
capturas o un video de máximo cinco minutos mostrando login, mensajería,
búsqueda, Copilot con citas y una negativa por permisos.
