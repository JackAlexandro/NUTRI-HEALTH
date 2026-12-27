// ============================================================================
// INTEGRACIÓN CON GOOGLE FORMS (función nueva, pedida por Alex)
// ============================================================================
// Este archivo guarda, en UN solo lugar:
//   1) Las tres PLANTILLAS predeterminadas de formularios (historia clínica
//      inicial, seguimiento y satisfacción), con sus preguntas ya armadas
//      en español y con criterio clínico. La Edge Function `google` recibe
//      estas preguntas y las convierte en ítems de la Google Forms API:
//      la fuente de verdad de las preguntas es ESTA, no el servidor.
//   2) Los helpers puros que usa la vista (src/GoogleFormsView.jsx):
//      invocar la función, decidir qué se pinta según el estado de la
//      conexión, armar el enlace de WhatsApp, cruzar respuestas con
//      pacientes y sacar la lista de pacientes únicos del historial.
//
// El token de Google NUNCA pasa por aquí: vive solo en el servidor
// (Edge Function + tabla google_conexiones). El navegador solo recibe
// estados (activado/conectado) y el correo de la cuenta conectada.
//
// Tipos de pregunta del DSL (los traduce la Edge Function):
//   seccion  -> encabezado de sección (textItem, sin respuesta)
//   corta    -> texto corto        parrafo -> texto largo
//   opcion   -> opción múltiple    casillas -> casillas de verificación
//   escala   -> escala lineal (min..max con etiquetas en los extremos)
// ============================================================================

