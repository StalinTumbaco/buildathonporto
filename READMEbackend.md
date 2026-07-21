# Backend — AgroClima IA

Se implementó como una **Supabase Edge Function** para no exponer `OPENAI_API_KEY` al navegador.

## Función `analizarRiesgo`

`POST /functions/v1/analizarRiesgo` recibe el JWT de la sesión anónima y este cuerpo:

```json
{
  "campoId": "uuid-del-campo",
  "cultivo": "cacao",
  "clima": { "daily": {}, "current": {} },
  "ubicacion": { "lat": -1.0546, "lon": -80.4545 }
}
```

`campoId` es necesario para guardar la trazabilidad solicitada en `analisis`. El resultado contiene `resultado` (la respuesta de IA) y `analisis` (la fila guardada). La implementación usa Responses API con `text.format` y JSON Schema estricto, valida de nuevo en TypeScript y reintenta una sola vez si la respuesta no cumple el contrato.

## Variables

| Variable | Dónde vive |
| --- | --- |
| `OPENAI_API_KEY` | Secret de Edge Functions; nunca en Next.js ni en el repositorio. |
| `SUPABASE_URL` | Inyectada por Supabase al desplegar; en `supabase/functions/.env` para local. |
| `SUPABASE_ANON_KEY` | Inyectada por Supabase; en `.env` local. Se usa para conservar el JWT del usuario. |
| `SUPABASE_SERVICE_ROLE_KEY` | No se usa en esta función. No ponerla en frontend. |

## Local y despliegue rápido

1. Instala la CLI: `npm install -g supabase`.
2. En la raíz del repo: `supabase init`, `supabase link --project-ref gohdgdksqfqpwpntpyll` y `supabase start`.
3. Copia `supabase/functions/.env.example` a `supabase/functions/.env` y completa `OPENAI_API_KEY`.
4. Ejecuta `supabase db push` y luego `supabase functions serve analizarRiesgo --env-file supabase/functions/.env`.
5. Para producción: `supabase secrets set OPENAI_API_KEY=...` y `supabase functions deploy analizarRiesgo`.

La migración crea las tres tablas, sus índices y el bucket privado `cultivo-imagenes`. Por petición del hackathon, no contiene RLS ni políticas de Storage aún. Por ello las cargas directas al bucket desde navegador se dejan para la siguiente iteración con sus políticas correspondientes.

## Auth anónimo

No se activa por SQL en Supabase Cloud. En el dashboard del proyecto **Hakathon** abre **Authentication → Providers → Anonymous Sign-Ins**, activa **Enable Anonymous Sign-Ins** y guarda. En el frontend se inicia con:

```ts
await supabase.auth.signInAnonymously();
```

## Invocación desde el frontend

```ts
const { data, error } = await supabase.functions.invoke("analizarRiesgo", {
  body: { campoId, cultivo, clima, ubicacion: { lat, lon } },
});
if (error) throw error;
```
