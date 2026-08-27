# Autenticación y autorización

## Tokens

- El access token es un JWT firmado con `JWT_SECRET`, dura 900 segundos por defecto
  e incluye `sub`, correo, nombre, cargo, locale, `jti` y `type=access`.
- El refresh token es un JWT firmado con un secreto diferente, dura siete días e
  incluye `sub`, `jti`, familia y `type=refresh`.
- Emisor y audiencia se verifican en ambos tipos de token.
- Los secretos deben tener al menos 32 caracteres, ser diferentes y permanecen
  únicamente en `.env`.

El refresh token se entrega en una cookie `HttpOnly`, `SameSite=Strict`, limitada a
`/api/auth`; en producción también usa `Secure`. El body solo recibe el access token
y el perfil público.

## Persistencia y rotación

PostgreSQL nunca recibe el JWT de refresh original. Solo guarda su SHA-256, seguro
para tokens aleatorios de alta entropía, junto con `jti`, familia, expiración,
revocación y reemplazo.

`rw_rotate_refresh_token` bloquea el token presentado y, dentro de una transacción:

1. Comprueba existencia, revocación, expiración y usuario activo.
2. Inserta el nuevo hash con la misma familia.
3. Revoca el anterior y enlaza su reemplazo.
4. Devuelve el perfil actual para generar el nuevo access token.

Si se reutiliza un token revocado, todos los tokens de esa familia son revocados y
la API responde 401. Esta revocación se confirma antes de que el caso de uso genere
el error HTTP.

## Rutas

| Método | Ruta | Protección |
|---|---|---|
| POST | `/api/auth/login` | Pública; correo y contraseña. |
| POST | `/api/auth/refresh` | Pública; exige cookie refresh válida y la rota. |
| POST | `/api/auth/logout` | Bearer access + cookie; revoca la familia y limpia la cookie. |

El guard global rechaza cualquier ruta no marcada `@Public()`. Los controladores de
negocio reciben el actor desde `request.user.id`, que procede exclusivamente del
`sub` verificado del access token. Después PostgreSQL vuelve a validar el usuario y
RLS mediante `rw_set_actor`.

## Contraseñas

El corpus genera hashes bcrypt con costo 12 dentro de PostgreSQL. El backend obtiene
el hash a través de una función con privilegios mínimos y lo compara mediante
`bcryptjs`; nunca retorna el hash por HTTP ni registra credenciales.

## Pruebas de seguridad

- Credenciales incorrectas: 401 con mensaje genérico.
- Login correcto: access token y cookie segura.
- Access token válido: acceso a exactamente dos conversaciones de Bruno.
- Sin access token: 401.
- Rotación válida: 200 y nuevo access funcional.
- Reutilización del refresh anterior: 401.
- Token rotado de una familia comprometida: 401.
- Logout: 204; refresh posterior: 401.
- Seis tokens de prueba almacenados: seis hashes SHA-256 y cero JWT crudos.
- El rol runtime tiene cero grants directos sobre `rw_refresh_tokens`.
