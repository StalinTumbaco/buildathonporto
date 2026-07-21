# AgroClima IA — Prompts de desarrollo para el hackathon

División del trabajo en **2 personas** + explicación de qué modelo de OpenAI usar y por qué.

---

## 1. Qué modelo de OpenAI usar

A julio de 2026, la línea vigente de OpenAI ya no es GPT-4o/GPT-4.1 como principal, sino la familia **GPT-5.6**, que tiene tres niveles:

| Nivel | Costo aprox. (input/output por 1M tokens) | Cuándo usarlo |
|---|---|---|
| **GPT-5.6 Luna** | $1 / $6 | Tareas de clasificación + JSON estructurado, contexto corto-medio, rapidez. |
| **GPT-5.6 Terra** | $2.50 / $15 | Cuando necesitas razonamiento un poco más fino (ej. cruzar varios factores climáticos con matices agronómicos). |
| **GPT-5.6 Sol** | $5 / $30 | Reservado para tareas muy complejas — no lo necesitas aquí. |

**Recomendación para el hackathon: `gpt-5.6-luna`**

Por qué:
- Tu tarea es acotada: recibe un JSON de clima (Open-Meteo) + un cultivo (string) + devuelve un JSON con `nivel_riesgo`, `tipo_riesgo`, `recomendaciones[]`. No requiere razonamiento profundo tipo o-series, es más bien clasificación + generación de texto corto siguiendo un schema.
- Es el más barato y rápido de la familia → importante porque en la demo vas a llamar la API en vivo y no quieres latencia.
- Soporta structured outputs (JSON schema) igual que los niveles superiores.
- Si en las pruebas ves que las recomendaciones salen genéricas o poco específicas por cultivo, sube a **Terra** solo para esa llamada — es un cambio de una palabra en el código (`model: "gpt-5.6-terra"`), no hay que rediseñar nada.

No hace falta usar modelos de razonamiento (o-series) aquí; están pensados para problemas de lógica/matemática compleja y son más lentos y caros sin aportar nada extra en este caso.

---

## 2. División de roles

- **Persona A — Frontend / Mapa / UI:** Leaflet + Leaflet.Draw + Turf.js + Tailwind + conexión a Supabase desde el cliente + Open-Meteo.
- **Persona B — Backend de IA / Supabase / Integración OpenAI:** esquema de Supabase, RLS, Storage, Edge Function (o endpoint) que llama a OpenAI con structured output, y el pegado final de resultados a las tarjetas.

Esta división permite que ambos trabajen en paralelo desde el minuto 1: A no depende de que B termine el backend para maquetar la UI (puede mockear la respuesta de riesgo mientras tanto), y B no depende del mapa para construir y probar el prompt de OpenAI.

Los prompts de abajo están escritos para pegarlos directamente en Claude Code / Codex / Cursor, etc. Cada uno es autocontenido.

---

## 3. PROMPT — Persona A (Frontend / Mapa / UI)

