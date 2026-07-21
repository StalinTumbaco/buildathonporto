"use client";
/* eslint-disable @next/next/no-img-element -- previews use browser-local blob URLs. */

import dynamic from "next/dynamic";
import { centroid } from "@turf/turf";
import { ChangeEvent, DragEvent, useEffect, useMemo, useState } from "react";
import type { FieldGeoJson } from "@/components/FieldMap";
import {
  guardarAnalisis,
  guardarCampo,
  iniciarSesionAnonima,
  subirImagenes,
  supabase,
} from "@/lib/supabase";

const FieldMap = dynamic(() => import("@/components/FieldMap"), { ssr: false });

const CULTIVOS = ["cacao", "café", "plátano", "maíz", "arroz"];

type ClimaResumen = {
  temp_max: number;
  temp_min: number;
  prob_lluvia: number;
  humedad: number;
};

type Resultado = {
  nivel_riesgo: "bajo" | "medio" | "alto";
  tipo_riesgo: string;
  recomendaciones: string[];
  clima_resumen: ClimaResumen;
};

type Foto = { file: File; url: string };

const RESULTADO_MOCK: Resultado = {
  nivel_riesgo: "medio",
  tipo_riesgo: "exceso de humedad",
  recomendaciones: [
    "Revisar drenaje del suelo en las próximas 48 horas",
    "Inspeccionar mazorcas de cacao por signos de monilla",
    "Evitar fertilización nitrogenada hasta que baje la humedad",
  ],
  clima_resumen: { temp_max: 29, temp_min: 22, prob_lluvia: 78, humedad: 88 },
};

/** Obtiene el pronóstico desde Open-Meteo usando el centroide del cultivo. */
export async function obtenerClima(lat: number, lon: number): Promise<ClimaResumen> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set(
    "daily",
    "temperature_2m_max,temperature_2m_min,precipitation_probability_max,relative_humidity_2m_mean",
  );
  url.searchParams.set("forecast_days", "1");
  url.searchParams.set("timezone", "auto");

  const response = await fetch(url);
  if (!response.ok) throw new Error("No fue posible consultar Open-Meteo.");
  const { daily } = await response.json();
  return {
    temp_max: Math.round(daily.temperature_2m_max?.[0] ?? RESULTADO_MOCK.clima_resumen.temp_max),
    temp_min: Math.round(daily.temperature_2m_min?.[0] ?? RESULTADO_MOCK.clima_resumen.temp_min),
    prob_lluvia: Math.round(daily.precipitation_probability_max?.[0] ?? RESULTADO_MOCK.clima_resumen.prob_lluvia),
    humedad: Math.round(daily.relative_humidity_2m_mean?.[0] ?? RESULTADO_MOCK.clima_resumen.humedad),
  };
}

