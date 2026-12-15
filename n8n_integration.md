# Integración CrocScale IA · Bot Omnicanal (WhatsApp / IG / FB) ↔ Turnero JF Barbería

## 1. Base de Datos en Vivo (Supabase)
1. Ejecutar [supabase_schema.sql](supabase_schema.sql) en el SQL Editor de Supabase.
2. En el turnero web, abrir la pestaña **Panel Jonás → Conexión Producción** y pegar:
   - **Supabase Project URL**
   - **Supabase Anon Key**
   - **Webhook n8n** (opcional, para que cuando alguien reserve desde la web, el bot le mande confirmación automática por WhatsApp).

## 2. Tools del Agente de IA en n8n (WhatsApp + Instagram + Facebook)

### Tool A: Consultar horarios libres (`GET`)
```http
GET https://<TU-PROYECTO>.supabase.co/rest/v1/jf_appointments?date=eq.2026-12-15&barber_id=eq.bruce&select=hour
apikey: <SUPABASE_SERVICE_KEY>
Authorization: Bearer <SUPABASE_SERVICE_KEY>
```
Restar las horas devueltas del array fijo `[10, 11, 12, 13, 14, 15, 16, 17, 18]` (cada turno dura 1 hora, de 10:00 a 19:00 hs).

### Tool B: Guardar turno en vivo (`POST`)
```http
POST https://<TU-PROYECTO>.supabase.co/rest/v1/jf_appointments
apikey: <SUPABASE_SERVICE_KEY>
Authorization: Bearer <SUPABASE_SERVICE_KEY>
Content-Type: application/json
Prefer: return=representation

{
  "barber_id": "bruce",
  "date": "2026-12-15",
  "hour": 15,
  "client_name": "Lautaro Acosta",
  "client_phone": "5491164201915",
  "service": "Corte + Barba Completo",
  "channel": "whatsapp",
  "notes": "Reservado vía bot WhatsApp"
}
```
> Al insertar la fila, **Supabase Realtime** empuja el evento automáticamente al turnero web y a la **Pantalla Salón** sin recargar la página. Si dos personas intentan tomar la misma hora al mismo segundo, la restricción `UNIQUE (barber_id, date, hour)` rechaza el duplicado y el bot le ofrece otro horario.

### Webhook saliente (Web → n8n)
Cuando un cliente reserva desde la página web, el frontend dispara un `POST` al Webhook de n8n configurado con este payload:
```json
{
  "event": "new_booking",
  "shop": "JF Barbería",
  "barber_id": "bruce",
  "barber_name": "Bruce",
  "date": "2026-12-15",
  "hour": 15,
  "client_name": "Lautaro Acosta",
  "client_phone": "11 6420-1915",
  "service": "Servicio VIP Granate",
  "channel": "web",
  "notes": ""
}
```
