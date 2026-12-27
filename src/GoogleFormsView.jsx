// ============================================================================
// FORMULARIOS DE GOOGLE — pantalla propia de la integración (función nueva)
// ============================================================================
// Vive en su pantalla (se abre desde «Más opciones» del menú lateral), NO
// a la vista en el menú: aquí está la conexión con la cuenta de Google y
// su estado, las plantillas, los formularios creados, sus respuestas y
// los envíos. Es la regla de «Mi cuenta» de Alex aplicada a esta función:
// lo de la cuenta vive dentro de su pantalla.
//
// Qué hace:
//   - Conectar/desconectar la cuenta de Google (OAuth vía la Edge
//     Function `google`; el token jamás pasa por el navegador).
//   - Crear formularios desde las plantillas de src/googleForms.js con
//     un toque (se crean en el Drive del nutriólogo conectado).
//   - Copiar el enlace para responder, abrir el editor de Google.
//   - Enviar un formulario a un paciente por WhatsApp y dejar el envío
//     ANOTADO (tabla google_envios): qué formulario, a quién y cuándo.
//   - Leer las respuestas dentro de la app y mostrar junto a la ficha
//     las que coinciden con un paciente (por correo o por nombre).
//     NO importa nada al expediente por su cuenta: importar respuestas
//     a campos clínicos queda fuera de esta fase.
//
// Si la plataforma aún no activa la función (sin secretos de OAuth o sin
// desplegar la función), la pantalla lo dice con honestidad —«La conexión
// con Google aún no está activada»— y nada se rompe.
// ============================================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle, ArrowLeft, Check, CheckCircle2, ChevronDown, ChevronUp,
  ClipboardList, Copy, ExternalLink, Eye, Info, Link2, Loader2,
  MessageCircle, Plus, RefreshCw, Send, Unlink,
} from 'lucide-react';
import {
  PLANTILLAS_GOOGLE, invocarGoogleForms, vistaConexion,
  construirUrlWhatsApp, pacientesUnicos, coincidenciaPaciente,
} from './googleForms.js';

const formatoFecha = (iso, idioma) => {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es-MX', {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return String(iso).slice(0, 10);
  }
};

async function copiarTexto(texto, alCopiar) {
  try {
    await navigator.clipboard.writeText(texto);
    alCopiar();
  } catch {
    window.prompt('', texto);
  }
}

