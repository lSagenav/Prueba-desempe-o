1.
Análisis y diseño
•
Modelo entidad-relación con claves y cardinalidades.
•
Justificación de tipos de clave.
•
Normalización documentada hasta 3FN.
•
seed.json completo con entidades, relaciones y reglas.
2.
PostgreSQL
•
Nombre bd_nombre_apellido_clan.
•
Tablas y columnas en inglés con prefijo rw_.
•
PK, FK y ON DELETE justificados.
•
UNIQUE, índice único parcial, NOT NULL y CHECK.
•
Fechas timestamptz manejadas en UTC.
•
Migraciones, DDL, DML y carga del corpus.
3.
Seguridad y lógica SQL
•
Funciones transaccionales con rollback completo.
•
Rol de aplicación sin BYPASSRLS.
•
RLS sobre canales y mensajes.
•
Actor mediante app.current_user_id.
•
Vista de conversaciones.
•
Mínimo dos procedimientos almacenados.
•
Edición segura y borrado lógico.
•
Trigger para mantener los vectores.
4.
Consultas obligatorias
•
Historial con paginación keyset.
•
Búsqueda con texto resaltado.
•
Recuperación vectorial con permisos aplicados en SQL.
•
Consumo acumulado del copiloto por usuario.
•
Sin OFFSET ni SQL concatenado.
5.
Backend
•
Clean Architecture real.
•
Dominio independiente de NestJS y PostgreSQL.
•
Casos de uso delgados.
•
Principios SOLID demostrables.
•
Patrón de diseño justificado si se utiliza.
•
Errores uniformes.
•
Códigos HTTP correctos.
•
Correlation ID.
•
Swagger/OpenAPI o colección Postman.
6.
Autenticación
•
Contraseñas con hash seguro.
•
Login.
•
Access token de corta duración.
•
Refresh token rotativo y almacenado de forma segura.
•
Guards para proteger rutas.
•
Usuario tomado exclusivamente del token.
•
Propagación del actor a PostgreSQL y RLS.
7.
Mensajería
•
Canales y membresías.
•
Envío de mensajes.
•
Edición y borrado lógico.
•
Estados pendiente, enviado y fallido.
•
Historial diferido.
•
Mensajería en tiempo real.
•
Búsqueda de conversaciones o mensajes.
8.
Frontend
•
Zona de conversación.
•
Panel del copiloto.
•
Perfil del usuario.
•
Login.
•
Estados de carga, vacío y error.
•
Preservación del scroll al cargar mensajes anteriores.
•
Diseño móvil y escritorio.
•
Internacionalización español/inglés.
•
Textos fuera de los componentes.
9.
Copiloto RAG
•
Embeddings y almacenamiento vectorial.
•
Recuperación limitada a canales autorizados.
•
Contexto del usuario construido en el servidor.
•
Respuestas con citas a mensajes.
•
Respuesta honesta sin contexto.
•
Negativas por permisos y fuera de alcance.
•
Proveedor de IA intercambiable.
•
System prompt versionado.
•
Protección contra prompt injection.
10.
Pruebas y evidencias
•
Prueba con PostgreSQL real que rechace a un no miembro.
•
Prueba que no devuelva mensajes privados ajenos.
•
Idealmente, pruebas adicionales de autenticación y RLS.
•
Capturas o video de máximo 5 minutos.
•
Demostración de login, mensaje, búsqueda, RAG con citas y negativa.
11.
Entrega y despliegue
•
docker compose up levanta todo.
•
Comando de migración documentado.
•
Comando para cargar el corpus.
•
.env.example sin secretos.
•
Instalación reproducible desde una máquina limpia.
•
README.md.
•
ARCHITECTURE.md.
•
DECISIONS.md.
•
Modelo ER exportado.
•
Scripts SQL y evidencias.
•
URL del repositorio.
