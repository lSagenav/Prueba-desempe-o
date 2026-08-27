# Decisions

Este registro conserva las decisiones técnicas, sus motivos y consecuencias.

## DEC-001 — UUID como clave primaria

- Contexto: Las entidades se exponen mediante una API y pueden originarse en
  distintos procesos.
- Decisión: Usar UUID generados en PostgreSQL como claves primarias y conservar
  claves candidatas mediante restricciones e índices únicos.
- Motivo: Evitar enumeración, mantener un tipo uniforme y desacoplar la identidad
  técnica de atributos mutables como el correo.
- Consecuencias: Los índices son mayores que con enteros, pero la escala de la
  prueba hace aceptable el costo.
- Requisito afectado: Modelo ER y justificación del tipo de clave.

## DEC-002 — Historial inmutable de versiones de mensajes

- Contexto: Las ediciones y eliminaciones deben conservar el estado original ante
  errores y el borrado físico está prohibido.
- Decisión: Separar la identidad del mensaje en `rw_messages` de su contenido
  versionado en `rw_message_versions`; eliminar significa asignar `rw_deleted_at`.
- Motivo: Permite rollback, auditoría y regeneración consistente de búsqueda y
  embeddings.
- Consecuencias: Leer el contenido actual requiere seleccionar la última versión y
  se necesita una función transaccional para editar.
- Requisito afectado: Edición, eliminación lógica, búsqueda y RAG.

## DEC-003 — Membresía como frontera de autorización

- Contexto: Ningún usuario puede acceder, buscar o consultar por IA mensajes de
  canales ajenos.
- Decisión: Centralizar la pertenencia en `rw_channel_members` y aplicar RLS usando
  el actor transaccional `app.current_user_id`.
- Motivo: Una única regla verificable protege lectura, escritura, búsqueda y RAG.
- Consecuencias: Toda operación autenticada debe ejecutarse dentro de una
  transacción que establezca el actor, usando un rol sin `BYPASSRLS`.
- Requisito afectado: Autorización, RLS y recuperación segura de contexto.

## DEC-004 — Corpus sin contraseñas

- Contexto: La prueba se invalida si se almacenan contraseñas en texto plano.
- Decisión: `seed.json` no contiene contraseñas ni hashes compartidos. El futuro
  cargador obtendrá `DEMO_USER_PASSWORD` del entorno y persistirá un hash seguro.
- Motivo: Evitar secretos en Git y garantizar que la única representación
  persistente sea un hash.
- Consecuencias: La carga del corpus requerirá esa variable de entorno.
- Requisito afectado: Autenticación, carga reproducible y seguridad.

## DEC-005 — Acciones referenciales explícitas

- Contexto: El enunciado exige justificar cada `ON DELETE` y el historial es
  auditable.
- Decisión: Usar `RESTRICT` para usuarios, canales, mensajes citados y demás
  entidades de negocio. Usar `CASCADE` solo desde mensajes hacia versiones y
  recibos, y desde interacciones IA hacia citas. Usar `SET NULL` al eliminar un
  refresh token referenciado como reemplazo.
- Motivo: Impedir pérdida accidental de negocio, eliminando automáticamente solo
  registros que no tienen significado independiente de su padre.
- Consecuencias: Usuarios, canales y mensajes se desactivan, archivan o eliminan
  lógicamente; su eliminación física requiere resolver primero todas las
  referencias.
- Requisito afectado: FK con `ON DELETE` explícito y conservación del historial.

## DEC-006 — Dimensión inicial de embeddings

- Contexto: `pgvector` necesita dimensiones consistentes para comparar e indexar
  vectores y el proveedor configurado es Gemini.
- Decisión: Usar `vector(1536)` y guardar el modelo utilizado en
  `rw_embedding_model`.
- Motivo: Es compatible con `gemini-embedding-001` y evita mezclar
  accidentalmente dimensiones incompatibles.
