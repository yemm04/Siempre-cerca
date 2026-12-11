# Siempre Cerca

Plataforma web comunitaria para **alertar y buscar personas y mascotas extraviadas en Lima, Perú**.
Todo funciona con datos reales guardados en **PostgreSQL**; no hay datos de ejemplo fijos en la web.

> ⚠️ No sustituye a la Policía Nacional (105) ni a otros servicios de emergencia.

## ¿Qué hace?

| Función | Cómo funciona |
|---|---|
| **Identidad por celular** | Al registrarse se verifica el número con un código por SMS (Twilio Verify). Un número = una cuenta, para siempre. |
| **Crear alerta** | Formulario de 4 pasos (datos, foto, ubicación en el mapa, contacto). |
| **Revisión automática** | Sin moderador de por medio. Cada alerta recibe un **puntaje de riesgo** (reglas + IA opcional): bajo → se publica sola; medio → "en revisión" (lo único que ve el equipo); alto → se rechaza sola con el motivo. |
| **Reputación** | Sube cuando una alerta termina en "encontrado" y baja con rechazos o denuncias. Decide cuántas alertas por día puede publicar cada persona y cuánto pesa el riesgo de lo que publica. |
| **Mapa tipo juego** | Leaflet + OpenStreetMap: tu ubicación (punto azul), pines por tipo y urgencia, pines agrupados, círculo del radio probable y mapa de calor de las zonas más probables. Al tocar un pin: ficha completa con "Lo vi", "Ver ficha completa" y "Unirme a la búsqueda". |
| **Zonas prioritarias** | El servidor calcula el radio probable (según perro, gato, niño, adulto o adulto mayor y el tiempo transcurrido), puntúa celdas del mapa y sugiere a cada voluntario el cuadrante que más necesita ayuda. |
| **Seguir un caso** | Quien se une recibe cada nueva pista (en la app y por correo, máx. 1 correo cada 15 min por caso) y el aviso final. |
| **Marcar como encontrado** | Solo quien creó la alerta (o el equipo) puede cerrarla; se avisa a quienes ayudaron. |
| **Archivado automático** | Alertas sin actividad se archivan solas (14 días, con aviso 2 días antes); el dueño puede reactivarlas. |
| **IA opcional** | Segunda opinión al revisar anuncios, consejos de búsqueda, resumen de pistas y asistente de ayuda. Sin clave, todo tiene una versión sin IA. |
| **Denuncias** | Con 3 denuncias distintas, una alerta se oculta hasta que el equipo la revise. |
| **Panel de administración** | Resumen con estado de la automatización, cola ordenada por riesgo (con los motivos), usuarios, avistamientos e historial. |
| **Casos de prueba** | `npm run seed:demo` carga casos de ejemplo marcados "CASO DE PRUEBA"; `npm run seed:demo -- --remove` los borra. |

## Arquitectura (simple)

```
Navegador (HTML/CSS/JS)  ──HTTP(S)──▶  Servidor Node.js (server/)  ──SSL──▶  PostgreSQL (Neon)
        ▲                                   │
        └──── mismo servidor entrega ───────┤──▶ API de Twilio Verify (SMS)
              la página (public/)           └──▶ API de Brevo (correos)
```

El navegador **nunca** habla con la base de datos: todo pasa por el servidor, que valida y decide qué datos puede ver cada persona.

```
siempre-cerca/
├── public/            # La web (lo que ve el usuario): index.html, css/, js/
│   └── js/            #   screens/ (pantallas) → services/ → adapters/http/ (llamadas a la API)
├── server/            # El servidor: index.js, routes/ (auth, cases, community, admin), lib/
├── db/schema.sql      # Tablas de PostgreSQL (se crean solas al iniciar)
├── tests/e2e.js       # Pruebas automáticas del servidor (200 comprobaciones, con IA simulada)
├── .env.example       # Plantilla de variables secretas
└── docs/              # Documentación
```

Solo hay **una dependencia externa**: `pg` (el conector oficial de PostgreSQL). Todo lo demás (contraseñas, sesiones, límites de uso) usa módulos nativos de Node.

## Seguridad incluida

