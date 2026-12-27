// Nutri Health - Integración con Google Forms (Supabase Edge Function)
// ============================================================================
// Es la ÚNICA pieza que toca los secretos y los tokens de Google:
//
//   Secrets (Supabase Dashboard > Project Settings > Edge Functions > Secrets,
//   o en la sesión guiada; NUNCA en el repo ni en el navegador):
//     GOOGLE_CLIENT_ID      ID de cliente OAuth (Google Cloud Console)
//     GOOGLE_CLIENT_SECRET  Secreto del cliente OAuth
//   Inyectados por Supabase:
//     SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
//   Opcional:
//     GOOGLE_APP_URL        Origen de la app (defecto: el dominio en vivo)
//
// Desplegar esta función con «Verify JWT» DESACTIVADO: la ruta de retorno
// de Google (GET .../google/callback) llega sin JWT porque la trae el
// navegador desde accounts.google.com. Las acciones POST validan el JWT
// del usuario A MANO (auth.getUser) antes de hacer cualquier cosa.
//
// Rutas:
//   GET  ?/callback   Retorno de Google tras el consentimiento (state con
//                     HMAC firmado con el secreto: ata el retorno al
//                     usuario que pidió conectar).
//   POST {accion:'estado'}       {configurado, conectado, email}
//   POST {accion:'url'}          {url} de consentimiento de Google
//   POST {accion:'desconectar'}  Revoca el token en Google y borra la fila
//   POST {accion:'crear', titulo, descripcionFormulario, preguntas}
//                                Crea el formulario en el Drive del
//                                nutriólogo y lo registra en
//                                google_formularios.
//   POST {accion:'respuestas', google_form_id}
//                                Preguntas + respuestas ya cruzadas por
//                                título de pregunta.
//
// Tablas (ver supabase/migracion-google-forms.sql):
//   google_conexiones  token de refresco por usuario; RLS sin políticas
//                      para clientes: SOLO esta función (service role)
//                      la lee o la escribe. El token jamás baja al cliente.
//   google_formularios registro de formularios creados (la lee la app
//                      con su sesión, RLS por dueño).
//   google_envios      anotaciones de envío (las escribe la app).
//
// Permisos pedidos a Google (mínimos):
//   forms.body               crear/editar los formularios
//   forms.responses.readonly leer sus respuestas
//   drive.file               acceso SOLO a archivos que la app crea
// ============================================================================

import { createClient } from "jsr:@supabase/supabase-js@2";

const APP_URL = Deno.env.get("GOOGLE_APP_URL") ??
  "https://nutri-health-drab.vercel.app";
const SCOPES = [
  "https://www.googleapis.com/auth/forms.body",
  "https://www.googleapis.com/auth/forms.responses.readonly",
  "https://www.googleapis.com/auth/drive.file",
].join(" ");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

function json(datos: unknown, status = 200): Response {
  return new Response(JSON.stringify(datos), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function configurado(): boolean {
  return !!(Deno.env.get("GOOGLE_CLIENT_ID") && Deno.env.get("GOOGLE_CLIENT_SECRET"));
}

function redirectUri(): string {
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/google/callback`;
}

function clienteServicio() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

// --- state firmado (HMAC) ---------------------------------------------------
// El `state` de OAuth ata el retorno de Google al usuario que inició la
// conexión, sin guardar nada extra: payload.firma con el secreto del
// cliente como llave. Caduca a los 15 minutos.
async function firmarEstado(userId: string): Promise<string> {
  const secreto = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
  const payload = `${userId}.${Date.now() + 15 * 60 * 1000}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secreto),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const b64 = (bytes: Uint8Array) =>
    btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  return `${b64(new TextEncoder().encode(payload))}.${b64(new Uint8Array(mac))}`;
}

async function verificarEstado(state: string): Promise<string | null> {
  try {
    const secreto = Deno.env.get("GOOGLE_CLIENT_SECRET");
    if (!secreto || !state.includes(".")) return null;
    const [payloadB64, firma] = state.split(".");
    const payload = new TextDecoder().decode(
      Uint8Array.from(atob(payloadB64.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0)),
    );
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secreto),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
    const esperada = btoa(String.fromCharCode(...new Uint8Array(mac)))
      .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
    if (esperada !== firma) return null;
    const [userId, expira] = payload.split(".");
    if (!userId || Date.now() > Number(expira)) return null;
    return userId;
  } catch {
    return null;
  }
}

// --- Google -----------------------------------------------------------------
async function intercambiarCodigo(code: string) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
      client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
    }),
  });
  return await r.json();
}

