// ============================================================
// Exportador de registros de pacientes (botón «BD» del menú).
// Trabaja SOLO con los registros que ya trae fetchHistory, es
// decir, los pacientes de la cuenta en sesión (aislados por
// nutriologo_id). Todo se genera y descarga en el navegador:
// ningún dato sale a servicios de terceros.
// ============================================================

// Escapa texto para XML y retira caracteres de control que el
// estándar XML 1.0 no permite (romperían el archivo).
export const escaparXml = (valor) => String(valor ?? '')
  .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');

// Lee el primer campo disponible entre varios nombres posibles
// (los registros históricos mezclan claves en español/inglés).
const campo = (record, ...claves) => {
  for (const clave of claves) {
    const v = record?.[clave];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return '';
};

// portionsJSON llega como string JSON (o ya como objeto en datos de Sheets).
const parsePortions = (record) => {
  try {
    const raw = record?.portionsJSON || record?.PortionsJSON;
    if (!raw) return null;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
};

// Las finanzas viven dentro de portionsJSON → extras.finance
// (misma ruta que getRecordFinance en App.jsx).
const finanzasDe = (record) => {
  if (record?.finance) return record.finance;
  return parsePortions(record)?.extras?.finance || null;
};

const extrasDe = (record) => parsePortions(record)?.extras || {};

const folioDe = (record) => {
  // Folio secuencial POR CUENTA (arreglo #6): se prefiere el número `folio`
  // guardado en el registro, con el mismo formato EX-0000 que muestra la
  // pantalla, para que la exportación siempre concuerde con la app.
  const folio = parseInt(record?.folio, 10);
  if (Number.isFinite(folio) && folio > 0) return `EX-${String(folio).padStart(4, '0')}`;
  const directo = campo(record, 'ID', 'registroId', 'id');
  if (directo) return directo;
  const num = String(record?.dbId ?? '').replace(/\D/g, '');
  return num ? `EX-${num.padStart(4, '0')}` : '';
};

// Mes de la consulta en formato aaaa-mm: primero la fecha ISO inmutable
// (arreglo #3) y, en registros viejos, la fecha en texto (dd/mm/aaaa o ISO).
// Ronda 3 (#10): el texto heredado se desambigua con la MISMA regla
// conservadora que parseRecordDate en App.jsx — antes este código tomaba
// SIEMPRE la segunda parte como mes, así que un texto en-US como
// «12/24/2026» producía el mes imposible «2026-24» en el Resumen. Ahora:
// si una parte no puede ser mes, esa es el día; si ambas pueden, se
// asume día/mes (es-MX) salvo evidencia contraria en el propio registro
// (su fecha de creación, creadoEn/created_at, coincide solo con la
// lectura mes/día); y si el mes resultante no es 1-12, es «Sin fecha».
const mesDe = (record) => {
  const iso = campo(record, 'fechaISO', 'FechaISO');
  const mIso = String(iso || '').match(/^(\d{4})-(\d{2})/);
  if (mIso) return `${mIso[1]}-${mIso[2]}`;
  const texto = String(campo(record, 'fecha', 'Fecha') || '');
  const mLat = texto.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (mLat) {
    const a = Number(mLat[1]);
    const b = Number(mLat[2]);
    const anio = mLat[3];
    let mes = null;
    if (a > 12 && b >= 1 && b <= 12) mes = b; // a es el día
    else if (b > 12 && a >= 1 && a <= 12) mes = a; // b es el día
    else if (a >= 1 && a <= 12 && b >= 1 && b <= 12) {
      mes = b; // ambiguo: día/mes (es-MX)…
      const ref = String(campo(record, 'creadoEn', 'dbCreatedAt', 'created_at') || '');
      const mRef = ref.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (mRef && mRef[1] === anio) {
        const mesRef = Number(mRef[2]);
        const diaRef = Number(mRef[3]);
        // …salvo que la fecha de creación coincida SOLO con mes/día.
        if (mesRef === a && diaRef === b && !(mesRef === b && diaRef === a)) mes = a;
      }
    }
    if (mes !== null && mes >= 1 && mes <= 12) return `${anio}-${String(mes).padStart(2, '0')}`;
    return 'Sin fecha';
  }
  const mIso2 = texto.match(/(\d{4})-(\d{2})/);
  if (mIso2) return `${mIso2[1]}-${mIso2[2]}`;
  return 'Sin fecha';
};

// ------------------------------------------------------------
// Hoja «Resumen»: totales por estado de pago y por mes, para
// conciliar el mes en un minuto sin revisar fila por fila.
// «Monto cobrado» suma SOLO lo «Pagado» (misma regla que el
// tablero de Ingresos del Mes); «Monto total» suma todo monto
// capturado, cobrado o no.
// ------------------------------------------------------------
export function construirResumenPacientes(pacientes) {
  const lista = pacientes || [];
  const porEstado = new Map();
  const porMes = new Map();
  const acum = (mapa, clave) => {
    if (!mapa.has(clave)) mapa.set(clave, { registros: 0, cobrado: 0, total: 0 });
    return mapa.get(clave);
  };
  for (const p of lista) {
    const fin = finanzasDe(p) || {};
    const monto = parseFloat(fin.monto);
    const montoValido = Number.isNaN(monto) ? 0 : monto;
    const estado = String(fin.estado || '').trim() || 'Sin dato';
    const esPagado = estado.toLowerCase() === 'pagado';
    const e = acum(porEstado, estado);
    e.registros += 1; e.total += montoValido; if (esPagado) e.cobrado += montoValido;
    const m = acum(porMes, mesDe(p));
    m.registros += 1; m.total += montoValido; if (esPagado) m.cobrado += montoValido;
  }
  const redondea = (n) => Math.round(n * 100) / 100;
  const filas = [
    ['Resumen de registros de pacientes'],
    ['Total de registros', lista.length],
    [],
    ['Totales por estado de pago'],
    ['Estado de pago', 'Registros', 'Monto cobrado', 'Monto total'],
    ...[...porEstado.entries()].map(([estado, v]) => [estado, v.registros, redondea(v.cobrado), redondea(v.total)]),
    [],
    ['Totales por mes'],
    ['Mes', 'Registros', 'Monto cobrado (solo Pagado)', 'Monto total'],
    ...[...porMes.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([mes, v]) => [mes, v.registros, redondea(v.cobrado), redondea(v.total)]),
  ];
  return filas;
}

// ------------------------------------------------------------
// Hoja de cálculo: una fila por paciente, columnas legibles.
// La foto (base64) NO se incluye: haría la hoja inmanejable.
// ------------------------------------------------------------
export function construirFilasPacientes(pacientes) {
  return (pacientes || []).map((p) => {
    const fin = finanzasDe(p) || {};
    const extras = extrasDe(p);
    const labs = extras.labs || {};
    const monto = parseFloat(fin.monto);
    return {
      'Folio': folioDe(p),
      'Fecha': campo(p, 'fecha', 'Fecha'),
      'Nombre': campo(p, 'nombre', 'Nombre', 'Name'),
      'Edad': campo(p, 'edad', 'Edad'),
      'Género': campo(p, 'genero', 'Genero', 'Género'),
      'Peso (kg)': campo(p, 'peso', 'Peso'),
      'Talla (cm)': campo(p, 'talla', 'Talla'),
      'Motivo de consulta': campo(p, 'motivoConsulta', 'Motivo', 'Motivo de Consulta'),
      'Suplementos': campo(p, 'suplementos', 'Suplementos'),
      // Ronda 2 (N1): un null guardado a propósito significa «sin
      // capturar» (antes un registro incompleto exportaba un 0.0 falso).
      '% Grasa corporal': p?.porcentajeGrasa === null ? 'Sin capturar' : campo(p, 'porcentajeGrasa'),
      'GET objetivo (kcal)': p?.getObjetivo === null ? 'Sin capturar' : campo(p, 'getObjetivo'),
      'Pliegue tricipital (mm)': campo(p, 'pliegueTri', 'PliegueTri'),
      'Pliegue bicipital (mm)': campo(p, 'pliegueBici', 'PliegueBici'),
      'Pliegue subescapular (mm)': campo(p, 'pliegueSub', 'PliegueSub'),
      'Pliegue suprailíaco (mm)': campo(p, 'pliegueSupra', 'PliegueSupra'),
      'Pliegue supraespinal (mm)': campo(p, 'pliegueSupraespinal'),
      'Pliegue abdominal (mm)': campo(p, 'pliegueAbdominal'),
      'Pliegue muslo (mm)': campo(p, 'pliegueMuslo'),
      'Pliegue pantorrilla (mm)': campo(p, 'plieguePantorrilla'),
      'Circ. brazo (cm)': campo(p, 'circBrazo', 'CircBrazo'),
      'Circ. brazo flexionado (cm)': campo(p, 'circBrazoFlex'),
      'Circ. cintura (cm)': campo(p, 'circCintura', 'CircCintura'),
      'Circ. cadera (cm)': campo(p, 'circCadera'),
      'Circ. pantorrilla (cm)': campo(p, 'circPantorrilla'),
      'Diám. muñeca (cm)': campo(p, 'diamMuneca', 'DiamMuneca'),
      'Diám. húmero (cm)': campo(p, 'diamHumero'),
      'Diám. fémur (cm)': campo(p, 'diamFemur', 'DiamFemur'),
      'Teléfono': [extras.countryCode, extras.phone].filter(Boolean).join(' ') || campo(p, 'telefono', 'Telefono'),
      'Próxima cita': extras.agendaDate || '',
      'Lab. glucosa': labs.glucosa ?? '',
      'Lab. colesterol': labs.colesterol ?? '',
      'Lab. triglicéridos': labs.trigliceridos ?? '',
      'Monto consulta': Number.isNaN(monto) ? (fin.monto ?? '') : monto,
      'Método de pago': fin.metodo ?? '',
      'Estado de pago': fin.estado ?? '',
      'Notas de pago': fin.notas ?? '',
      'Menú': campo(p, 'menuText', 'MenuA'),
      'Notas': campo(p, 'notesText', 'Notas'),
      'Lista de compras': campo(p, 'groceryListText'),
    };
  });
}

// ------------------------------------------------------------
// XML: un elemento <paciente> por registro con el contenido
// COMPLETO de sus datos (incluye portionsJSON y la foto tal
// cual están guardados), con escapado correcto.
// ------------------------------------------------------------
const NOMBRE_TAG_VALIDO = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

function nodoXml(clave, valor, nivel) {
  const pad = '  '.repeat(nivel);
  const esValido = NOMBRE_TAG_VALIDO.test(clave);
  const tag = esValido ? clave : 'campo';
  const attr = esValido ? '' : ` nombre="${escaparXml(clave)}"`;
  if (Array.isArray(valor)) {
    if (valor.length === 0) return `${pad}<${tag}${attr}/>`;
    const hijos = valor.map((item) => nodoXml('item', item, nivel + 1)).join('\n');
    return `${pad}<${tag}${attr}>\n${hijos}\n${pad}</${tag}>`;
  }
  if (valor && typeof valor === 'object') {
    const entradas = Object.entries(valor);
    if (entradas.length === 0) return `${pad}<${tag}${attr}/>`;
    const hijos = entradas.map(([k, v]) => nodoXml(k, v, nivel + 1)).join('\n');
    return `${pad}<${tag}${attr}>\n${hijos}\n${pad}</${tag}>`;
  }
  if (valor === '' || valor === null || valor === undefined) return `${pad}<${tag}${attr}/>`;
  return `${pad}<${tag}${attr}>${escaparXml(valor)}</${tag}>`;
}

export function construirXmlPacientes(pacientes, correoCuenta = '', opciones = {}) {
  const incluirFoto = opciones.incluirFoto !== false;
  const lista = pacientes || [];
  const fecha = new Date().toISOString();
  const encabezado = `<?xml version="1.0" encoding="UTF-8"?>\n<exportacionNutriHealth version="1" fechaExportacion="${escaparXml(fecha)}" cuenta="${escaparXml(correoCuenta)}" totalRegistros="${lista.length}">`;
  const cuerpo = lista.map((p) => {
    const { dbId, ...datosCrudos } = p || {};
    // XML ligero: sin la foto en base64 el archivo pesa una fracción y
    // sirve igual para migrar o respaldar los datos clínicos.
    const datos = incluirFoto
      ? datosCrudos
      : Object.fromEntries(Object.entries(datosCrudos).filter(([k]) => !/^foto/i.test(k)));
    const hijos = Object.entries(datos).map(([k, v]) => nodoXml(k, v, 2)).join('\n');
    const attrId = dbId !== undefined && dbId !== null ? ` dbId="${escaparXml(dbId)}"` : '';
    return hijos
      ? `  <paciente${attrId}>\n${hijos}\n  </paciente>`
      : `  <paciente${attrId}/>`;
  }).join('\n');
  return `${encabezado}\n${cuerpo}\n</exportacionNutriHealth>\n`;
}

// Descarga un contenido (texto o Blob) como archivo local.
export function descargarArchivo(contenido, nombreArchivo, tipoMime) {
  const blob = contenido instanceof Blob
    ? contenido
    : new Blob([contenido], { type: tipoMime || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
