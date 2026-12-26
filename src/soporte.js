// ============================================================================
// CONTACTO DE SOPORTE DE NUTRI HEALTH (ronda 6, punto 1)
// ============================================================================
// Es el correo del administrador de la plataforma: el mismo que la app ya
// usa en VITE_ADMIN_EMAIL para detectar la cuenta administradora. Se
// muestra como canal de soporte en la portada pública, en el muro de pago
// y en la Ayuda dentro de la app.
//
// 👉 PARA CAMBIAR EL CANAL DE SOPORTE, cambia SOLO este valor (o define
//    VITE_ADMIN_EMAIL en el entorno de despliegue): todo lo demás lo lee
//    de aquí.
// ============================================================================
export const SOPORTE_EMAIL = import.meta.env.VITE_ADMIN_EMAIL || 'jackalexandro180@gmail.com';
export const SOPORTE_MAILTO = `mailto:${SOPORTE_EMAIL}`;
// Ronda 8 (punto 4): compromiso de respuesta VISIBLE junto al contacto en
// la portada, el muro de pago y la Ayuda — el usuario sabe cuándo esperar
// respuesta. El correo dedicado sigue siendo decisión de Alex; por ahora
// el canal es el de arriba. Para cambiar el plazo, edita SOLO este texto
// (la clave i18n `soporte_plazo` lo usa como valor por defecto).
export const SOPORTE_PLAZO_TEXTO = 'Respondemos en 24–48 h hábiles';
