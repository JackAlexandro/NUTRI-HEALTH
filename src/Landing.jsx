import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  ClipboardList, Ruler, Calculator, Utensils, TrendingUp, Sparkles,
  Check, MonitorSmartphone, ShieldCheck, Zap, ArrowRight, HeartPulse, Mail,
  Sun, Moon
} from 'lucide-react';
import { SOPORTE_EMAIL, SOPORTE_MAILTO, SOPORTE_PLAZO_TEXTO } from './soporte';

// ============================================================================
// PORTADA PÚBLICA DE NUTRI HEALTH
// Pantalla inicial para visitantes sin sesión: explica qué es la plataforma,
// qué incluye, los planes y cómo se usa (web y app instalable).
// Los botones llevan al acceso/registro existente (props onLogin / onRegister).
// ============================================================================

const HERRAMIENTAS = [
  {
    icon: ClipboardList,
    titulo: 'land_h_hist_t',
    texto: 'land_h_hist_x'
  },
  {
    icon: Ruler,
    titulo: 'land_h_antro_t',
    texto: 'land_h_antro_x'
  },
  {
    icon: Calculator,
    titulo: 'land_h_energia_t',
    texto: 'land_h_energia_x'
  },
  {
    icon: Utensils,
    titulo: 'land_h_planes_t',
    texto: 'land_h_planes_x'
  },
  {
    icon: TrendingUp,
    titulo: 'land_h_seguimiento_t',
    texto: 'land_h_seguimiento_x'
  },
  {
    icon: Sparkles,
    titulo: 'land_h_plus_t',
    texto: 'land_h_plus_x'
  }
];

// Ronda 3 (#5): misma corrección que en App.jsx — la agenda y la cobranza
// son de todos los planes y van en el Estándar; el Plus solo anuncia las
// herramientas que sí están tras su candado en el código.
const INCLUYE_ESTANDAR = [
  'inc_historia',
  'inc_antro',
  'inc_energia',
  'inc_planes',
  'inc_seguimiento',
  'inc_agenda',
  'inc_cobranza'
];

const INCLUYE_PLUS = [
  'incp_todo',
  'incp_recetario',
  'incp_rutinas',
  'incp_ocr',
  'incp_graficas',
  'incp_whatsapp',
  'incp_preconsulta'
];

const FAQS = [
  { q: 'faq1_q', a: 'faq1_a' },
  { q: 'faq2_q', a: 'faq2_a' },
  { q: 'faq3_q', a: 'faq3_a' },
  { q: 'faq4_q', a: 'faq4_a' },
  { q: 'faq5_q', a: 'faq5_a' },
  { q: 'faq6_q', a: 'faq6_a' }
];

// Punto persistente (rondas 6 y 7): la portada muestra la app por dentro
// con capturas REALES tomadas de la plataforma con una cuenta y una
// paciente de demostración (datos 100 % ficticios, nada de producción).
const CAPTURAS = [
  { img: '/capturas/inicio.svg', titulo: 'land_dentro_inicio_t', texto: 'land_dentro_inicio_x' },
  { img: '/capturas/expediente.svg', titulo: 'land_dentro_expediente_t', texto: 'land_dentro_expediente_x' },
  { img: '/capturas/plan.svg', titulo: 'land_dentro_plan_t', texto: 'land_dentro_plan_x' },
  { img: '/capturas/agenda.svg', titulo: 'land_dentro_agenda_t', texto: 'land_dentro_agenda_x' }
];