```
Estoy construyendo "AgroClima IA" para un hackathon de 3 horas (track Riesgos / Agenda 2030,
ODS 13 y ODS 2). Es una app donde un productor agrícola de Portoviejo, Manabí, Ecuador dibuja
el área de su cultivo sobre un mapa y recibe un análisis de riesgo climático.

Necesito que construyas el FRONTEND completo con:

STACK
- React + Vite (o Next.js si prefieres, pero mantenlo simple para un proyecto de 3 horas)
- Tailwind CSS para todo el diseño (moderno, limpio, con buen uso de espacios,
  tarjetas con sombra suave, colores que transmitan "agro + clima": verdes, ámbar
  para alertas, rojo para riesgo alto)
- Leaflet + react-leaflet + leaflet-draw para el mapa y el dibujo de polígonos
- @turf/turf para calcular el centroide del polígono dibujado
- @supabase/supabase-js como cliente

MAPA
- El mapa debe centrarse por defecto en Portoviejo, Ecuador: latitud -1.0546, longitud -80.4547,
  zoom inicial 13.
- Debe permitir dibujar UN polígono (área del cultivo) usando leaflet-draw (herramienta de
  polígono). Si el usuario dibuja uno nuevo, borra el anterior (solo un campo activo a la vez
  en el formulario, aunque el usuario pueda tener varios campos guardados).
- Al terminar de dibujar, calcula el centroide con turf.centroid() y guarda tanto el GeoJSON
  completo del polígono como las coordenadas del centroide en el estado.

FLUJO DE PANTALLAS
1. Pantalla principal: mapa + panel lateral (en móvil: panel debajo del mapa).
2. Panel lateral con formulario:
   - Nombre del campo (texto libre)
   - Selector de cultivo: cacao, café, plátano, maíz, arroz (dropdown con Tailwind, no el
     select nativo feo — hazlo con un componente simple estilo listbox)
   - Zona para subir 1 o varias fotos del cultivo (drag & drop + click, preview en miniaturas,
     permite quitar una foto antes de enviar)
   - Botón "Analizar riesgo climático" (deshabilitado hasta que haya polígono + cultivo)
3. Al enviar:
   - Muestra un estado de "Analizando..." con skeleton/spinner
   - (Por ahora, mientras el backend no esté listo, deja un mock de la respuesta con esta forma
     exacta para que el equipo de backend la reemplace sin tocar el frontend):
     {
       "nivel_riesgo": "medio",
       "tipo_riesgo": "exceso de humedad",
       "recomendaciones": [
         "Revisar drenaje del suelo en las próximas 48 horas",
         "Inspeccionar mazorcas de cacao por signos de monilla",
         "Evitar fertilización nitrogenada hasta que baje la humedad"
       ],
       "clima_resumen": { "temp_max": 29, "temp_min": 22, "prob_lluvia": 78, "humedad": 88 }
     }
4. Resultado en tarjetas Tailwind:
   - Tarjeta grande de "Nivel de riesgo" con color según valor (bajo=verde, medio=ámbar,
     alto=rojo) y el tipo de riesgo como subtítulo.
   - Tarjeta de resumen climático (iconos simples para temp, lluvia, humedad).
   - Lista de recomendaciones como checklist visual (íconos de check).
   - Botón "Guardar análisis" (llama a una función guardarAnalisis() que dejaré como stub
     para conectar a Supabase).

SUPABASE (cliente)
- Configura el cliente de Supabase con variables de entorno VITE_SUPABASE_URL y
  VITE_SUPABASE_ANON_KEY.
- Al cargar la app, si no hay sesión, llama a supabase.auth.signInAnonymously() para
  obtener una sesión anónima automática (sin pantalla de login).
- Deja funciones stub (bien comentadas, con la forma esperada de los parámetros) para:
  - guardarCampo(nombre, cultivo, geojson) -> inserta en tabla "campos"
  - subirImagenes(campoId, archivos[]) -> sube a bucket "cultivo-imagenes" en Storage e
    inserta referencias en tabla "imagenes"
  - obtenerHistorialCampos() -> trae los campos del usuario actual con su último análisis,
    para una vista de "Mis campos analizados" (puede ser una segunda pestaña simple)

OPEN-METEO
- Escribe la función obtenerClima(lat, lon) que llame a la API pública de Open-Meteo
  (https://api.open-meteo.com/v1/forecast) pidiendo temperatura máxima/mínima, probabilidad
  de precipitación y humedad relativa para los próximos días, usando las coordenadas del
  centroide calculado. No necesita API key.

DISEÑO
- Usa Tailwind con una paleta coherente definida en el propio archivo (no uses colores
  default de Tailwind sin criterio): verde principal para "cultivo/agro", ámbar para alerta
  media, rojo terracota para alerta alta, y un fondo neutro cálido (no blanco puro).
- Tipografía clara, buen contraste, componentes con bordes redondeados consistentes
  (rounded-xl o similar) y sombras suaves.
- Debe verse bien en móvil, porque el productor probablemente lo usará desde el campo.

Entrega el código completo, archivo por archivo, listo para correr con `npm install && npm run dev`.
```

---

## 4. PROMPT — Persona B (Backend: Supabase + integración OpenAI)