export default function Home() {
  const [nombre, setNombre] = useState("");
  const [cultivo, setCultivo] = useState("");
  const [cultivoAbierto, setCultivoAbierto] = useState(false);
  const [geojson, setGeojson] = useState<FieldGeoJson | null>(null);
  const [centroide, setCentroide] = useState<{ lat: number; lon: number } | null>(null);
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [analizando, setAnalizando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [mensaje, setMensaje] = useState("");

  const hayPoligono = Boolean(geojson?.geometry.coordinates.length);
  const listo = Boolean(hayPoligono && cultivo);
  const nombreVisible = useMemo(() => nombre.trim() || "Campo sin nombre", [nombre]);

  useEffect(() => {
    iniciarSesionAnonima().catch(() => {
      // En la demo sin credenciales, el resto de la interfaz continúa funcionando.
    });
  }, []);

  useEffect(() => {
    return () => fotos.forEach((foto) => URL.revokeObjectURL(foto.url));
  }, [fotos]);

  function actualizarPoligono(nuevoGeojson: FieldGeoJson) {
    if (!nuevoGeojson.geometry.coordinates.length) {
      setGeojson(null);
      setCentroide(null);
      return;
    }
    const punto = centroid(nuevoGeojson);
    const [lon, lat] = punto.geometry.coordinates;
    setGeojson(nuevoGeojson);
    setCentroide({ lat, lon });
    setResultado(null);
    setMensaje("");
  }

  function agregarFotos(archivos: FileList | File[]) {
    const validos = Array.from(archivos).filter((archivo) => archivo.type.startsWith("image/"));
    setFotos((actuales) => [
      ...actuales,
      ...validos.map((file) => ({ file, url: URL.createObjectURL(file) })),
    ]);
  }

  function onArchivos(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) agregarFotos(event.target.files);
    event.target.value = "";
  }

  function onSoltar(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    agregarFotos(event.dataTransfer.files);
  }

  function quitarFoto(indice: number) {
    setFotos((actuales) => {
      URL.revokeObjectURL(actuales[indice].url);
      return actuales.filter((_, index) => index !== indice);
    });
  }

  async function analizar() {
    if (!centroide || !listo) return;
    setAnalizando(true);
    setResultado(null);
    setMensaje("");
    try {
      const clima = await obtenerClima(centroide.lat, centroide.lon);
      // Sustituir este mock por la Edge Function `analizarRiesgo` al integrar el backend.
      await new Promise((resolve) => setTimeout(resolve, 750));
      setResultado({ ...RESULTADO_MOCK, clima_resumen: clima });
    } catch {
      // Para que la demostración no falle si la red no está disponible, usamos el mock acordado.
      setResultado(RESULTADO_MOCK);
      setMensaje("Mostrando datos de demostración: no se pudo consultar el clima en vivo.");
    } finally {
      setAnalizando(false);
    }
  }

  async function guardar() {
    if (!geojson || !resultado) return;
    if (!supabase) {
      setMensaje("Análisis listo. Configura Supabase para guardarlo en tu historial.");
      return;
    }
    try {
      setMensaje("Guardando análisis...");
      const campo = await guardarCampo({ nombre: nombreVisible, cultivo, geojson });
      await subirImagenes(campo.id, fotos.map((foto) => foto.file));
      await guardarAnalisis({
        campoId: campo.id,
        climaJson: resultado.clima_resumen,
        resultadoIA: resultado,
      });
      setMensaje("Análisis guardado correctamente.");
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No fue posible guardar el análisis.");
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f5ef] px-4 py-5 text-[#243229] sm:px-7 lg:px-10 lg:py-8">
      <header className="mx-auto mb-5 flex max-w-[1580px] items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-2xl bg-[#2f6b45] text-xl shadow-sm">🌱</div>
          <div>
            <p className="text-lg font-bold tracking-tight">AgroClima IA</p>
            <p className="text-xs text-[#6d776f]">Riesgo climático · Portoviejo, Manabí</p>
          </div>
        </div>
        <span className="hidden rounded-full bg-[#e8f0e7] px-3 py-1.5 text-xs font-semibold text-[#2f6b45] sm:block">ODS 2 · ODS 13</span>
      </header>

      <div className="mx-auto grid max-w-[1580px] gap-5 lg:grid-cols-[minmax(0,1.55fr)_420px]">
        <section className="overflow-hidden rounded-3xl border border-[#e3e0d7] bg-white shadow-[0_12px_36px_rgba(48,64,48,0.08)]">
          <div className="flex items-center justify-between border-b border-[#eeeae1] px-5 py-4">
            <div>
              <h1 className="font-semibold">Ubica tu cultivo</h1>
              <p className="mt-0.5 text-sm text-[#6d776f]">Dibuja el contorno del campo con la herramienta de polígono.</p>
            </div>
            {centroide && <span className="rounded-full bg-[#e8f0e7] px-3 py-1 text-xs font-medium text-[#2f6b45]">Campo seleccionado</span>}
          </div>
          <div className="h-[440px] sm:h-[calc(100vh-190px)] sm:min-h-[490px]">
            <FieldMap onPolygonChange={actualizarPoligono} />
          </div>
        </section>

        <aside className="space-y-5">
          <section className="rounded-3xl border border-[#e3e0d7] bg-white p-5 shadow-[0_12px_36px_rgba(48,64,48,0.08)]">
            <div className="mb-5 flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-full bg-[#2f6b45] text-sm font-bold text-white">1</span>
              <div><h2 className="font-semibold">Datos del cultivo</h2><p className="text-xs text-[#6d776f]">Completa los datos para analizar.</p></div>
            </div>

            <label className="mb-4 block text-sm font-medium">Nombre del campo
              <input value={nombre} onChange={(event) => setNombre(event.target.value)} placeholder="Ej. Finca La Esperanza" className="mt-1.5 w-full rounded-xl border border-[#d9ddd4] bg-[#fcfcf9] px-3.5 py-3 outline-none transition focus:border-[#2f6b45] focus:ring-4 focus:ring-[#2f6b45]/10" />
            </label>

            <div className="relative mb-4">
              <p className="mb-1.5 text-sm font-medium">Cultivo <span className="text-[#be7a1d]">*</span></p>
              <button type="button" onClick={() => setCultivoAbierto(!cultivoAbierto)} className="flex w-full items-center justify-between rounded-xl border border-[#d9ddd4] bg-[#fcfcf9] px-3.5 py-3 text-left text-sm">
                <span className={cultivo ? "capitalize" : "text-[#8a948c]"}>{cultivo || "Selecciona un cultivo"}</span><span>⌄</span>
              </button>
              {cultivoAbierto && <div className="absolute z-[1000] mt-1 w-full overflow-hidden rounded-xl border border-[#d9ddd4] bg-white p-1.5 shadow-xl">
                {CULTIVOS.map((opcion) => <button key={opcion} type="button" onClick={() => { setCultivo(opcion); setCultivoAbierto(false); }} className="block w-full rounded-lg px-3 py-2.5 text-left text-sm capitalize hover:bg-[#e8f0e7]">{opcion}</button>)}
              </div>}
            </div>

            <p className="mb-1.5 text-sm font-medium">Fotos del cultivo <span className="font-normal text-[#8a948c]">(opcional)</span></p>
            <label onDragOver={(event) => event.preventDefault()} onDrop={onSoltar} className="block cursor-pointer rounded-xl border border-dashed border-[#aebbac] bg-[#f7faf5] px-4 py-5 text-center transition hover:border-[#2f6b45]">
              <input className="sr-only" type="file" accept="image/*" multiple onChange={onArchivos} />
              <span className="text-xl">📷</span><p className="mt-1 text-sm font-medium text-[#365c42]">Arrastra fotos o haz clic</p><p className="mt-0.5 text-xs text-[#788278]">JPG, PNG o WEBP</p>
            </label>
            {fotos.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{fotos.map((foto, indice) => <div className="relative" key={foto.url}>{/* Las previews locales blob: no requieren optimización del servidor. */}<img src={foto.url} alt={`Cultivo ${indice + 1}`} className="size-14 rounded-lg object-cover" /><button onClick={() => quitarFoto(indice)} aria-label="Quitar foto" className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-[#a34235] text-xs text-white">×</button></div>)}</div>}

            <button type="button" disabled={!listo || analizando} onClick={analizar} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#2f6b45] px-4 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#255638] disabled:cursor-not-allowed disabled:bg-[#b7c1b5]">
              {analizando ? <><span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Analizando...</> : "Analizar riesgo climático"}
            </button>
            {!listo && <p className="mt-2 text-center text-xs text-[#8a948c]">Selecciona un cultivo y dibuja tu campo en el mapa.</p>}
          </section>

          {analizando && <section className="animate-pulse rounded-3xl border border-[#e3e0d7] bg-white p-5 shadow-sm"><div className="h-5 w-1/2 rounded bg-[#e8ece5]" /><div className="mt-4 h-16 rounded-2xl bg-[#f0f2ed]" /><div className="mt-3 h-10 rounded-xl bg-[#f0f2ed]" /></section>}

          {resultado && <ResultadoCard resultado={resultado} onGuardar={guardar} mensaje={mensaje} />}
        </aside>
      </div>
    </main>
  );
}

function ResultadoCard({ resultado, onGuardar, mensaje }: { resultado: Resultado; onGuardar: () => void; mensaje: string }) {
  const estilos = {
    bajo: "border-[#86b99a] bg-[#eef8ef] text-[#267142]",
    medio: "border-[#e6b657] bg-[#fff8e5] text-[#a46508]",
    alto: "border-[#d98b7f] bg-[#fff0ed] text-[#a34235]",
  }[resultado.nivel_riesgo];
  return <section className="rounded-3xl border border-[#e3e0d7] bg-white p-5 shadow-[0_12px_36px_rgba(48,64,48,0.08)]">
    <p className="mb-3 text-sm font-semibold">Resultado del análisis</p>
    <div className={`rounded-2xl border p-4 ${estilos}`}><p className="text-xs font-bold uppercase tracking-[0.16em]">Nivel de riesgo</p><p className="mt-1 text-2xl font-bold capitalize">{resultado.nivel_riesgo}</p><p className="mt-1 text-sm capitalize">{resultado.tipo_riesgo}</p></div>
    <div className="mt-4"><p className="mb-2 text-sm font-semibold">Clima estimado para hoy</p><div className="grid grid-cols-3 gap-2"><Dato icono="🌡️" etiqueta="Temperatura" valor={`${resultado.clima_resumen.temp_min}°–${resultado.clima_resumen.temp_max}°`} /><Dato icono="🌧️" etiqueta="Lluvia" valor={`${resultado.clima_resumen.prob_lluvia}%`} /><Dato icono="💧" etiqueta="Humedad" valor={`${resultado.clima_resumen.humedad}%`} /></div></div>
    <div className="mt-5"><p className="mb-2 text-sm font-semibold">Recomendaciones</p><ul className="space-y-2.5">{resultado.recomendaciones.map((recomendacion) => <li key={recomendacion} className="flex gap-2.5 text-sm leading-5 text-[#4d5a50]"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-[#e8f0e7] text-xs text-[#2f6b45]">✓</span>{recomendacion}</li>)}</ul></div>
    <button type="button" onClick={onGuardar} className="mt-5 w-full rounded-xl border border-[#2f6b45] px-4 py-3 text-sm font-semibold text-[#2f6b45] transition hover:bg-[#e8f0e7]">Guardar análisis</button>
    {mensaje && <p className="mt-3 text-center text-xs text-[#6d776f]">{mensaje}</p>}
  </section>;
}

function Dato({ icono, etiqueta, valor }: { icono: string; etiqueta: string; valor: string }) {
  return <div className="rounded-xl bg-[#f6f8f4] p-2 text-center"><span className="text-base">{icono}</span><p className="mt-0.5 text-[10px] text-[#788278]">{etiqueta}</p><p className="text-xs font-semibold">{valor}</p></div>;
}