// ============================================================================
// VISTA COMPLETA «FORMULARIOS DE GOOGLE»
// ============================================================================
export function GoogleFormsView({ supabase, userId, historyData, onVolver }) {
  const { t, i18n } = useTranslation();
  const idioma = i18n.language?.startsWith('en') ? 'en' : 'es';
  const [estado, setEstado] = useState(null);
  // El aviso de retorno de Google se lee de la URL al montar (estado
  // inicial perezoso); el efecto de abajo solo limpia el parámetro.
  const [banner] = useState(() => {
    try {
      const g = new URLSearchParams(window.location.search).get('google');
      return g === 'conectado' || g === 'error' ? g : null;
    } catch {
      return null;
    }
  });
  const [confirmarDesconexion, setConfirmarDesconexion] = useState(false);
  const [conectando, setConectando] = useState(false);
  const [titulos, setTitulos] = useState(() =>
    Object.fromEntries(PLANTILLAS_GOOGLE.map((p) => [p.id, p.tituloSugerido])));
  const [creando, setCreando] = useState(null);
  const [formularios, setFormularios] = useState([]);
  const [errorCarga, setErrorCarga] = useState(false);
  const [envios, setEnvios] = useState([]);
  const [aviso, setAviso] = useState(null);
  const [copiadoId, setCopiadoId] = useState(null);
  const [respuestasPorForm, setRespuestasPorForm] = useState({});
  const [enviarId, setEnviarId] = useState(null);
  const [pacienteSel, setPacienteSel] = useState('');
  const [telManual, setTelManual] = useState('');
  const [codManual, setCodManual] = useState('+52');
  const [enviandoWa, setEnviandoWa] = useState(false);

  const pacientes = useMemo(() => pacientesUnicos(historyData), [historyData]);
  const vista = vistaConexion(estado);

  const mostrarAviso = (tipo, texto) => {
    setAviso({ tipo, texto });
    window.setTimeout(() => setAviso(null), 5000);
  };

  const cargarListas = useCallback(async () => {
    const f = await supabase
      .from('google_formularios')
      .select('*')
      .order('creado_en', { ascending: false });
    if (f.error) { setErrorCarga(true); return; }
    setFormularios(f.data || []);
    const e = await supabase
      .from('google_envios')
      .select('*')
      .order('enviado_en', { ascending: false })
      .limit(20);
    if (!e.error) setEnvios(e.data || []);
  }, [supabase]);

  const cargarEstado = useCallback(async () => {
    const r = await invocarGoogleForms(supabase, 'estado');
    if (r && r.ok) {
      setEstado({ configurado: r.configurado === true, conectado: r.conectado === true, email: r.email || null });
      if (r.configurado === true) cargarListas();
    } else {
      setEstado({ configurado: false, conectado: false, email: null });
    }
  }, [supabase, cargarListas]);

  useEffect(() => {
    if (banner) {
      const params = new URLSearchParams(window.location.search);
      params.delete('google');
      const qs = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
    }
    cargarEstado();
  }, [cargarEstado, banner]);

  const conectar = async () => {
    setConectando(true);
    const r = await invocarGoogleForms(supabase, 'url');
    if (r && r.ok && r.url) {
      window.location.href = r.url;
    } else {
      setConectando(false);
      mostrarAviso('error', t('gf_error_generico', 'Algo salió mal. Inténtalo de nuevo.'));
    }
  };

  const desconectar = async () => {
    const r = await invocarGoogleForms(supabase, 'desconectar');
    setConfirmarDesconexion(false);
    if (r && r.ok) {
      setEstado({ configurado: true, conectado: false, email: null });
      setFormularios([]);
      setEnvios([]);
    } else {
      mostrarAviso('error', t('gf_error_generico', 'Algo salió mal. Inténtalo de nuevo.'));
    }
  };

  const crearFormulario = async (plantilla) => {
    const titulo = (titulos[plantilla.id] || plantilla.tituloSugerido).trim();
    if (!titulo) return;
    setCreando(plantilla.id);
    const r = await invocarGoogleForms(supabase, 'crear', {
      plantilla: plantilla.id,
      titulo,
      descripcionFormulario: plantilla.descripcionFormulario,
      preguntas: plantilla.preguntas,
    });
    setCreando(null);
    if (r && r.ok && r.formulario) {
      setFormularios((prev) => [r.formulario, ...prev]);
      mostrarAviso('ok', t('gf_creado_ok', 'Formulario creado en tu Google Drive.'));
    } else {
      mostrarAviso('error', t('gf_error_generico', 'Algo salió mal. Inténtalo de nuevo.'));
    }
  };

  const verRespuestas = async (form) => {
    const actual = respuestasPorForm[form.id];
    if (actual && !actual.cargando) {
      setRespuestasPorForm((prev) => ({ ...prev, [form.id]: undefined }));
      return;
    }
    setRespuestasPorForm((prev) => ({ ...prev, [form.id]: { cargando: true, lista: null } }));
    const r = await invocarGoogleForms(supabase, 'respuestas', { google_form_id: form.google_form_id });
    if (r && r.ok) {
      setRespuestasPorForm((prev) => ({ ...prev, [form.id]: { cargando: false, lista: r.respuestas || [] } }));
    } else {
      setRespuestasPorForm((prev) => ({ ...prev, [form.id]: { cargando: false, lista: null, error: true } }));
    }
  };

  const abrirEnviar = (form) => {
    setEnviarId(enviarId === form.id ? null : form.id);
    setPacienteSel('');
    setTelManual('');
    setCodManual('+52');
  };

  const pacienteElegido = pacientes.find((p) => (p.uid || p.nombre) === pacienteSel);
  const telEfectivo = telManual || pacienteElegido?.telefono || '';
  const codEfectivo = telManual ? codManual : (pacienteElegido?.codigoPais || codManual);

  const enviarPorWhatsApp = async (form) => {
    const nombre = pacienteElegido?.nombre || '';
    const url = construirUrlWhatsApp(
      codEfectivo,
      telEfectivo,
      `${t('gf_wa_saludo', 'Hola')} ${nombre || t('gf_wa_paciente', 'paciente')}, ${t('gf_wa_texto', 'te comparto este formulario de tu consulta de nutrición. Por favor llénalo cuando puedas:')} ${form.url_responder}`,
    );
    if (!url) {
      mostrarAviso('error', t('gf_falta_telefono', 'Escribe el celular del paciente para poder enviar.'));
      return;
    }
    setEnviandoWa(true);
    window.open(url, '_blank');
    const { error } = await supabase.from('google_envios').insert({
      user_id: userId,
      formulario_id: form.id,
      google_form_id: form.google_form_id,
      paciente_uid: pacienteElegido?.uid || null,
      paciente_nombre: nombre || null,
    });
    setEnviandoWa(false);
    if (error) {
      mostrarAviso('error', t('gf_error_generico', 'Algo salió mal. Inténtalo de nuevo.'));
    } else {
      mostrarAviso('ok', t('gf_envio_ok', 'Envío anotado en la ficha del paciente.'));
      cargarListas();
      setEnviarId(null);
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in">
      <div className="flex items-center gap-3">
        <button
          onClick={onVolver}
          className="flex items-center px-3 py-2 bg-white border border-gray-200 text-gray-600 rounded-lg text-xs font-bold hover:bg-gray-50 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1.5" /> {t('gf_volver', 'Volver')}
        </button>
        <div>
          <h2 className="text-lg font-black text-gray-800 flex items-center">
            <ClipboardList className="w-5 h-5 mr-2 text-emerald-600" /> {t('gf_titulo', 'Formularios de Google')}
          </h2>
          <p className="text-xs text-gray-500">{t('gf_subtitulo', 'Crea formularios con plantillas, envíalos a tus pacientes y lee sus respuestas sin salir de Nutri Health.')}</p>
        </div>
      </div>

      {banner === 'conectado' && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-sm font-medium flex items-center">
          <CheckCircle2 className="w-4 h-4 mr-2 shrink-0" /> {t('gf_banner_ok', 'Tu cuenta de Google quedó conectada.')}
        </div>
      )}
      {banner === 'error' && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm font-medium flex items-center">
          <AlertTriangle className="w-4 h-4 mr-2 shrink-0" /> {t('gf_banner_error', 'No se pudo completar la conexión con Google. Inténtalo de nuevo.')}
        </div>
      )}
      {aviso && (
        <div className={`rounded-xl px-4 py-3 text-sm font-medium flex items-center border ${aviso.tipo === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
          {aviso.tipo === 'ok' ? <CheckCircle2 className="w-4 h-4 mr-2 shrink-0" /> : <AlertTriangle className="w-4 h-4 mr-2 shrink-0" />}
          {aviso.texto}
        </div>
      )}

      {/* TARJETA DE CONEXIÓN (la cuenta vive en esta pantalla, no en el menú) */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-4 sm:p-5">
        <h3 className="text-sm font-black text-gray-700 uppercase tracking-wide mb-2">{t('gf_conexion_titulo', 'Tu cuenta de Google')}</h3>
        {vista === 'cargando' && (
          <p className="text-sm text-gray-500 flex items-center"><Loader2 className="w-4 h-4 mr-2 animate-spin" /> {t('gf_cargando', 'Cargando…')}</p>
        )}
        {vista === 'no-activado' && (
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-gray-700">{t('gf_no_activado_titulo', 'La conexión con Google aún no está activada')}</p>
              <p className="text-xs text-gray-500 mt-1 leading-relaxed">{t('gf_no_activado_texto', 'Esta función se activa una sola vez desde la plataforma. Cuando esté activa, aquí podrás conectar tu cuenta de Google y crear tus formularios.')}</p>
            </div>
          </div>
        )}
        {vista === 'sin-conectar' && (
          <div className="space-y-3">
            <p className="text-xs text-gray-500 leading-relaxed">{t('gf_sin_conectar_texto', 'Conecta tu cuenta de Google para crear formularios en tu propio Drive y leer las respuestas aquí. Nutri Health solo accede a los formularios que cree desde la app.')}</p>
            <button
              onClick={conectar}
              disabled={conectando}
              className="flex items-center px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-300 text-white rounded-lg text-sm font-bold transition-colors"
            >
              {conectando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Link2 className="w-4 h-4 mr-2" />}
              {conectando ? t('gf_conectando', 'Abriendo Google…') : t('gf_conectar', 'Conectar con Google')}
            </button>
          </div>
        )}
        {vista === 'conectado' && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600 flex items-center">
              <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
              {t('gf_conectado_como', 'Conectada como')} <strong className="ml-1">{estado.email || ''}</strong>
            </p>
            {!confirmarDesconexion ? (
              <button
                onClick={() => setConfirmarDesconexion(true)}
                className="flex items-center px-3 py-2 bg-white border border-red-200 text-red-600 hover:bg-red-50 rounded-lg text-xs font-bold transition-colors"
              >
                <Unlink className="w-3.5 h-3.5 mr-1.5" /> {t('gf_desconectar', 'Desconectar')}
              </button>
            ) : (
              <div className="bg-red-50 border border-red-100 rounded-xl p-3 space-y-2">
                <p className="text-xs text-red-700 font-medium">{t('gf_desconectar_confirmar', '¿Desconectar tu cuenta de Google? Los formularios ya creados quedan en tu Drive.')}</p>
                <div className="flex gap-2">
                  <button onClick={desconectar} className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-bold">{t('gf_desconectar_si', 'Sí, desconectar')}</button>
                  <button onClick={() => setConfirmarDesconexion(false)} className="px-3 py-1.5 bg-white border border-gray-300 text-gray-600 rounded-lg text-xs font-bold">{t('ui_cancelar', 'Cancelar')}</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* PLANTILLAS */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-4 sm:p-5">
        <h3 className="text-sm font-black text-gray-700 uppercase tracking-wide">{t('gf_plantillas_titulo', 'Plantillas listas para crear')}</h3>
        <p className="text-xs text-gray-500 mt-1 leading-relaxed">{t('gf_plantillas_texto', 'Un toque y el formulario se crea en tu Google Drive, con las preguntas ya armadas. Puedes cambiar el título antes de crearlo y editar el formulario en Google cuando quieras.')}</p>
        <div className="grid gap-3 mt-4 md:grid-cols-3">
          {PLANTILLAS_GOOGLE.map((p) => (
            <div key={p.id} className="border border-gray-200 rounded-xl p-3 flex flex-col bg-gray-50/60">
              <p className="text-sm font-black text-gray-700">{t(`gf_plantilla_${p.id}_nombre`, p.tituloSugerido)}</p>
              <p className="text-[11px] text-gray-500 mt-1 leading-relaxed flex-1">{t(`gf_plantilla_${p.id}_desc`, '')}</p>
              <p className="text-[10px] font-bold text-gray-400 mt-2 uppercase tracking-wider">
                {p.preguntas.filter((q) => q.tipo !== 'seccion').length} {t('gf_preguntas', 'preguntas')}
              </p>
              <input
                type="text"
                value={titulos[p.id] || ''}
                onChange={(e) => setTitulos((prev) => ({ ...prev, [p.id]: e.target.value }))}
                disabled={vista !== 'conectado'}
                className="mt-2 w-full p-2 border border-gray-300 rounded-lg text-xs font-bold text-gray-700 bg-white disabled:bg-gray-100 disabled:text-gray-400"
                aria-label={t('gf_titulo_formulario', 'Título del formulario')}
              />
              <button
                onClick={() => crearFormulario(p)}
                disabled={vista !== 'conectado' || creando === p.id}
                className="mt-2 w-full flex items-center justify-center px-3 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-300 disabled:text-gray-500 text-white rounded-lg text-xs font-bold transition-colors"
              >
                {creando === p.id ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Plus className="w-3.5 h-3.5 mr-1.5" />}
                {creando === p.id ? t('gf_creando', 'Creando…') : t('gf_crear', 'Crear formulario')}
              </button>
              {vista !== 'conectado' && vista !== 'cargando' && (
                <p className="text-[10px] text-gray-400 mt-2 text-center">{t('gf_solo_conectado', 'Conecta tu cuenta de Google para crear formularios desde las plantillas.')}</p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* MIS FORMULARIOS */}
      {vista === 'conectado' && (
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-gray-700 uppercase tracking-wide">{t('gf_mis_titulo', 'Mis formularios')}</h3>
            <button onClick={cargarListas} className="flex items-center px-2 py-1 text-[11px] font-bold text-gray-500 hover:text-emerald-700 transition-colors">
              <RefreshCw className="w-3 h-3 mr-1" /> {t('gf_actualizar', 'Actualizar')}
            </button>
          </div>
          {errorCarga ? (
            <p className="text-xs text-red-600 mt-3">{t('gf_error_cargar', 'No se pudieron cargar tus formularios.')}</p>
          ) : formularios.length === 0 ? (
            <p className="text-xs text-gray-500 mt-3">{t('gf_mis_vacio', 'Todavía no has creado formularios desde la app. Crea el primero con una plantilla de arriba.')}</p>
          ) : (
            <div className="space-y-3 mt-3">
              {formularios.map((form) => {
                const resp = respuestasPorForm[form.id];
                return (
                  <div key={form.id} className="border border-gray-200 rounded-xl p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-black text-gray-700 truncate">{form.titulo}</p>
                        <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mt-0.5">
                          {form.plantilla ? t(`gf_plantilla_${form.plantilla}_nombre`, form.plantilla) : ''} · {formatoFecha(form.creado_en, idioma)}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <button
                        onClick={() => copiarTexto(form.url_responder || '', () => { setCopiadoId(form.id); window.setTimeout(() => setCopiadoId(null), 2000); })}
                        className="flex items-center px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-[11px] font-bold hover:bg-emerald-100 transition-colors"
                      >
                        {copiadoId === form.id ? <Check className="w-3 h-3 mr-1" /> : <Copy className="w-3 h-3 mr-1" />}
                        {copiadoId === form.id ? t('gf_copiado', 'Enlace copiado') : t('gf_copiar_enlace', 'Copiar enlace')}
                      </button>
                      <button
                        onClick={() => window.open(form.url_editar, '_blank')}
                        className="flex items-center px-2.5 py-1.5 bg-white border border-gray-300 text-gray-600 rounded-lg text-[11px] font-bold hover:bg-gray-50 transition-colors"
                      >
                        <ExternalLink className="w-3 h-3 mr-1" /> {t('gf_abrir_editor', 'Editar en Google')}
                      </button>
                      <button
                        onClick={() => verRespuestas(form)}
                        className="flex items-center px-2.5 py-1.5 bg-white border border-gray-300 text-gray-600 rounded-lg text-[11px] font-bold hover:bg-gray-50 transition-colors"
                      >
                        <Eye className="w-3 h-3 mr-1" /> {t('gf_respuestas', 'Respuestas')}
                        {resp ? <ChevronUp className="w-3 h-3 ml-1" /> : <ChevronDown className="w-3 h-3 ml-1" />}
                      </button>
                      <button
                        onClick={() => abrirEnviar(form)}
                        className="flex items-center px-2.5 py-1.5 bg-[#25D366] text-white rounded-lg text-[11px] font-bold hover:bg-[#1ebd5a] transition-colors"
                      >
                        <MessageCircle className="w-3 h-3 mr-1" /> {t('gf_enviar', 'Enviar por WhatsApp')}
                      </button>
                    </div>

                    {enviarId === form.id && (
                      <div className="mt-3 bg-emerald-50/60 border border-emerald-100 rounded-xl p-3 space-y-2 animate-in fade-in">
                        <p className="text-xs font-black text-gray-700">{t('gf_enviar_a', 'Enviar a un paciente')}</p>
                        <select
                          value={pacienteSel}
                          onChange={(e) => { setPacienteSel(e.target.value); setTelManual(''); }}
                          className="w-full p-2 border border-gray-300 rounded-lg text-sm font-bold text-gray-700 bg-white"
                        >
                          <option value="">{t('gf_selecciona_paciente', 'Selecciona un paciente')}</option>
                          {pacientes.map((p) => (
                            <option key={p.uid || p.nombre} value={p.uid || p.nombre}>{p.nombre}</option>
                          ))}
                        </select>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={codEfectivo}
                            onChange={(e) => { setCodManual(e.target.value); if (!telManual) setTelManual(pacienteElegido?.telefono || ''); }}
                            className="p-2 border border-gray-300 rounded-lg text-sm font-bold text-gray-700 w-20 shrink-0 bg-white"
                            aria-label={t('gf_codigo_pais', 'Código')}
                          />
                          <input
                            type="tel"
                            value={telEfectivo}
                            onChange={(e) => setTelManual(e.target.value)}
                            placeholder={t('gf_telefono', 'Celular')}
                            className="p-2 border border-gray-300 rounded-lg text-sm font-bold text-gray-700 w-full bg-white"
                          />
                        </div>
                        <p className="text-[10px] text-gray-500">{t('gf_o_telefono_manual', 'Si el número no aparece, escríbelo aquí.')}</p>
                        <button
                          onClick={() => enviarPorWhatsApp(form)}
                          disabled={enviandoWa}
                          className="w-full flex items-center justify-center px-3 py-2 bg-[#25D366] hover:bg-[#1ebd5a] disabled:opacity-60 text-white rounded-lg text-xs font-bold transition-colors"
                        >
                          {enviandoWa ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Send className="w-3.5 h-3.5 mr-1.5" />}
                          {t('gf_abrir_whatsapp', 'Abrir WhatsApp y anotar envío')}
                        </button>
                      </div>
                    )}

                    {resp && (
                      <div className="mt-3 border-t border-gray-100 pt-3 animate-in fade-in">
                        {resp.cargando ? (
                          <p className="text-xs text-gray-500 flex items-center"><Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" /> {t('gf_cargando_respuestas', 'Cargando respuestas…')}</p>
                        ) : resp.error ? (
                          <p className="text-xs text-red-600">{t('gf_error_generico', 'Algo salió mal. Inténtalo de nuevo.')}</p>
                        ) : !resp.lista || resp.lista.length === 0 ? (
                          <p className="text-xs text-gray-500">{t('gf_sin_respuestas', 'Este formulario aún no tiene respuestas.')}</p>
                        ) : (
                          <div className="space-y-3">
                            {resp.lista.map((r) => {
                              const paciente = coincidenciaPaciente(r, pacientes);
                              return (
                                <div key={r.id} className="bg-gray-50 border border-gray-100 rounded-xl p-3">
                                  <div className="flex flex-wrap items-center gap-2 mb-2">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-400">{formatoFecha(r.fecha, idioma)}</span>
                                    {paciente && (
                                      <span className="text-[10px] font-black bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                                        {t('gf_paciente_coincide', 'Paciente')}: {paciente.nombre}
                                      </span>
                                    )}
                                  </div>
                                  <dl className="space-y-1.5">
                                    {r.respuestas.map((par, i) => (
                                      <div key={i} className="text-xs">
                                        <dt className="font-bold text-gray-500">{par.pregunta}</dt>
                                        <dd className="text-gray-700 whitespace-pre-wrap">{par.valor}</dd>
                                      </div>
                                    ))}
                                  </dl>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ENVÍOS RECIENTES */}
          <h4 className="text-xs font-black text-gray-500 uppercase tracking-wide mt-6 mb-2">{t('gf_envios_titulo', 'Envíos recientes')}</h4>
          {envios.length === 0 ? (
            <p className="text-xs text-gray-500">{t('gf_envios_vacio', 'Aún no envías formularios desde la app.')}</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {envios.map((e) => (
                <li key={e.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-gray-700 font-medium truncate">
                    {e.paciente_nombre || t('gf_sin_nombre', 'Sin nombre')} · {formularios.find((f) => f.id === e.formulario_id)?.titulo || ''}
                  </span>
                  <span className="text-gray-400 font-bold shrink-0">{formatoFecha(e.enviado_en, idioma)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// HERRAMIENTA EN LA FICHA DEL PACIENTE (panel de herramientas, junto a
// Pre-Consulta): enviar uno de los formularios creados al paciente abierto
// y ver los envíos anotados en SU ficha. Mismo patrón visual que las
// demás herramientas del panel.
// ============================================================================
export function GoogleFormsPacienteTool({ supabase, userId, pacienteUid, nombrePaciente, telefono, codigoPais, onAbrirVista }) {
  const { t, i18n } = useTranslation();
  const idioma = i18n.language?.startsWith('en') ? 'en' : 'es';
  const [abierta, setAbierta] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [cargada, setCargada] = useState(false);
  const [noActivado, setNoActivado] = useState(false);
  const [formularios, setFormularios] = useState([]);
  const [enviosPaciente, setEnviosPaciente] = useState([]);
  const [aviso, setAviso] = useState(null);
  const [enviandoId, setEnviandoId] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    const f = await supabase
      .from('google_formularios')
      .select('*')
      .order('creado_en', { ascending: false });
    if (f.error) {
      setNoActivado(true);
      setCargando(false);
      setCargada(true);
      return;
    }
    setFormularios(f.data || []);
    if (pacienteUid) {
      const e = await supabase
        .from('google_envios')
        .select('*')
        .eq('paciente_uid', pacienteUid)
        .order('enviado_en', { ascending: false })
        .limit(10);
      if (!e.error) setEnviosPaciente(e.data || []);
    }
    setCargando(false);
    setCargada(true);
  }, [supabase, pacienteUid]);

  const alternar = () => {
    const nuevo = !abierta;
    setAbierta(nuevo);
    if (nuevo && !cargada) cargar();
  };

  const enviar = async (form) => {
    if (!telefono) {
      setAviso(t('gf_tool_falta_telefono', 'Captura el celular del paciente en la herramienta de WhatsApp para poder enviar.'));
      return;
    }
    const url = construirUrlWhatsApp(
      codigoPais,
      telefono,
      `${t('gf_wa_saludo', 'Hola')} ${nombrePaciente || t('gf_wa_paciente', 'paciente')}, ${t('gf_wa_texto', 'te comparto este formulario de tu consulta de nutrición. Por favor llénalo cuando puedas:')} ${form.url_responder}`,
    );
    if (!url) return;
    setEnviandoId(form.id);
    window.open(url, '_blank');
    const { error } = await supabase.from('google_envios').insert({
      user_id: userId,
      formulario_id: form.id,
      google_form_id: form.google_form_id,
      paciente_uid: pacienteUid || null,
      paciente_nombre: nombrePaciente || null,
    });
    setEnviandoId(null);
    if (error) {
      setAviso(t('gf_error_generico', 'Algo salió mal. Inténtalo de nuevo.'));
    } else {
      setAviso(t('gf_envio_ok', 'Envío anotado en la ficha del paciente.'));
      cargar();
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
      <button onClick={alternar} className="w-full p-3 flex justify-between items-center hover:bg-gray-50 transition-colors">
        <span className="font-bold text-sm text-gray-700 flex items-center">
          <ClipboardList className="w-4 h-4 mr-2 text-emerald-600" /> {t('gf_tool_titulo', 'Formularios de Google')}
        </span>
        {abierta ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
      </button>
      {abierta && (
        <div className="p-3 border-t border-gray-100 bg-emerald-50/30 text-xs space-y-2">
          <p className="text-[10px] text-gray-600 leading-tight text-center">{t('gf_tool_texto', 'Envía al paciente uno de los formularios creados desde la app y deja el envío anotado en su ficha.')}</p>
          {aviso && <p className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-lg px-2 py-1.5">{aviso}</p>}
          {cargando ? (
            <p className="text-gray-500 flex items-center justify-center py-2"><Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" /> {t('gf_cargando', 'Cargando…')}</p>
          ) : noActivado ? (
            <div className="bg-yellow-50 border border-yellow-200 p-3 rounded-lg text-yellow-800 text-center">
              <p className="mb-2 text-[10px] font-medium">{t('gf_no_activado_titulo', 'La conexión con Google aún no está activada')}</p>
              <button onClick={onAbrirVista} className="px-3 py-1.5 bg-emerald-600 text-white rounded font-bold shadow-sm transition-colors hover:bg-emerald-700">{t('gf_tool_abrir', 'Abrir Formularios de Google')}</button>
            </div>
          ) : formularios.length === 0 ? (
            <div className="text-center space-y-2 py-1">
              <p className="text-[10px] text-gray-600">{t('gf_tool_sin_formularios', 'Aún no tienes formularios creados. Créalos en Formularios de Google (menú Más opciones).')}</p>
              <button onClick={onAbrirVista} className="px-3 py-1.5 bg-emerald-600 text-white rounded font-bold shadow-sm transition-colors hover:bg-emerald-700">{t('gf_tool_abrir', 'Abrir Formularios de Google')}</button>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                {formularios.map((form) => (
                  <div key={form.id} className="flex items-center justify-between gap-2 bg-white border border-gray-200 rounded-lg px-2.5 py-2">
                    <span className="font-bold text-gray-700 truncate">{form.titulo}</span>
                    <button
                      onClick={() => enviar(form)}
                      disabled={enviandoId === form.id}
                      className="flex items-center px-2.5 py-1.5 bg-[#25D366] hover:bg-[#1ebd5a] disabled:opacity-60 text-white rounded-lg text-[10px] font-black shrink-0 transition-colors"
                    >
                      {enviandoId === form.id ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <MessageCircle className="w-3 h-3 mr-1" />}
                      {t('gf_enviar_corto', 'Enviar')}
                    </button>
                  </div>
                ))}
              </div>
              <div className="pt-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 mb-1">{t('gf_tool_envios', 'Envíos a este paciente')}</p>
                {enviosPaciente.length === 0 ? (
                  <p className="text-[10px] text-gray-500">{t('gf_tool_sin_envios', 'Sin envíos registrados para este paciente.')}</p>
                ) : (
                  <ul className="space-y-1">
                    {enviosPaciente.map((e) => (
                      <li key={e.id} className="text-[10px] text-gray-600 flex justify-between gap-2">
                        <span className="truncate">{formularios.find((f) => f.id === e.formulario_id)?.titulo || ''}</span>
                        <span className="text-gray-400 font-bold shrink-0">{formatoFecha(e.enviado_en, idioma)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <button onClick={onAbrirVista} className="w-full py-1.5 text-emerald-700 font-black text-[10px] uppercase tracking-wider hover:underline">
                {t('gf_tool_abrir', 'Abrir Formularios de Google')}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