export const PLANTILLAS_GOOGLE = [
  {
    id: 'historia',
    tituloSugerido: 'Historia clínica inicial',
    descripcionFormulario:
      'Cuestionario previo a tu primera consulta de nutrición. Tus respuestas ayudan a preparar tu plan; la información es confidencial y solo la ve tu nutriólogo(a).',
    preguntas: [
      { tipo: 'seccion', titulo: 'Datos y motivo de consulta' },
      { tipo: 'corta', titulo: 'Nombre completo', requerida: true },
      { tipo: 'corta', titulo: 'Correo electrónico', requerida: true, ayuda: 'Con este correo identificamos tus respuestas en tu expediente.' },
      { tipo: 'corta', titulo: 'Teléfono o WhatsApp', requerida: false },
      { tipo: 'corta', titulo: 'Edad', requerida: false },
      {
        tipo: 'opcion', titulo: '¿Cuál es tu objetivo principal?', requerida: true,
        opciones: ['Bajar de peso', 'Subir masa muscular', 'Mantener mi peso', 'Mejorar mi salud', 'Controlar una condición de salud', 'Otro'],
      },
      { tipo: 'parrafo', titulo: 'Cuéntanos más sobre tu objetivo', requerida: false },
      { tipo: 'seccion', titulo: 'Antecedentes de salud' },
      {
        tipo: 'casillas', titulo: '¿Padeces alguna de estas condiciones?', requerida: false,
        opciones: ['Diabetes', 'Hipertensión', 'Hipotiroidismo', 'Hipertiroidismo', 'Colesterol o triglicéridos altos', 'Hígado graso', 'Resistencia a la insulina o SOP', 'Gastritis o colitis', 'Ninguna', 'Otra'],
      },
      { tipo: 'opcion', titulo: '¿Algún familiar directo (padres, hermanos) padece diabetes, hipertensión o enfermedades del corazón?', requerida: false, opciones: ['Sí', 'No', 'No lo sé'] },
      { tipo: 'corta', titulo: 'Si respondiste que sí, ¿quién y qué condición?', requerida: false },
      { tipo: 'parrafo', titulo: '¿Tomas algún medicamento actualmente? Escribe cuál y la dosis', requerida: false },
      { tipo: 'parrafo', titulo: '¿Tienes alguna alergia o intolerancia a alimentos o medicamentos?', requerida: false },
      { tipo: 'parrafo', titulo: '¿Te han hecho alguna cirugía? ¿Cuál y cuándo?', requerida: false },
      { tipo: 'opcion', titulo: 'Si eres mujer: ¿estás embarazada o en periodo de lactancia?', requerida: false, opciones: ['No aplica', 'No', 'Embarazo', 'Lactancia'] },
      { tipo: 'seccion', titulo: 'Hábitos' },
      { tipo: 'opcion', titulo: '¿Cuántas comidas haces al día normalmente?', requerida: false, opciones: ['1', '2', '3', '4 o más'] },
      { tipo: 'opcion', titulo: '¿Quién cocina normalmente en tu casa?', requerida: false, opciones: ['Yo', 'Mi pareja', 'Un familiar', 'Compro comida preparada', 'Es combinado'] },
      { tipo: 'opcion', titulo: '¿Cuántos días a la semana haces actividad física?', requerida: false, opciones: ['Ninguno', '1 a 2', '3 a 4', '5 o más'] },
      { tipo: 'corta', titulo: '¿Qué actividad realizas y por cuánto tiempo?', requerida: false },
      { tipo: 'opcion', titulo: '¿Fumas?', requerida: false, opciones: ['No', 'Ocasionalmente', 'Sí, a diario'] },
      { tipo: 'opcion', titulo: '¿Consumes bebidas alcohólicas?', requerida: false, opciones: ['No', 'Ocasionalmente', 'Cada semana', 'A diario'] },
      { tipo: 'opcion', titulo: '¿Cuántas horas duermes en promedio?', requerida: false, opciones: ['Menos de 5', '5 a 6', '7 a 8', 'Más de 8'] },
      {
        tipo: 'casillas', titulo: '¿Cómo es tu digestión normalmente?', requerida: false,
        opciones: ['Estreñimiento', 'Diarrea frecuente', 'Inflamación', 'Reflujo o acidez', 'Sin problemas', 'Otra'],
      },
      { tipo: 'parrafo', titulo: '¿Hay alimentos que no te gusten o que no consumas por gusto, religión o estilo de vida?', requerida: false },
      { tipo: 'parrafo', titulo: '¿Algo más que tu nutriólogo(a) deba saber antes de tu primera consulta?', requerida: false },
    ],
  },
  {
    id: 'seguimiento',
    tituloSugerido: 'Seguimiento de mi plan',
    descripcionFormulario:
      'Cuestionario breve entre consultas para registrar cómo vas con tu plan de alimentación. Solo lo ve tu nutriólogo(a).',
    preguntas: [
      { tipo: 'corta', titulo: 'Nombre completo', requerida: true },
      { tipo: 'corta', titulo: 'Correo electrónico', requerida: true, ayuda: 'Con este correo identificamos tus respuestas en tu expediente.' },
      { tipo: 'corta', titulo: '¿Cuánto pesas actualmente? (kg)', requerida: false },
      { tipo: 'escala', titulo: '¿Qué tan bien seguiste tu plan esta semana?', requerida: false, min: 1, max: 5, etiquetaMin: 'Nada', etiquetaMax: 'Al pie de la letra' },
      { tipo: 'parrafo', titulo: '¿Qué fue lo que más te costó trabajo del plan?', requerida: false },
      { tipo: 'opcion', titulo: '¿Sentiste hambre entre comidas?', requerida: false, opciones: ['No', 'A veces', 'Sí, mucha'] },
      { tipo: 'opcion', titulo: '¿Cómo fue tu actividad física?', requerida: false, opciones: ['No hice', 'Menos de lo acordado', 'Lo acordado', 'Más de lo acordado'] },
      { tipo: 'corta', titulo: '¿Qué actividad hiciste y cuánto tiempo?', requerida: false },
      { tipo: 'parrafo', titulo: '¿Notaste cambios en tu digestión, tu energía o tu sueño?', requerida: false },
      { tipo: 'parrafo', titulo: '¿Consumiste alimentos fuera del plan? ¿Cuáles y en qué momento?', requerida: false },
      { tipo: 'parrafo', titulo: '¿Qué te gustaría ajustar o pedir para la siguiente etapa?', requerida: false },
    ],
  },
  {
    id: 'satisfaccion',
    tituloSugerido: 'Tu opinión sobre tu atención',
    descripcionFormulario:
      'Tu opinión nos ayuda a mejorar la atención y los planes. Solo la ve tu nutriólogo(a).',
    preguntas: [
      { tipo: 'corta', titulo: 'Nombre (opcional)', requerida: false },
      { tipo: 'corta', titulo: 'Correo electrónico (opcional)', requerida: false },
      { tipo: 'escala', titulo: '¿Qué tan satisfecho(a) estás con tu atención?', requerida: true, min: 1, max: 5, etiquetaMin: 'Nada satisfecho(a)', etiquetaMax: 'Muy satisfecho(a)' },
      { tipo: 'escala', titulo: '¿Qué tan probable es que nos recomiendes con alguien más?', requerida: false, min: 1, max: 10, etiquetaMin: 'Nada probable', etiquetaMax: 'Muy probable' },
      { tipo: 'opcion', titulo: '¿Cómo te sentiste con tu plan de alimentación?', requerida: false, opciones: ['Fácil de seguir', 'Adecuado', 'Difícil de seguir', 'No pude seguirlo'] },
      { tipo: 'parrafo', titulo: '¿Qué es lo que más te ha gustado?', requerida: false },
      { tipo: 'parrafo', titulo: '¿Qué podríamos mejorar?', requerida: false },
      { tipo: 'parrafo', titulo: '¿Deseas agregar algún comentario final?', requerida: false },
    ],
  },
];

