# Mensajería en tiempo real

## Transporte

Socket.IO publica el namespace `/messaging`. El cliente entrega el access JWT en
`auth.token` durante el handshake. El gateway verifica firma, tipo, emisor,
audiencia y expiración con el mismo servicio usado por REST.

Una conexión sin token o con token inválido recibe `auth.error` con código
`INVALID_ACCESS_TOKEN` y se desconecta. Una conexión válida también se desconecta
cuando alcanza el `exp` del access token.

## Salas autorizadas

Al conectar, el servidor obtiene todas las conversaciones mediante una sola
consulta protegida y une el socket a salas internas `channel:<uuid>`. No existe un
evento público para solicitar ingreso a otra sala; las salas nunca se derivan de
datos enviados libremente por el cliente.

El evento inicial es `session.ready` e incluye `userId` y los `channelIds`
autorizados.

## Escrituras y eventos

Las escrituras continúan realizándose por REST. Esto conserva DTO, correlation ID,
JWT, casos de uso, transacción PostgreSQL y RLS en un único camino. Cuando el
repositorio confirma el `COMMIT`, el caso de uso publica:

- `message.created`: mensaje `sent`, contenido, autor, canal y secuencia.
- `message.edited`: identificador, canal, contenido, versión y fecha.
- `message.deleted`: identificador, canal y fecha de borrado lógico.

El bus interno implementa el puerto `MessageEventPublisher`; los casos de uso no
dependen de Socket.IO. El gateway adapta los eventos y los emite exclusivamente a la
sala del canal.

Los estados `pending` y `failed` son estados optimistas del cliente que se
implementarán en la Tarea 8. PostgreSQL y la respuesta confirmada usan `sent`; un
error REST transforma el mensaje optimista en `failed` sin emitir eventos.

## Pruebas multiusuario

- Socket sin token: rechazado.
- Bruno y Carla: dos salas autorizadas cada uno.
- Mensaje General: ambos reciben creación, edición y borrado.
- Mensaje privado Ana–Bruno: Bruno lo recibe y Carla no.
- Escritura de Carla en el privado Ana–Bruno: HTTP 403 y cero eventos.
- Los mensajes creados durante la prueba terminaron con borrado lógico.
