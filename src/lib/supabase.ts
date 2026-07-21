import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type CampoInput = {
  nombre: string;
  cultivo: string;
  geojson: Record<string, unknown>;
};

export type AnalisisInput = {
  campoId: string;
  climaJson: Record<string, unknown>;
  resultadoIA: {
    nivel_riesgo: "bajo" | "medio" | "alto";
    tipo_riesgo: string;
    recomendaciones: string[];
  };
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// La aplicación sigue funcionando en modo demo si el proyecto Supabase aún no está configurado.
export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

export async function iniciarSesionAnonima() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;

  const { data: authData, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return authData.session;
}

/** Inserta el campo del usuario actual. Requiere la tabla `campos` y sus políticas RLS. */
export async function guardarCampo({ nombre, cultivo, geojson }: CampoInput) {
  if (!supabase) throw new Error("Supabase no está configurado.");
  const { data, error } = await supabase
    .from("campos")
    .insert({ nombre, cultivo, geojson: JSON.stringify(geojson) })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

/** Sube archivos a `cultivo-imagenes/{user_id}/{campoId}/...` y guarda sus referencias. */
export async function subirImagenes(campoId: string, archivos: File[]) {
  if (!supabase || archivos.length === 0) return;
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error("No hay una sesión activa.");

  await Promise.all(
    archivos.map(async (archivo) => {
      const nombreSeguro = archivo.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const storagePath = `${userData.user.id}/${campoId}/${crypto.randomUUID()}-${nombreSeguro}`;
      const { error: uploadError } = await supabase.storage
        .from("cultivo-imagenes")
        .upload(storagePath, archivo);
      if (uploadError) throw uploadError;

      const { error: insertError } = await supabase
        .from("imagenes")
        .insert({ campo_id: campoId, storage_path: storagePath });
      if (insertError) throw insertError;
    }),
  );
}

/** Guarda el resultado recibido del endpoint de IA. */
export async function guardarAnalisis({ campoId, climaJson, resultadoIA }: AnalisisInput) {
  if (!supabase) throw new Error("Supabase no está configurado.");
  const { error } = await supabase.from("analisis").insert({
    campo_id: campoId,
    clima_json: climaJson,
    nivel_riesgo: resultadoIA.nivel_riesgo,
    tipo_riesgo: resultadoIA.tipo_riesgo,
    recomendaciones: resultadoIA.recomendaciones,
  });
  if (error) throw error;
}

/** Base para la futura pestaña de historial de campos y su último análisis. */
export async function obtenerHistorialCampos() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("campos")
    .select("*, analisis(*)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}