// ----------------------------------------------------------------------------
// Invocar la Edge Function `google`. Devuelve siempre un objeto:
//   { ok: true, ...datos } o { ok: false, error: 'codigo' }
// Si la función NO está desplegada todavía (404 del gateway) o no responde,
// se devuelve error 'no-activado': para la app es el mismo estado honesto
// («la conexión con Google aún no está activada»).
// ----------------------------------------------------------------------------
export async function invocarGoogleForms(supabase, accion, payload = {}) {
  try {
    const { data, error } = await supabase.functions.invoke('google', {
      body: { accion, ...payload },
    });
    if (error) return { ok: false, error: 'no-activado' };
    if (!data || typeof data !== 'object') return { ok: false, error: 'respuesta-invalida' };
    return data;
  } catch {
    return { ok: false, error: 'no-activado' };
  }
}

// Qué debe pintar la tarjeta de conexión según el estado que devolvió el
// servidor. Función pura (la verifica el arnés de la función).
//   estado = null                    -> 'cargando'
//   estado.configurado !== true      -> 'no-activado'
//   estado.conectado === true        -> 'conectado'
//   en cualquier otro caso           -> 'sin-conectar'
export function vistaConexion(estado) {
  if (!estado) return 'cargando';
  if (estado.configurado !== true) return 'no-activado';
  if (estado.conectado === true) return 'conectado';
  return 'sin-conectar';
}

// Enlace de WhatsApp con el mismo formato que ya usa la app (wa.me).
export function construirUrlWhatsApp(codigoPais, telefono, mensaje) {
  const tel = String(telefono || '').replace(/\D/g, '');
  const cod = String(codigoPais || '+52').replace(/\D/g, '');
  if (!tel) return null;
  return `https://wa.me/${cod}${tel}?text=${encodeURIComponent(mensaje)}`;
}

const normalizarTexto = (s) => String(s || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .trim().toLowerCase();

// Pacientes únicos del historial (para el selector de «enviar a paciente»):
// una entrada por paciente, con el teléfono y el correo de su registro más
// reciente cuando existen.
export function pacientesUnicos(historyData) {
  const mapa = new Map();
  (historyData || []).forEach((h) => {
    const uid = h.pacienteUid || h.paciente_uid || null;
    const nombre = h.nombre || h.Nombre || h.Name || '';
    const clave = uid || normalizarTexto(nombre);
    if (!clave || !nombre) return;
    const previo = mapa.get(clave);
    const telefono = h.extras?.phone || h.extras?.telefono || h.telefono || previo?.telefono || '';
    const codigoPais = h.extras?.countryCode || previo?.codigoPais || '+52';
    const email = h.email || h.correo || previo?.email || '';
    mapa.set(clave, { uid, nombre, telefono, codigoPais, email });
  });
  return Array.from(mapa.values()).sort((a, b) => a.nombre.localeCompare(b.nombre));
}

// Cruza una respuesta de formulario con la lista de pacientes: primero por
// correo (cualquier respuesta que parezca correo) y, si no, por el nombre
// escrito en la pregunta de nombre. Devuelve el paciente o null. Solo se
// usa para MOSTRAR la respuesta junto a su ficha; no escribe nada.
export function coincidenciaPaciente(respuesta, pacientes) {
  const lista = pacientes || [];
  if (!respuesta || !Array.isArray(respuesta.respuestas)) return null;
  const correoResp = respuesta.respuestas
    .map((r) => String(r.valor || '').trim().toLowerCase())
    .find((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v));
  if (correoResp) {
    const porCorreo = lista.find((p) => String(p.email || '').trim().toLowerCase() === correoResp);
    if (porCorreo) return porCorreo;
  }
  const nombreResp = respuesta.respuestas
    .find((r) => /nombre/i.test(r.pregunta || ''));
  if (nombreResp) {
    const buscado = normalizarTexto(nombreResp.valor);
    if (buscado) {
      const porNombre = lista.find((p) => normalizarTexto(p.nombre) === buscado);
      if (porNombre) return porNombre;
    }
  }
  return null;
}