async function tokenDeAcceso(refreshToken: string): Promise<string | null> {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
      client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
      grant_type: "refresh_token",
    }),
  });
  const datos = await r.json();
  return datos?.access_token ?? null;
}

// Traduce UNA pregunta del DSL de plantillas (src/googleForms.js) a un
// ítem de la Google Forms API.
// deno-lint-ignore no-explicit-any
function itemDesdePregunta(p: any): Record<string, unknown> {
  const base: Record<string, unknown> = { title: String(p.titulo ?? "") };
  if (p.ayuda) base.description = String(p.ayuda);
  if (p.tipo === "seccion") {
    return { ...base, textItem: {} };
  }
  // deno-lint-ignore no-explicit-any
  const pregunta: Record<string, any> = { required: p.requerida === true };
  if (p.tipo === "corta" || p.tipo === "parrafo") {
    pregunta.textQuestion = { paragraph: p.tipo === "parrafo" };
  } else if (p.tipo === "opcion" || p.tipo === "casillas") {
    pregunta.choiceQuestion = {
      type: p.tipo === "opcion" ? "RADIO" : "CHECKBOX",
      options: (Array.isArray(p.opciones) ? p.opciones : []).map((v: unknown) => ({ value: String(v) })),
      shuffle: false,
    };
  } else if (p.tipo === "escala") {
    pregunta.scaleQuestion = {
      low: Number(p.min ?? 1),
      high: Number(p.max ?? 5),
      lowLabel: String(p.etiquetaMin ?? ""),
      highLabel: String(p.etiquetaMax ?? ""),
    };
  } else {
    pregunta.textQuestion = { paragraph: false };
  }
  return { ...base, questionItem: { question: pregunta } };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url);
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

  // --- Retorno de Google (GET .../google/callback) ---------------------------
  if (req.method === "GET" && url.pathname.endsWith("/callback")) {
    const destino = (extra: string) =>
      new Response(null, { status: 302, headers: { Location: `${APP_URL}/?google=${extra}` } });
    try {
      if (!configurado()) return destino("error");
      const code = url.searchParams.get("code") ?? "";
      const state = url.searchParams.get("state") ?? "";
      if (!code || url.searchParams.get("error")) return destino("error");
      const userId = await verificarEstado(state);
      if (!userId) return destino("error");
      const tokens = await intercambiarCodigo(code);
      if (!tokens?.access_token || !tokens?.refresh_token) return destino("error");
      const info = await fetch("https://oauth2.googleapis.com/userinfo", {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      }).then((r) => r.json()).catch(() => ({}));
      const db = clienteServicio();
      const { error } = await db.from("google_conexiones").upsert({
        user_id: userId,
        refresh_token: tokens.refresh_token,
        email_google: info?.email ?? null,
        alcance: tokens.scope ?? SCOPES,
        actualizado_en: new Date().toISOString(),
      }, { onConflict: "user_id" });
      if (error) return destino("error");
      return destino("conectado");
    } catch {
      return destino("error");
    }
  }

  if (req.method === "GET") {
    // Vida de la función (para la sesión guiada): no revela secretos.
    return json({ ok: true, funcion: "google", configurado: configurado() });
  }

  if (req.method !== "POST") return json({ ok: false, error: "metodo" }, 405);

  // --- Acciones con sesión del usuario ---------------------------------------
  const authHeader = req.headers.get("Authorization") ?? "";
  const clienteUsuario = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user } } = await clienteUsuario.auth.getUser();
  if (!user) return json({ ok: false, error: "sin-sesion" }, 401);

  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  const accion = String(body["accion"] ?? "");
  const db = clienteServicio();

  if (accion === "estado") {
    if (!configurado()) return json({ ok: true, configurado: false, conectado: false });
    const { data } = await db
      .from("google_conexiones")
      .select("email_google")
      .eq("user_id", user.id)
      .maybeSingle();
    return json({
      ok: true,
      configurado: true,
      conectado: !!data,
      email: data?.email_google ?? null,
    });
  }

  if (!configurado()) return json({ ok: false, error: "no-configurado" });

  if (accion === "url") {
    const state = await firmarEstado(user.id);
    const params = new URLSearchParams({
      client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
      redirect_uri: redirectUri(),
      response_type: "code",
      scope: SCOPES,
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
    });
    return json({ ok: true, url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` });
  }

  // De aquí en adelante se necesita la conexión del usuario.
  const { data: conexion } = await db
    .from("google_conexiones")
    .select("refresh_token")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!conexion?.refresh_token) return json({ ok: false, error: "sin-conexion" });

  if (accion === "desconectar") {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: conexion.refresh_token }),
    }).catch(() => null);
    await db.from("google_conexiones").delete().eq("user_id", user.id);
    return json({ ok: true });
  }

  const accessToken = await tokenDeAcceso(conexion.refresh_token);
  if (!accessToken) return json({ ok: false, error: "token-invalido" });
  const cabGoogle = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  if (accion === "crear") {
    const titulo = String(body["titulo"] ?? "").trim().slice(0, 200);
    const descripcion = String(body["descripcionFormulario"] ?? "").slice(0, 1000);
    const preguntas = Array.isArray(body["preguntas"]) ? body["preguntas"] : [];
    if (!titulo || preguntas.length === 0 || preguntas.length > 60) {
      return json({ ok: false, error: "datos-invalidos" });
    }
    const creado = await fetch("https://forms.googleapis.com/v1/forms", {
      method: "POST",
      headers: cabGoogle,
      body: JSON.stringify({ info: { title: titulo } }),
    }).then((r) => r.json());
    const formId = creado?.formId;
    if (!formId) return json({ ok: false, error: "google-crear" });
    // deno-lint-ignore no-explicit-any
    const requests: any[] = preguntas.map((p: any, i: number) => ({
      createItem: { item: itemDesdePregunta(p), location: { index: i } },
    }));
    if (descripcion) {
      requests.unshift({
        updateFormInfo: {
          info: { title: titulo, description: descripcion },
          updateMask: "description",
        },
      });
    }
    const lote = await fetch(`https://forms.googleapis.com/v1/forms/${formId}:batchUpdate`, {
      method: "POST",
      headers: cabGoogle,
      body: JSON.stringify({ requests }),
    }).then((r) => r.json());
    if (lote?.error) return json({ ok: false, error: "google-preguntas" });
    const forma = await fetch(`https://forms.googleapis.com/v1/forms/${formId}`, {
      headers: cabGoogle,
    }).then((r) => r.json());
    const fila = {
      user_id: user.id,
      google_form_id: formId,
      titulo,
      plantilla: String(body["plantilla"] ?? "").slice(0, 40) || null,
      url_responder: forma?.responderUri ?? `https://docs.google.com/forms/d/${formId}/viewform`,
      url_editar: `https://docs.google.com/forms/d/${formId}/edit`,
    };
    const { data: insertada, error } = await db
      .from("google_formularios")
      .insert(fila)
      .select("*")
      .single();
    if (error) return json({ ok: false, error: "db-registro" });
    return json({ ok: true, formulario: insertada });
  }

  if (accion === "respuestas") {
    const formId = String(body["google_form_id"] ?? "");
    if (!formId) return json({ ok: false, error: "datos-invalidos" });
    const forma = await fetch(`https://forms.googleapis.com/v1/forms/${formId}`, {
      headers: cabGoogle,
    }).then((r) => r.json());
    if (forma?.error) return json({ ok: false, error: "google-leer" });
    const titulos = new Map<string, string>();
    // deno-lint-ignore no-explicit-any
    for (const item of (forma?.items ?? []) as any[]) {
      const q = item?.questionItem?.question;
      if (q?.questionId) titulos.set(q.questionId, item.title ?? "");
    }
    // deno-lint-ignore no-explicit-any
    const respuestas: any[] = [];
    let pageToken = "";
    for (let pagina = 0; pagina < 5; pagina++) {
      const qs = new URLSearchParams({ pageSize: "200" });
      if (pageToken) qs.set("pageToken", pageToken);
      const lote = await fetch(
        `https://forms.googleapis.com/v1/forms/${formId}/responses?${qs}`,
        { headers: cabGoogle },
      ).then((r) => r.json());
      if (lote?.error) return json({ ok: false, error: "google-leer" });
      respuestas.push(...(lote?.responses ?? []));
      pageToken = lote?.nextPageToken ?? "";
      if (!pageToken) break;
    }
    const normalizadas = respuestas.map((resp) => ({
      id: resp.responseId,
      fecha: resp.lastSubmittedTime ?? resp.createTime ?? null,
      respuestas: Object.entries(resp.answers ?? {}).map(([questionId, ans]) => {
        // deno-lint-ignore no-explicit-any
        const a = ans as any;
        const valores = (a?.textAnswers?.answers ?? [])
          // deno-lint-ignore no-explicit-any
          .map((x: any) => String(x?.value ?? ""))
          .filter(Boolean);
        return {
          pregunta: titulos.get(questionId) ?? questionId,
          valor: valores.join("\n"),
        };
      }).filter((r) => r.valor !== ""),
    }));
    return json({ ok: true, respuestas: normalizadas });
  }

  return json({ ok: false, error: "accion-desconocida" });
});