- Consecuencias: Cambiar a un proveedor con otra dimensión requerirá una migración
  o adaptar el proveedor a 1536 dimensiones. La interfaz de IA seguirá siendo
  intercambiable en el backend.
- Requisito afectado: Base vectorial, embeddings y proveedor intercambiable.

## DEC-007 — Rol runtime sin escritura directa

- Contexto: Usar el propietario de las tablas desde el backend anularía la defensa
  en profundidad de RLS y aumentaría el impacto de una inyección SQL.
- Decisión: Separar `riwi_app`, reservado para migraciones, de `riwi_runtime`, usado
  por la API sin `BYPASSRLS` ni privilegios administrativos. Las escrituras se
  realizan únicamente mediante funciones autorizadas.
- Motivo: Aplicar mínimo privilegio y mantener validaciones y cambios dentro de una
  única transacción PostgreSQL.
- Consecuencias: El backend debe abrir una transacción, fijar el actor y llamar las
  funciones; no puede ejecutar DML arbitrario.
- Requisito afectado: RLS, rol de aplicación, funciones transaccionales y ausencia
  de rastros parciales.

## DEC-008 — Interpretación literal de procedimientos de usuarios

- Contexto: El enunciado solicita procedimientos para consulta, edición y
  eliminación de usuarios, aunque la descripción también enfatiza mensajes.
- Decisión: Implementar literalmente `rw_search_users` y `rw_manage_user`, además
  de funciones separadas para editar y eliminar lógicamente mensajes.
- Motivo: Cubrir ambas interpretaciones sin omitir la lógica central de mensajería.
- Consecuencias: “Eliminar usuario” significa desactivarlo; no se destruye su
  historial ni se permite administrar perfiles ajenos sin un futuro rol autorizado.
- Requisito afectado: Procedimientos almacenados y conservación del historial.

## DEC-009 — Configuración full-text neutral

- Contexto: Los mensajes pueden estar en español o inglés y una configuración
  lingüística única podría eliminar o transformar términos válidos del otro idioma.
- Decisión: Construir `rw_search_vector` y consultas con la configuración `simple`.
- Motivo: Mantener una tokenización predecible y bilingüe sin duplicar índices.
- Consecuencias: No existe stemming lingüístico avanzado; a cambio, todos los
  idiomas comparten el mismo índice GIN y el resaltado es consistente.
- Requisito afectado: Búsqueda bilingüe y resaltado del término.

## DEC-010 — Cursor por secuencia del canal

- Contexto: `OFFSET` está prohibido y el historial debe permanecer estable mientras
  llegan mensajes nuevos.
- Decisión: Paginar hacia atrás mediante `rw_sequence_number < before_sequence`,
  ordenado de forma descendente y respaldado por un índice compuesto.
- Motivo: El cursor es pequeño, monotónico por canal y no cambia cuando se editan
  mensajes.
- Consecuencias: La creación concurrente debe serializar la asignación de secuencia,
  resuelta mediante el advisory lock transaccional de `rw_send_message`.
- Requisito afectado: Historial con paginación keyset y mensajería concurrente.

## DEC-011 — Repository como puerto de aplicación

- Contexto: El dominio no puede depender de NestJS ni del driver PostgreSQL y los
  casos de uso deben permanecer delgados.
- Decisión: Aplicar el patrón Repository mediante una interfaz definida en
  aplicación y un adaptador `PostgresMessagingRepository` en infraestructura.
- Motivo: Cumplir inversión de dependencias, facilitar pruebas con dobles y
  concentrar el mapeo SQL en un único borde.
- Consecuencias: NestJS necesita componer el puerto mediante un token de inyección;
  cambiar de almacenamiento no modifica controladores, dominio o casos de uso.
- Requisito afectado: Clean Architecture, SOLID y patrón de diseño justificado.

## DEC-012 — Endpoints cerrados hasta disponer de JWT

- Contexto: La autenticación se implementa en la Tarea 6 y el enunciado prohíbe
  obtener el actor del body.