export default function Landing({ onLogin, onRegister, temaOscuro, onCambiarTema }) {
  const { t, i18n } = useTranslation();
  // Ronda 12 (punto 7): la portada también se puede leer en inglés
  // antes de entrar; la elección se guarda en el dispositivo y la
  // respetan la portada y el acceso.
  const cambiarIdioma = (lng) => {
    i18n.changeLanguage(lng);
    try { localStorage.setItem('nutri_idioma_dispositivo', lng); } catch (e) { /* sin almacenamiento */ }
  };
  return (
    <div className="min-h-screen bg-white text-slate-800 font-sans antialiased">

      {/* ---------- BARRA SUPERIOR FIJA ---------- */}
      <header className="fixed top-0 inset-x-0 z-50 bg-white/92 backdrop-blur border-b border-emerald-900/10 shadow-[0_1px_12px_rgba(0,96,69,0.06)]">
        <div className="max-w-[1200px] mx-auto nh-px h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <img src="/icon-512.png" alt="Nutri Health" className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl shadow-sm shrink-0" />
            <span className="hidden min-[480px]:block font-black text-base sm:text-lg tracking-tight text-slate-800 whitespace-nowrap">
              NUTRI <span className="text-emerald-600">HEALTH</span>
            </span>
          </div>
          <nav className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <div className="flex bg-emerald-50 p-1 rounded-full border border-emerald-600/20" role="group" aria-label={t('aj_idioma', 'Idioma')}>
              <button type="button" onClick={() => cambiarIdioma('es')} className={`px-2.5 py-1 rounded-full text-[11px] font-black transition-all ${i18n.language === 'es' ? 'bg-white text-emerald-800 shadow' : 'text-emerald-700'}`}>ES</button>
              <button type="button" onClick={() => cambiarIdioma('en')} className={`px-2.5 py-1 rounded-full text-[11px] font-black transition-all ${i18n.language === 'en' ? 'bg-white text-emerald-800 shadow' : 'text-emerald-700'}`}>EN</button>
            </div>
            {/* Ronda 16 (punto 4): el visitante también puede cambiar
                el tema SIN tener cuenta — antes el único interruptor
                vivía tras iniciar sesión y la portada se aguantaba en
                el tema heredado. La elección se guarda como
                preferencia del aparato y la respeta toda la puerta de
                entrada (portada y acceso). */}
            <button
              type="button"
              onClick={onCambiarTema}
              aria-label={temaOscuro ? t('aj_tema_claro', 'Claro') : t('aj_tema_oscuro', 'Oscuro')}
              title={temaOscuro ? t('aj_tema_claro', 'Claro') : t('aj_tema_oscuro', 'Oscuro')}
              className="w-9 h-9 shrink-0 flex items-center justify-center rounded-full bg-emerald-50 border border-emerald-600/20 text-emerald-700 hover:bg-emerald-100 transition-all"
            >
              {temaOscuro ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              onClick={onLogin}
              className="whitespace-nowrap px-2.5 py-2 text-xs min-[480px]:px-3.5 min-[480px]:text-sm sm:px-5 sm:py-2.5 rounded-full font-bold text-[#006045] border-2 border-emerald-600/30 hover:border-emerald-600 hover:bg-emerald-50 transition-all"
            >
              {t('land_iniciar_sesion', 'Iniciar sesión')}
            </button>
            <button
              onClick={onRegister}
              className="whitespace-nowrap px-2.5 py-2 text-xs min-[480px]:px-3.5 min-[480px]:text-sm sm:px-5 sm:py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/25 transition-all"
            >
              {t('land_empezar_ahora', 'Empezar ahora')}
            </button>
          </nav>
        </div>
      </header>

      {/* ---------- HÉROE ---------- */}
      <section className="pt-32 sm:pt-36 pb-16 sm:pb-20 bg-gradient-to-b from-emerald-50 via-white to-white">
        <div className="max-w-3xl mx-auto text-center nh-px">
          <img
            src="/icon-512.png"
            alt={t('land_logo_alt', 'Logo de Nutri Health')}
            className="w-24 h-24 sm:w-28 sm:h-28 rounded-[1.8rem] shadow-xl shadow-emerald-600/20 mx-auto mb-7"
          />
          <p className="text-[11px] sm:text-xs font-black uppercase tracking-[0.25em] text-emerald-600 mb-4">
            {t('land_hero_kicker', 'Plataforma clínica para nutriólogos')}
          </p>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-slate-900 leading-[1.08] mb-5">
            {t('land_hero_titulo_a', 'Atiende pacientes, calcula y haz crecer tu consulta.')}{' '}
            <span className="text-emerald-600">{t('land_hero_titulo_b', 'Todo en un solo lugar.')}</span>
          </h1>
          <p className="text-base sm:text-lg text-slate-500 font-medium leading-relaxed max-w-2xl mx-auto mb-9">
            {t('land_hero_texto', 'Nutri Health es la plataforma profesional que reúne tu historia clínica, la antropometría, el cálculo de requerimientos y los planes de alimentación de tus pacientes, sin hojas de cálculo sueltas ni papeles.')}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={onRegister}
              className="w-full sm:w-auto px-8 py-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-base shadow-lg shadow-emerald-600/30 transition-all flex items-center justify-center gap-2"
            >
              {t('land_hero_cta_registro', 'Empezar mi prueba gratuita')} <ArrowRight size={19} />
            </button>
            <button
              onClick={onLogin}
              className="w-full sm:w-auto px-8 py-4 rounded-full bg-white border-2 border-slate-200 hover:border-emerald-600 hover:text-[#006045] text-slate-600 font-bold text-base transition-all"
            >
              {t('land_hero_cta_login', 'Ya tengo cuenta')}
            </button>
          </div>
          <p className="mt-5 text-xs sm:text-sm font-bold text-slate-400 uppercase tracking-widest">
            {t('land_hero_nota', '14 días de prueba gratis · Sin tarjeta · Cancela cuando quieras')}
          </p>
          {/* Ronda 4 (punto 1): la prueba es del plan Estándar y se dice
              desde la portada, sin sorpresas al entrar. */}
          <p className="mt-3 text-xs sm:text-sm font-semibold text-slate-500 max-w-xl mx-auto">
            {t('prueba_solo_estandar', 'Tu prueba incluye el plan Estándar; las herramientas Plus se activan al contratar el plan Plus.')}
          </p>
        </div>
      </section>

      {/* ---------- ASÍ SE VE POR DENTRO (punto persistente rondas 6-7) ---------- */}
      <section className="py-16 sm:py-20">
        <div className="max-w-[1200px] mx-auto nh-px">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 mb-3">
              {t('land_dentro_titulo', 'Así se ve por dentro')}
            </h2>
            <p className="text-slate-500 font-medium text-base sm:text-lg">
              {t('land_dentro_sub', 'Capturas reales de la plataforma con datos de demostración: así se trabaja una consulta, de principio a fin.')}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {CAPTURAS.map(({ img, titulo, texto }) => (
              <figure
                key={titulo}
                className="bg-white border border-slate-100 rounded-3xl p-4 sm:p-5 shadow-[0_4px_24px_rgba(0,96,69,0.06)] hover:shadow-[0_10px_36px_rgba(0,96,69,0.12)] transition-all"
              >
                <div className="bg-slate-100 rounded-2xl overflow-hidden border border-slate-100">
                  <img
                    src={img}
                    alt={t(titulo)}
                    loading="lazy"
                    className="w-full h-auto block"
                  />
                </div>
                <figcaption className="px-2 pt-4 pb-1">
                  <h3 className="font-black text-lg text-slate-800 mb-1">{t(titulo)}</h3>
                  <p className="text-sm text-slate-500 font-medium leading-relaxed">{t(texto)}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- QUÉ RECIBES ---------- */}
      <section className="py-16 sm:py-20">
        <div className="max-w-[1200px] mx-auto nh-px">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 mb-3">
              {t('land_recibes_titulo', 'Todo lo que recibes')}
            </h2>
            <p className="text-slate-500 font-medium text-base sm:text-lg">
              {t('land_recibes_sub', 'Las herramientas reales de tu consulta diaria, integradas en una sola plataforma.')}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {HERRAMIENTAS.map(({ icon: Icon, titulo, texto }) => (
              <article
                key={titulo}
                className="bg-white border border-slate-100 rounded-3xl p-7 shadow-[0_4px_24px_rgba(0,96,69,0.06)] hover:shadow-[0_10px_36px_rgba(0,96,69,0.12)] hover:-translate-y-0.5 transition-all"
              >
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-[#006045] flex items-center justify-center mb-4">
                  <Icon size={24} />
                </div>
                <h3 className="font-black text-lg text-slate-800 mb-1.5">{t(titulo)}</h3>
                <p className="text-sm text-slate-500 font-medium leading-relaxed">{t(texto)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- PLANES ---------- */}
      <section className="py-16 sm:py-20 bg-emerald-50/70">
        <div className="max-w-5xl mx-auto nh-px">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 mb-3">
              {t('land_planes_titulo', 'Planes claros, sin sorpresas')}
            </h2>
            <p className="text-slate-500 font-medium text-base sm:text-lg">
              {t('land_planes_empieza', 'Empieza con')} <strong className="text-[#006045]">{t('land_planes_prueba', '14 días de prueba gratuita')}</strong> {t('land_planes_resto', 'y elige tu plan cuando estés listo. La prueba incluye el plan Estándar; las herramientas Plus se activan al contratar el plan Plus. El pago se realiza de forma segura: en la web, con Mercado Pago; en la app de Android, con Google Play Billing.')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch max-w-4xl mx-auto">
            {/* Estándar */}
            <article className="bg-white rounded-[2rem] border-2 border-slate-100 p-8 flex flex-col shadow-[0_4px_24px_rgba(0,96,69,0.05)]">
              <h3 className="font-black text-xl text-slate-800">{t('plan_estandar', 'Estándar')}</h3>
              <p className="text-sm font-medium text-slate-400 mt-1 mb-6">{t('plan_estandar_desc', 'Lo esencial para tu consulta diaria')}</p>
              <p className="mb-7">
                <span className="text-5xl font-black text-slate-900">$399</span>
                <span className="font-bold text-slate-400"> {t('mxn_mes', 'MXN / mes')}</span>
              </p>
              <ul className="space-y-3 mb-8">
                {INCLUYE_ESTANDAR.map(item => (
                  <li key={item} className="flex items-start gap-2.5 text-sm font-medium text-slate-600">
                    <Check size={18} className="text-emerald-500 shrink-0 mt-0.5" /> {t(item)}
                  </li>
                ))}
              </ul>
              <button
                onClick={onRegister}
                className="mt-auto w-full py-3.5 rounded-full border-2 border-emerald-600 text-[#006045] font-black hover:bg-emerald-50 transition-all"
              >
                {t('land_empezar_prueba', 'Empezar prueba gratuita')}
              </button>
            </article>

            {/* Plus */}
            <article className="relative bg-[#006045] rounded-[2rem] p-8 flex flex-col shadow-xl shadow-emerald-900/25 text-white">
              <span className="absolute -top-3.5 right-8 bg-amber-400 text-emerald-950 text-[11px] font-black uppercase tracking-widest px-3.5 py-1.5 rounded-full flex items-center gap-1 shadow">
                <Zap size={12} className="fill-current" /> {t('plan_mas_completo', 'Más completo')}
              </span>
              <h3 className="font-black text-xl">Plus</h3>
              <p className="text-sm font-medium text-emerald-200 mt-1 mb-6">{t('plan_plus_desc', 'Todo lo del plan Estándar y las herramientas Plus')}</p>
              <p className="mb-7">
                <span className="text-5xl font-black">$799</span>
                <span className="font-bold text-emerald-200"> {t('mxn_mes', 'MXN / mes')}</span>
              </p>
              <ul className="space-y-3 mb-8">
                {INCLUYE_PLUS.map(item => (
                  <li key={item} className="flex items-start gap-2.5 text-sm font-medium text-emerald-50">
                    <Check size={18} className="text-emerald-300 shrink-0 mt-0.5" /> {t(item)}
                  </li>
                ))}
              </ul>
              <button
                onClick={onRegister}
                className="mt-auto w-full py-3.5 rounded-full bg-white text-[#006045] font-black hover:bg-emerald-50 transition-all shadow-lg"
              >
                {/* Ronda 6 (punto 6): el botón de la tarjeta Plus dice
                    la verdad — la prueba es del plan Estándar. */}
                {t('land_prueba_estandar', 'Empezar prueba del plan Estándar')}
              </button>
            </article>
          </div>
        </div>
      </section>

      {/* ---------- WEB Y APP ---------- */}
      <section className="py-16 sm:py-20">
        <div className="max-w-4xl mx-auto text-center nh-px">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-[#006045] flex items-center justify-center mx-auto mb-5">
            <MonitorSmartphone size={28} />
          </div>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 mb-4">
            {t('land_web_titulo', 'En la web y en tu celular')}
          </h2>
          <p className="text-slate-500 font-medium text-base sm:text-lg leading-relaxed max-w-2xl mx-auto mb-4">
            {t('land_web_p1a', 'Nutri Health funciona en cualquier navegador y también puedes')}{' '}
            <strong className="text-[#006045]">{t('land_web_p1b', 'instalarla como app en tu celular')}</strong> {t('land_web_p1c', '(Android o iPhone) directamente desde este mismo sitio, sin tiendas ni descargas complicadas: entra desde tu navegador y elige')} <em>{t('land_web_p1e', '«Instalar app»')}</em> {t('land_or', 'o')} <em>{t('land_web_p1f', '«Agregar a pantalla de inicio»')}</em>.
          </p>
          <p className="text-slate-500 font-medium text-base sm:text-lg">
            {t('land_web_p2', 'La misma cuenta y la misma plataforma, estés donde estés.')}
          </p>
          <div className="mt-8 flex items-center justify-center gap-2 text-sm font-bold text-[#006045]">
            <ShieldCheck size={18} /> {t('land_web_protegidos', 'Tus datos y los de tus pacientes, protegidos con tu cuenta personal.')}
          </div>
        </div>
      </section>

      {/* ---------- PREGUNTAS FRECUENTES (ronda 6, punto 7) ---------- */}
      <section className="py-16 sm:py-20 bg-emerald-50/70">
        <div className="max-w-3xl mx-auto nh-px">
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 mb-10 text-center">
            {t('faq_titulo', 'Preguntas frecuentes')}
          </h2>
          <div className="space-y-3">
            {FAQS.map(({ q, a }) => (
              <details key={q} className="group bg-white border border-slate-100 rounded-2xl px-6 py-4 shadow-[0_2px_12px_rgba(0,96,69,0.05)]">
                <summary className="font-black text-slate-800 cursor-pointer list-none flex items-center justify-between gap-3">
                  {t(q)}
                  <span className="text-emerald-600 font-black text-xl leading-none group-open:rotate-45 transition-transform">+</span>
                </summary>
                <p className="text-sm sm:text-base text-slate-500 font-medium leading-relaxed mt-3">{t(a)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- CTA FINAL ---------- */}
      <section className="nh-px pb-16 sm:pb-20">
        <div className="max-w-5xl mx-auto bg-emerald-900 rounded-[2.5rem] px-6 py-14 sm:p-16 text-center text-white relative overflow-hidden">
          <HeartPulse className="absolute -right-8 -bottom-8 w-48 h-48 text-emerald-800/60" />
          <h2 className="relative text-3xl sm:text-4xl font-black tracking-tight mb-4">
            {t('land_cta_titulo', '¿Listo para modernizar tu consulta?')}
          </h2>
          <p className="relative text-emerald-100 font-medium text-base sm:text-lg max-w-xl mx-auto mb-8">
            {t('land_cta_texto', 'Crea tu cuenta en minutos y prueba Nutri Health gratis durante 14 días.')}
          </p>
          <button
            onClick={onRegister}
            className="relative px-9 py-4 rounded-full bg-white text-[#006045] font-black text-base shadow-xl hover:bg-emerald-50 transition-all inline-flex items-center gap-2"
          >
            {t('land_cta_boton', 'Crear mi cuenta')} <ArrowRight size={19} />
          </button>
        </div>
      </section>

      {/* ---------- PIE ---------- */}
      <footer className="bg-emerald-950 text-emerald-200/80 py-10">
        <div className="max-w-[1200px] mx-auto nh-px flex flex-col sm:flex-row items-center justify-between gap-5">
          <div className="flex items-center gap-2.5">
            <img src="/icon-512.png" alt="Nutri Health" className="w-8 h-8 rounded-lg" />
            <div className="leading-tight">
              <p className="font-black text-white text-sm">NUTRI <span className="text-emerald-400">HEALTH</span></p>
              <p className="text-[11px] font-medium">{t('land_pie_tagline', 'Plataforma profesional para nutriólogos')}</p>
            </div>
          </div>
          <nav className="flex items-center gap-6 text-sm font-bold">
            <a href="/privacidad.html" className="hover:text-white transition-colors">{t('land_privacidad', 'Aviso de privacidad')}</a>
            <a href="/eliminar-cuenta.html" className="hover:text-white transition-colors">{t('land_eliminar', 'Eliminar mi cuenta')}</a>
          </nav>
        </div>
        {/* Ronda 6 (punto 1): canal de soporte visible en el pie de la
            portada pública. */}
        <p className="text-center text-sm font-bold mt-7 nh-px">
          <Mail size={15} className="inline-block mr-1.5 -mt-0.5 text-emerald-400" />
          {t('soporte_titulo', '¿Necesitas ayuda?')} {t('soporte_texto', 'Escríbenos y te ayudamos con tu cuenta, tu plan o cualquier duda de la plataforma:')}{' '}
          <a href={SOPORTE_MAILTO} className="text-white underline underline-offset-2 hover:text-emerald-300 transition-colors">{SOPORTE_EMAIL}</a>
          {' · '}{t('soporte_plazo', SOPORTE_PLAZO_TEXTO)}
        </p>
        <p className="text-center text-[11px] font-medium text-emerald-200/50 mt-7 nh-px">
          © {new Date().getFullYear()} {t('land_derechos', 'Nutri Health. Todos los derechos reservados.')}
        </p>
      </footer>
    </div>
  );
}