```
Estoy construyendo "AgroClima IA" para un hackathon de 3 horas (track Riesgos / Agenda 2030,
ODS 13 y ODS 2). La app permite a un productor agrícola de Portoviejo, Manabí, Ecuador dibujar
un área de cultivo en un mapa y recibe un análisis de riesgo climático generado por IA.

Necesito que construyas la parte de BACKEND / DATOS / IA:

1) ESQUEMA DE SUPABASE (Postgres)

Genera el SQL completo (migraciones) para estas 3 tablas, con Row Level Security activado
en las tres, usando auth.uid() = user_id como política:

campos:
  id uuid PK default gen_random_uuid()
  user_id uuid FK -> auth.users, not null
  nombre text
  cultivo text not null check (cultivo in ('cacao','cafe','platano','maiz','arroz'))
  geojson text not null
  created_at timestamptz default now()

analisis:
  id uuid PK default gen_random_uuid()
  campo_id uuid FK -> campos.id, not null
  clima_json jsonb
  nivel_riesgo text check (nivel_riesgo in ('bajo','medio','alto'))
  tipo_riesgo text
  recomendaciones text[]
  created_at timestamptz default now()

imagenes:
  id uuid PK default gen_random_uuid()
  campo_id uuid FK -> campos.id, not null
  user_id uuid FK -> auth.users, not null
  storage_path text not null
  descripcion text
  created_at timestamptz default now()

Incluye también:
- La creación del bucket de Storage "cultivo-imagenes" (privado, con política de RLS para
  que cada usuario solo pueda subir/leer sus propias imágenes según el path que incluya su
  user_id).
- Habilitar auth anónimo en el proyecto (auth.anonymous sign-ins) — indícame el paso exacto
  a activar en el dashboard de Supabase si no se puede hacer por SQL.

2) FUNCIÓN DE ANÁLISIS DE RIESGO CON OPENAI

Crea una función (como Supabase Edge Function en Deno, o como endpoint Node/Express si
prefieres para ir más rápido en 3 horas — dime cuál te conviene más y hazlo con esa) llamada
analizarRiesgo que:

- Reciba: { cultivo: string, clima: objeto de pronóstico de Open-Meteo, ubicacion: {lat, lon} }
- Llame a la API de OpenAI (Chat Completions o Responses API, la que soporte structured
  outputs / json_schema de forma más estable) usando el modelo "gpt-5.6-luna".
- Use un system prompt que le dé a la IA el rol de agrónomo experto en cultivos de Manabí,
  Ecuador, con conocimiento de las plagas/enfermedades típicas por cultivo relacionadas con
  clima (ej. cacao: monilla y escoba de bruja por exceso de humedad; café: roya por humedad
  alta; maíz y arroz: estrés hídrico en sequía; plátano: sigatoka negra por humedad).
- Fuerce la respuesta con un JSON schema estricto con esta forma exacta:
  {
    "nivel_riesgo": "bajo" | "medio" | "alto",
    "tipo_riesgo": string,          // ej: "exceso de humedad", "sequía", "viento fuerte"
    "recomendaciones": string[],    // 3 a 5 acciones concretas y accionables
    "justificacion": string         // 1-2 frases explicando por qué, para trazabilidad
  }
- Valide la respuesta contra el schema antes de devolverla; si OpenAI devuelve algo fuera de
  schema, reintenta una vez con un mensaje de corrección.
- Registre en la tabla "analisis" el clima_json original + la respuesta, para que quede
  trazabilidad de por qué la IA recomendó cada acción (esto es un requisito de supervisión
  humana del proyecto: las recomendaciones son sugerencias, no acciones automáticas).

Dame también el ejemplo de llamada a la API de OpenAI en código (fetch o SDK oficial), con
el bloque de "response_format" / "text.format" tipo json_schema bien armado, y manejo de
errores (timeout, rate limit, respuesta mal formada).

3) ENDPOINT/FUNCIÓN DE GUARDADO

Una función guardarAnalisis(campoId, climaJson, resultadoIA) que inserte el registro en
"analisis" respetando RLS (debe ejecutarse con el JWT del usuario anónimo, no con service
role, salvo que technicamente sea necesario — en ese caso explícame por qué y cómo
protegerlo).

4) VARIABLES DE ENTORNO

Lista exacta de variables de entorno necesarias (OPENAI_API_KEY, SUPABASE_URL,
SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY si aplica) y dónde debe vivir cada una
(nunca la API key de OpenAI en el frontend).

Entrega todo el código listo para correr, con instrucciones claras de cómo levantarlo
localmente (supabase start / supabase db push / cómo deployar la Edge Function) en el
tiempo que dura un hackathon.
```

---