- **Contraseñas**: hash `scrypt` con sal única (nunca se guardan ni se envían de vuelta).
- **Sesión**: cookie `HttpOnly` + `Secure` + `SameSite=Lax`; en la base solo se guarda el *hash* del token. Al suspender a un usuario o cambiar su contraseña, sus sesiones se cierran al instante.
- **Anti-CSRF**: cabecera obligatoria `X-Requested-With` + comprobación de `Origin`.
- **Inyección SQL**: todas las consultas son parametrizadas.
- **XSS**: todo texto de usuarios se escapa al mostrarse; política `Content-Security-Policy` estricta (sin scripts inline); fotos solo en base64 `jpeg/png/webp` validadas (nada de SVG ni URLs externas).
- **Fuerza bruta**: límite por IP y bloqueo tras 8 intentos fallidos por usuario; códigos de correo de 6 dígitos con 5 intentos máx. y vencimiento de 10 min.
- **Privacidad**: el teléfono de contacto de una alerta solo lo ve su dueño y el equipo; los voluntarios se muestran como "Ana M."; la ubicación guardada del usuario se redondea (~1 km); el login no revela si un usuario existe; "olvidé mi contraseña" responde igual exista o no la cuenta.
- **Permisos**: cada ruta `/api/admin/*` valida el rol en el servidor; solo el dueño puede cerrar su alerta.
- **Secretos** solo en variables de entorno (`.env` está en `.gitignore`).
- **Costos y abuso**: tope diario de SMS y de llamadas a la IA; límites por usuario y por IP (holgados, porque un salón comparte IP).
- **IA**: nunca recibe teléfonos, correos ni nombres de usuarios; los textos se tratan como datos (no como instrucciones); su respuesta se valida y solo aporta puntos o texto de apoyo.

## Ejecutar

Necesitas Node.js 20+ y una base PostgreSQL (la de Neon sirve).

```bash
npm install
cp .env.example .env      # en Windows: copy .env.example .env  → y pega tu DATABASE_URL
npm start                 # abre http://localhost:4000
npm run check             # comprueba que tus claves (base, SMS, correo, IA) funcionan
npm run seed:demo         # (opcional) casos de prueba marcados como tales
npm run make-admin -- tucorreo@gmail.com   # te vuelve administrador
```

Hacerte administrador también se puede en el **SQL Editor** de Neon: `UPDATE users SET role='admin' WHERE lower(email)='tucorreo@gmail.com';`

Sin claves, el sistema funciona en **modo prueba**: el código SMS sale en la consola (`[SMS simulado]`), los correos también (`[correo simulado]`) y la IA queda apagada.

## Conectar las APIs

Todo se pega en el `.env`. La guía paso a paso (Twilio, Brevo, IA, límites gratuitos y cómo comprobar cada una) está en el documento **"Guía de APIs e IA"** que acompaña al proyecto. Resumen:

| Servicio | Para qué | Variables | ¿Gratis? |
|---|---|---|---|
| Neon (PostgreSQL) | Base de datos | `DATABASE_URL` | Sí |
| Twilio Verify | SMS de verificación | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SID` | Prueba con límites: solo a números verificados en Twilio |
| Brevo | Correos | `BREVO_API_KEY`, `MAIL_FROM` | Plan gratuito con tope diario |
| IA (Gemini o Claude) | Revisión, consejos, resumen, asistente | `AI_PROVIDER`, `AI_API_KEY` | Depende del proveedor; revisa sus límites |

## Cómo decide el sistema (para explicarlo)

1. **Puntaje de riesgo (0–100)**: suma puntos por enlaces, pagos, spam, lenguaje ofensivo, nombre sin sentido, texto y tipo incoherentes, falta de foto, ubicación fuera de Lima, duplicados cercanos, rechazos previos y cuenta recién creada; resta si el usuario tiene buena reputación. Con IA, un modelo da una segunda opinión solo en los casos dudosos.
2. **Decisión**: menos de 35 se publica; de 35 a 69 queda en revisión; 70 o más se rechaza con el motivo. La IA nunca decide sola: solo suma puntos.
3. **Zonas de búsqueda**: radio = velocidad estimada × horas × 0,55 (con tope por tipo); cada celda puntúa por cercanía al punto de partida y a las pistas recientes (con caída en el tiempo); las zonas ya inspeccionadas bajan de prioridad y el cuadrante sugerido reparte voluntarios.
4. **Costos bajo control**: la IA tiene tope diario (`AI_DAILY_LIMIT`), los SMS también (`SMS_DAILY_LIMIT`) y las respuestas de IA se guardan en la base de datos.