- Decisión: Los controladores leen exclusivamente `request.user.id`; mientras no
  exista el guard JWT responden 401 en lugar de aceptar un header temporal.
- Motivo: Evitar introducir una ruta de autenticación débil que pueda sobrevivir
  accidentalmente en la entrega.
- Consecuencias: En esta tarea la integración funcional se prueba directamente en
  el puerto de aplicación; los endpoints protegidos se habilitarán en la Tarea 6.
- Requisito afectado: API REST y usuario exclusivamente desde el token.

## DEC-013 — Refresh JWT en cookie y hash en base de datos

- Contexto: El refresh token debe rotarse, almacenarse de forma segura y no quedar
  accesible a JavaScript del navegador.
- Decisión: Entregarlo en cookie HttpOnly `SameSite=Strict`, firmarlo con un secreto
  distinto y persistir únicamente SHA-256 del token completo.
- Motivo: El token tiene alta entropía, por lo que SHA-256 permite búsqueda exacta
  segura; la cookie reduce exposición ante XSS.
- Consecuencias: El frontend debe enviar credenciales en las peticiones de refresh y
  el despliegue HTTPS debe habilitar `Secure` mediante `NODE_ENV=production`.
- Requisito afectado: Refresh token rotativo y almacenamiento seguro.

## DEC-014 — Revocación de familia ante reutilización

- Contexto: Presentar nuevamente un refresh token ya rotado indica copia o robo.
- Decisión: Bloquear el registro, detectar `rw_revoked_at` y revocar atómicamente
  todos los tokens de su familia.
- Motivo: Impedir que tanto el atacante como una sesión potencialmente comprometida
  continúen renovando accesos.
- Consecuencias: El usuario debe iniciar sesión nuevamente después de una detección;
  los access tokens ya emitidos expiran naturalmente en un máximo de 15 minutos.
- Requisito afectado: Rotación segura y revocación de refresh tokens.

## DEC-015 — Escrituras REST y eventos Socket.IO

- Contexto: Aceptar escrituras por REST y WebSocket duplicaría validación, manejo de
  errores y rutas de seguridad.
- Decisión: Mantener comandos de mensajes en REST y usar Socket.IO exclusivamente
  para publicar cambios confirmados.
- Motivo: Conservar un único camino transaccional con JWT, casos de uso, funciones
  PostgreSQL y RLS.
- Consecuencias: El cliente realiza envío optimista por REST y recibe confirmaciones
  propias y ajenas por eventos; debe reconciliar mensajes por identificador.
- Requisito afectado: Mensajería en tiempo real y estados pendiente/enviado/fallido.

## DEC-016 — Salas calculadas en el servidor

- Contexto: Permitir que el cliente indique libremente el canal al que desea
  suscribirse podría filtrar mensajes privados.
- Decisión: Consultar las conversaciones autorizadas al conectar y unir el socket a
  salas internas sin exponer un evento de `join`.
- Motivo: Aplicar la misma frontera de membresía usada por RLS antes de cualquier
  entrega en tiempo real.
- Consecuencias: Si cambia una membresía durante una conexión, el servidor deberá
  refrescar las salas o el cliente reconectarse; ese flujo se añadirá cuando exista
  administración dinámica de canales.
- Requisito afectado: Tiempo real y prohibición de acceso a contenido ajeno.

## DEC-017 — Proveedor de IA seleccionable por configuración

- Contexto: El Copilot no debe quedar acoplado a una API comercial concreta.
- Decisión: Definir el puerto `AiProvider`, implementar adaptadores para Gemini y
  OpenAI, y seleccionarlos mediante `AI_PROVIDER` durante la composición de NestJS.
- Motivo: Cambiar de proveedor sin modificar casos de uso, persistencia, permisos,
  rutas HTTP ni frontend.
- Consecuencias: Cada adaptador produce vectores de 1536 dimensiones y necesita su
  clave, URL y modelos. Un proveedor desconocido impide el arranque.
- Requisito afectado: Proveedor de IA intercambiable.
