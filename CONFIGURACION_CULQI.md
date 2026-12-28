# Pago del plan con Culqi — landing CaseritoAI

## Cómo funciona (v2.3)

La app **no cobra** (política de pagos de Google Play). El pago ocurre en esta web:

1. El superadmin toca «Enviar enlace de pago» en el panel de Negocios, o el job diario
   manda el correo de vencimiento con el enlace.
2. El cliente abre `https://caserito.hameraidata.com/pagar?t=<token>`.
3. La página pide a la API (`https://caseritoai.hameraidata.com/api/v1/pagos/enlace/<token>`)
   el negocio, su estado y los planes con la clave **pública** de Culqi.
4. El cliente paga en el formulario oficial de Culqi (con 3D Secure). Culqi devuelve un token
   de un solo uso.
5. La página manda el token a `POST /api/v1/pagos/enlace/<token>/cobrar`. **El servidor** calcula el
   monto según el plan, cobra con la clave secreta y activa el plan al instante.
6. Respaldo: el webhook `POST /api/v1/pagos/webhook/culqi` activa el plan si el cargo
   se cobró pero la página no recibió la respuesta (se verifica el cargo consultando a Culqi).

## Reglas de seguridad

- Este sitio es **estático** (GitHub Pages): no tiene base de datos ni claves secretas.
  **Nunca** pongas `CULQI_SECRET_KEY` ni la URL de Neon aquí.
- Las claves de Culqi se configuran en la app → panel del superadmin → «Planes, Culqi e IA».
- El enlace vence a las 72 h, sirve para un solo pago y solo para el plan de ese negocio.

## Configurar en Culqi (una vez)

1. **Dominio permitido / 3D Secure:** registra `caserito.hameraidata.com` en el panel de Culqi
   (CulqiPanel → Desarrollo → dominios), porque el formulario y Culqi3DS corren en este dominio.
2. **Webhook:** CulqiPanel → Desarrollo → Eventos/Webhooks → evento `charge.creation.succeeded` →
   URL `https://caseritoai.hameraidata.com/api/v1/pagos/webhook/culqi`.
   Opcional: define `CULQI_WEBHOOK_TOKEN` en la Lambda y usa la URL con `?k=<ese valor>`.
