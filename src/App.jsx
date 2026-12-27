import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  User, Key, CheckCircle, Mail, Activity, Calculator, PieChart, Utensils, Save, Menu, ChevronRight, ChevronLeft,
  UserCircle2, ArrowRight, PlusCircle, ShieldQuestion, X, Zap, BookOpen, Loader2, Printer, Download, FileText, Maximize, Minimize, Lock,
  Database, ExternalLink, Settings, UserSearch, Search, Edit, Camera, Trash2, Upload, RefreshCcw, RefreshCw, Eye, EyeOff, MapPin, LineChart, LogOut,
  FileSpreadsheet, FileCode,
  TestTube, MessageCircle, Clock, CalendarDays, Calendar, Dumbbell, ChevronDown, ChevronUp, DollarSign, ShoppingCart, Hash, BarChart, ShoppingBag,
  Scan, Tag, Bookmark, FolderOpen, PanelRightOpen, PanelRightClose, Sparkles, WifiOff, Wifi, FlaskConical,
  Home, Moon, Wallet, Ban, Sprout, PiggyBank, Timer, Wheat, AlertTriangle, CloudUpload, Hourglass, Check,
  ClipboardList
} from 'lucide-react';

// Cliente del motor de IA de Google (Gemini)
import { GoogleGenerativeAI } from "@google/generative-ai";

// Generador de PDF del documento del paciente (html2canvas + jsPDF)
import html2pdf from 'html2pdf.js';

import { useTranslation } from 'react-i18next';
import i18n from './i18n';
import { SOPORTE_EMAIL, SOPORTE_MAILTO, SOPORTE_PLAZO_TEXTO } from './soporte';

// Cliente de Supabase: la URL y la llave anónima llegan por variables
// de entorno (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseKey);

// Portada pública (landing) para visitantes sin sesión
import Landing from './Landing.jsx';
import { GoogleFormsView, GoogleFormsPacienteTool } from './GoogleFormsView.jsx';

// Exportador de registros de pacientes (hoja de cálculo / XML), descarga local
import { construirFilasPacientes, construirResumenPacientes, construirXmlPacientes, descargarArchivo } from './exportarPacientes.js';

// CEREBRO DE IA ADAPTABLE PRO (EDICIÓN LANZAMIENTO) 
const geminiApiKey = import.meta.env.VITE_GEMINI_API_KEY;

const modelIA = {
  generateContent: async (request) => {
    // 1. Extraemos el texto de la solicitud
    let systemInstruction = "";
    let userPrompt = "";

    if (typeof request === 'string') {
      userPrompt = request;
    } else {
      systemInstruction = request.systemInstruction?.parts?.[0]?.text || "";
      userPrompt = request.contents?.[0]?.parts?.[0]?.text || "";
    }
    
    const fullPrompt = systemInstruction 
      ? `[CONTEXTO CLÍNICO ESTRICTO]: ${systemInstruction}\n\n[SOLICITUD DEL NUTRIÓLOGO]: ${userPrompt}` 
      : userPrompt;

    // 2. Conexión DIRECTA a Google usando el modelo vigente
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`;

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: fullPrompt }] }]
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error?.message || "Error desconocido en la API de Google");
      }

      const data = await response.json();
      const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text || "";

      // 3. Devolvemos el objeto con la misma estructura que espera React para no romper tus funciones
      return {
        response: {
          text: () => aiText
        }
      };

    } catch (error) {
      console.error("Fallo total de IA (Fetch):", error.message);
      
      // PLAN B INTEGRADO: Intento de rescate con el modelo Pro genérico
      try {
        const backupUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${geminiApiKey}`;
        const backupResponse = await fetch(backupUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: fullPrompt }] }]
          })
        });
        
        if (!backupResponse.ok) throw new Error("Fallo en Plan B");
        const backupData = await backupResponse.json();
        const backupText = backupData.candidates?.[0]?.content?.parts?.[0]?.text || "";
        
        return {
          response: {
            text: () => backupText
          }
        };
      } catch (innerError) {
        console.error("Fallo crítico final:", innerError.message);
        throw innerError;
      }
    }
  }
};

// --- BASE DE DATOS DE EQUIVALENTES (SMAE) ---
const SMAE = {
  verduras: { nombre: 'Verduras', energia: 25, prot: 2, lip: 0, hc: 4 },
  frutas: { nombre: 'Frutas', energia: 60, prot: 0, lip: 0, hc: 15 },
  cereales_sg: { nombre: 'Cereales s/grasa', energia: 70, prot: 2, lip: 0, hc: 15 },
  cereales_cg: { nombre: 'Cereales c/grasa', energia: 115, prot: 2, lip: 5, hc: 15 },
  leguminosas: { nombre: 'Leguminosas', energia: 120, prot: 8, lip: 1, hc: 20 },
  aoa_mbg: { nombre: 'AOA Muy bajo aporte grasa', energia: 40, prot: 7, lip: 1, hc: 0 },
  aoa_bg: { nombre: 'AOA Bajo aporte grasa', energia: 55, prot: 7, lip: 3, hc: 0 },
  aoa_mg: { nombre: 'AOA Moderado aporte grasa', energia: 75, prot: 7, lip: 5, hc: 0 },
  aoa_ag: { nombre: 'AOA Alto aporte grasa', energia: 100, prot: 7, lip: 8, hc: 0 },
  leche_des: { nombre: 'Leche Descremada', energia: 95, prot: 9, lip: 2, hc: 12 },
  leche_semi: { nombre: 'Leche Semidescremada', energia: 110, prot: 9, lip: 4, hc: 12 },
  leche_entera: { nombre: 'Leche Entera', energia: 150, prot: 9, lip: 8, hc: 12 },
  leche_azucar: { nombre: 'Leche c/Azúcar', energia: 200, prot: 8, lip: 5, hc: 30 },
  aceites_sp: { nombre: 'Aceites y grasas s/proteína', energia: 45, prot: 0, lip: 5, hc: 0 },
  aceites_cp: { nombre: 'Aceites y grasas c/proteína', energia: 70, prot: 3, lip: 5, hc: 3 },
  azucares_sg: { nombre: 'Azúcares s/grasa', energia: 40, prot: 0, lip: 0, hc: 10 },
  azucares_cg: { nombre: 'Azúcares c/grasa', energia: 85, prot: 0, lip: 5, hc: 10 },
  // Ronda 15 (punto 4): la tabla canónica SMAE (4ª ed.) trae 19 grupos
  // y a la app le faltaban los dos últimos: «Bebidas alcohólicas»
  // (140 kcal, 0/0/20) — sin él no había equivalente honesto para
  // registrar el consumo de alcohol de un paciente — y «Alimentos
  // libres de energía» (0/0/0/0, sin efecto numérico). Los 17 grupos
  // de arriba quedan EXACTOS, sin tocar.
  bebidas_alcoholicas: { nombre: 'Bebidas alcohólicas', energia: 140, prot: 0, lip: 0, hc: 20 },
  libres_energia: { nombre: 'Alimentos libres de energía', energia: 0, prot: 0, lip: 0, hc: 0 },
};

// URLS POR DEFECTO PARA GOOGLE SHEETS Y APPS SCRIPT
const DEFAULT_SCRIPT_URL = "";
const DEFAULT_SHEETS_URL = "";

// --- CONFIGURACIÓN DE LA MARCA DE AGUA (AUDITADA A BASE64 PARA EVITAR FALLOS CORS) ---
const WATERMARK_BASE64 = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

// --- CUESTIONARIO CLÍNICO POR DEFECTO ---
const DEFAULT_MEDICAL_HISTORY = [
  { category: 'Antecedentes', id: 'ht', label: 'Hipertensión Arterial', siNo: '', obs: '' },
  { category: 'Antecedentes', id: 'diab', label: 'Diabetes', siNo: '', obs: '' },
  { category: 'Antecedentes', id: 'asma', label: 'Asma / Problemas Respiratorios', siNo: '', obs: '' },
  { category: 'Antecedentes', id: 'alerg', label: 'Alergias', siNo: '', obs: '' },
  { category: 'Antecedentes', id: 'cirx', label: 'Cirugías previas', siNo: '', obs: '' },
  { category: 'Antecedentes', id: 'otra_ant', label: 'OTRA CONDICIÓN', siNo: '', obs: '' },
  { category: 'Hábitos', id: 'fuma', label: '¿Fuma?', siNo: '', obs: '' },
  { category: 'Hábitos', id: 'alco', label: '¿Consume alcohol?', siNo: '', obs: '' },
  { category: 'Hábitos', id: 'ejer', label: '¿Hace ejercicio?', siNo: '', obs: '' },
  { category: 'Hábitos', id: 'otro_hab', label: 'OTRO HÁBITO', siNo: '', obs: '' },
  { category: 'Familiares', id: 'fam_dh', label: 'Diabetes o Hipertensión en familia', siNo: '', obs: '' },
  { category: 'Familiares', id: 'fam_can', label: 'Cáncer en la familia', siNo: '', obs: '' },
  { category: 'Familiares', id: 'otro_fam', label: 'OTRO ANTECEDENTE FAMILIAR', siNo: '', obs: '' }
];

// --- MARCAS COMERCIALES COMUNES (FASE 4) ---
const COMMON_BRANDS = [
  "Salmas Sanissimo", "Pan Bimbo Cero Cero", "Yoplait Griego Sin Azúcar",
  "Tostadas Charras Horneadas", "Queso Panela Lala Light", "Atún Dolores en Agua",
  "Leche Lala 100 Sin Lactosa", "Tortillas Susalia"
];

// --- ETIQUETAS RÁPIDAS PARA LA IA ---
const QUICK_PROMPTS = [
  { icon: Ban, label: 'Sin Lácteos', claveL: 'qp_sin_lacteos', text: 'Dieta libre de lácteos y derivados.' },
  { icon: Sprout, label: 'Vegano', claveL: 'qp_vegano', text: 'Dieta estrictamente vegana, sin productos de origen animal.' },
  { icon: PiggyBank, label: 'Económico', claveL: 'qp_economico', text: 'Priorizar ingredientes económicos y fáciles de conseguir.' },
  { icon: Timer, label: 'Rápido', claveL: 'qp_rapido', text: 'Comidas rápidas de preparar (menos de 15 minutos).' },
  { icon: Wheat, label: 'Sin Gluten', claveL: 'qp_sin_gluten', text: 'Dieta libre de gluten, apta para celíacos.' }
];

// --- OPCIONES DEL MENÚ LATERAL ---
// Ronda 4 (punto 4): «Inicio» es la primera pantalla al entrar — resumen
// del día, citas de hoy, buscador y paciente nuevo — en vez de caer
// directo en el formulario completo del expediente.
const navItems = [
  { id: 'inicio', label: 'Inicio', icon: Home },
  { id: 'historia', label: 'Historia Clínica', icon: User },
  { id: 'antropo', label: 'Antropometría', icon: Activity },
  { id: 'get', label: 'Cálculo de Energía', icon: Calculator },
  { id: 'cuadro', label: 'Cuadro Dietosintético', icon: PieChart },
  { id: 'distribucion', label: 'Distribución de Menú', icon: Utensils },
  { id: 'menu', label: 'Menú y Notas', icon: FileText },
];

// ============================================================================
// FUNCIONES Y COMPONENTES INYECTADOS (FASES 1 - 5)
// ============================================================================

// Ronda 5 (punto 1): DENSIDAD DURNIN-WOMERSLEY POR GRUPO DE EDAD.
// Tabla canónica completa (Durnin & Womersley, 1974): densidad =
// c − m × log10(suma de los 4 pliegues: tricipital + subescapular +
// suprailíaco + bicipital). Antes la app usaba SOLO los coeficientes
// de 17–19 años para todas las edades: en un hombre de 45 años eso
// subestimaba el % de grasa en ~6.1 puntos (24.5 % contra 30.6 %
// ajustado por edad) y en una mujer de 35 en ~2.0 puntos.
// Grupos: [17–19, 20–29, 30–39, 40–49, 50+].
// Ronda 15 (punto 1): la tabla canónica de 1974 trae además una fila
// propia para MENORES DE 17 años (M: 1.1533/0.0643; F: 1.1369/0.0598)
// que la app no tenía: todo menor de 20 caía en la banda 17–19 y su
// % de grasa salía bajo de más (varón de 16, Σ37 mm: 15.57 % contra
// 20.32 % canónico). La fila «<17» va PRIMERA en cada arreglo y las
// demás bandas quedan intactas, en el mismo orden de siempre.
const TABLA_DURNIN_WOMERSLEY = {
  Masculino: [[1.1533, 0.0643], [1.1620, 0.0630], [1.1631, 0.0632], [1.1422, 0.0544], [1.1620, 0.0700], [1.1715, 0.0779]],
  Femenino: [[1.1369, 0.0598], [1.1549, 0.0678], [1.1599, 0.0717], [1.1423, 0.0632], [1.1333, 0.0612], [1.1339, 0.0645]]
};
const grupoEdadDW = (edad) => {
  const e = parseFloat(edad);
  // Sin edad válida no hay grupo que elegir: se usa el de 20–29 SOLO
  // como respaldo interno de esta función — desde la ronda 15 la
  // composición sin edad NO se presenta ni se guarda como resultado
  // (ver `valida` en bodyComp): la edad es un insumo obligatorio.
  if (!Number.isFinite(e) || e <= 0) return 2;
  if (e < 17) return 0;
  if (e < 20) return 1;
  if (e < 30) return 2;
  if (e < 40) return 3;
  if (e < 50) return 4;
  return 5;
};
export const densidadDurninWomersley = (genero, edad, sumaPliegues) => {
  const tabla = genero === 'Masculino' ? TABLA_DURNIN_WOMERSLEY.Masculino : TABLA_DURNIN_WOMERSLEY.Femenino;
  const [c, m] = tabla[grupoEdadDW(edad)];
  return c - (m * Math.log10(sumaPliegues || 1));
};

// Ronda 17 (punto 1): CLASIFICACIÓN DEL IMC SEGÚN LA EDAD — IMC-PARA-LA-EDAD
// OMS 2007 PARA 5–19 AÑOS. Hasta esta ronda el documento clasificaba el IMC
// de TODOS los pacientes con los cortes de adulto (< 18.5 Bajo Peso, < 25
// Normal, < 30 Sobrepeso, resto Obesidad), también el de los menores, para
// quienes la referencia vigente no es un corte fijo sino el IMC-para-la-edad
// de la OMS (referencia de crecimiento 2007: de Onis et al., Bull World
// Health Organ 2007;85:660-667): puntuación z por el método LMS con los
// parámetros oficiales por sexo y mes de edad (61–228 meses).
//   z = ((IMC/M)^L − 1) / (L·S), con el ajuste de la OMS cuando |z| > 3
//   (pasado ese punto la distancia entre las líneas de ±2 y ±3 DE se
//   mantiene fija, como hace AnthroPlus).
// Categorías de esa referencia: z < −2 Delgadez · −2 ≤ z ≤ +1 Normal ·
// +1 < z ≤ +2 Sobrepeso · z > +2 Obesidad. A los 19 años el +1 DE pasa por
// un IMC de 25.4 (niños) y 25.0 (niñas), pegado al corte de adulto: pasar a
// los cortes de adulto a los 20 años es la transición que la propia OMS
// dibuja. La tabla de abajo transcribe los parámetros L, M, S por mes de
// los archivos oficiales de tablas expandidas de la OMS
// «bmi-boys-z-who-2007-exp.xlsx» y «bmi-girls-z-who-2007-exp.xlsx»
// (who.int — Growth reference data for 5 to 19 years, BMI-for-age),
// verificada contra las columnas de cortes (SD) de esos mismos archivos:
// alimentando el IMC de cada corte se reproduce su z con error ≤ 0.0006.
// La app captura la edad en AÑOS cumplidos, así que se consulta el mes
// edad×12 (los 5 años usan el mes 61, primer mes de la tabla; los 19, el
// 228, el último). Sin edad capturada no se clasifica; de 5 a 19 años sin
// sexo tampoco (la referencia es por sexo); y a los menores de 5 no se les
// aplica el rótulo de adulto — su referencia (estándares OMS 2006) no está
// cargada en la app —: el documento muestra el valor sin clasificar, con
// su nota, con el mismo trato honesto de los datos sin capturar.
const TABLA_LMS_IMC_EDAD_OMS2007 = {
  Masculino: [
    [-0.7387,15.2641,0.08390],[-0.7621,15.2616,0.08414],[-0.7856,15.2604,0.08439],[-0.8089,15.2605,0.08464],
    [-0.8322,15.2619,0.08490],[-0.8554,15.2645,0.08516],[-0.8785,15.2684,0.08543],[-0.9015,15.2737,0.08570],
    [-0.9243,15.2801,0.08597],[-0.9471,15.2877,0.08625],[-0.9697,15.2965,0.08653],[-0.9921,15.3062,0.08682],
    [-1.0144,15.3169,0.08711],[-1.0365,15.3285,0.08741],[-1.0584,15.3408,0.08771],[-1.0801,15.3540,0.08802],
    [-1.1017,15.3679,0.08833],[-1.1230,15.3825,0.08865],[-1.1441,15.3978,0.08898],[-1.1649,15.4137,0.08931],
    [-1.1856,15.4302,0.08964],[-1.2060,15.4473,0.08998],[-1.2261,15.4650,0.09033],[-1.2460,15.4832,0.09068],
    [-1.2656,15.5019,0.09103],[-1.2849,15.5210,0.09139],[-1.3040,15.5407,0.09176],[-1.3228,15.5608,0.09213],
    [-1.3414,15.5814,0.09251],[-1.3596,15.6023,0.09289],[-1.3776,15.6237,0.09327],[-1.3953,15.6455,0.09366],
    [-1.4126,15.6677,0.09406],[-1.4297,15.6903,0.09445],[-1.4464,15.7133,0.09486],[-1.4629,15.7368,0.09526],
    [-1.4790,15.7606,0.09567],[-1.4947,15.7848,0.09609],[-1.5101,15.8094,0.09651],[-1.5252,15.8344,0.09693],
    [-1.5399,15.8597,0.09735],[-1.5542,15.8855,0.09778],[-1.5681,15.9116,0.09821],[-1.5817,15.9381,0.09864],
    [-1.5948,15.9651,0.09907],[-1.6076,15.9925,0.09951],[-1.6199,16.0205,0.09994],[-1.6318,16.0490,0.10038],
    [-1.6433,16.0781,0.10082],[-1.6544,16.1078,0.10126],[-1.6651,16.1381,0.10170],[-1.6753,16.1692,0.10214],
    [-1.6851,16.2009,0.10259],[-1.6944,16.2333,0.10303],[-1.7032,16.2665,0.10347],[-1.7116,16.3004,0.10391],
    [-1.7196,16.3351,0.10435],[-1.7271,16.3704,0.10478],[-1.7341,16.4065,0.10522],[-1.7407,16.4433,0.10566],
    [-1.7468,16.4807,0.10609],[-1.7525,16.5189,0.10652],[-1.7578,16.5578,0.10695],[-1.7626,16.5974,0.10738],
    [-1.7670,16.6376,0.10780],[-1.7710,16.6786,0.10823],[-1.7745,16.7203,0.10865],[-1.7777,16.7628,0.10906],
    [-1.7804,16.8059,0.10948],[-1.7828,16.8497,0.10989],[-1.7847,16.8941,0.11030],[-1.7862,16.9392,0.11070],
    [-1.7873,16.9850,0.11110],[-1.7881,17.0314,0.11150],[-1.7884,17.0784,0.11189],[-1.7884,17.1262,0.11228],
    [-1.7880,17.1746,0.11266],[-1.7873,17.2236,0.11304],[-1.7861,17.2734,0.11342],[-1.7846,17.3240,0.11379],
    [-1.7828,17.3752,0.11415],[-1.7806,17.4272,0.11451],[-1.7780,17.4799,0.11487],[-1.7751,17.5334,0.11522],
    [-1.7719,17.5877,0.11556],[-1.7684,17.6427,0.11590],[-1.7645,17.6985,0.11623],[-1.7604,17.7551,0.11656],
    [-1.7559,17.8124,0.11688],[-1.7511,17.8704,0.11720],[-1.7461,17.9292,0.11751],[-1.7408,17.9887,0.11781],
    [-1.7352,18.0488,0.11811],[-1.7293,18.1096,0.11841],[-1.7232,18.1710,0.11869],[-1.7168,18.2330,0.11898],
    [-1.7102,18.2955,0.11925],[-1.7033,18.3586,0.11952],[-1.6962,18.4221,0.11979],[-1.6888,18.4860,0.12005],
    [-1.6811,18.5502,0.12030],[-1.6732,18.6148,0.12055],[-1.6651,18.6795,0.12079],[-1.6568,18.7445,0.12102],
    [-1.6482,18.8095,0.12125],[-1.6394,18.8746,0.12148],[-1.6304,18.9398,0.12170],[-1.6211,19.0050,0.12191],
    [-1.6116,19.0701,0.12212],[-1.6020,19.1351,0.12233],[-1.5921,19.2000,0.12253],[-1.5821,19.2648,0.12272],
    [-1.5719,19.3294,0.12291],[-1.5615,19.3937,0.12310],[-1.5510,19.4578,0.12328],[-1.5403,19.5217,0.12346],
    [-1.5294,19.5853,0.12363],[-1.5185,19.6486,0.12380],[-1.5074,19.7117,0.12396],[-1.4961,19.7744,0.12412],
    [-1.4848,19.8367,0.12428],[-1.4733,19.8987,0.12443],[-1.4617,19.9603,0.12458],[-1.4500,20.0215,0.12473],
    [-1.4382,20.0823,0.12487],[-1.4263,20.1427,0.12501],[-1.4143,20.2026,0.12514],[-1.4022,20.2621,0.12528],
    [-1.3900,20.3211,0.12541],[-1.3777,20.3796,0.12554],[-1.3653,20.4376,0.12567],[-1.3529,20.4951,0.12579],
    [-1.3403,20.5521,0.12591],[-1.3277,20.6085,0.12603],[-1.3149,20.6644,0.12615],[-1.3021,20.7197,0.12627],
    [-1.2892,20.7745,0.12638],[-1.2762,20.8287,0.12650],[-1.2631,20.8824,0.12661],[-1.2499,20.9355,0.12672],
    [-1.2366,20.9881,0.12683],[-1.2233,21.0400,0.12694],[-1.2098,21.0914,0.12704],[-1.1962,21.1423,0.12715],
    [-1.1826,21.1925,0.12726],[-1.1688,21.2423,0.12736],[-1.1550,21.2914,0.12746],[-1.1410,21.3400,0.12756],
    [-1.1270,21.3880,0.12767],[-1.1129,21.4354,0.12777],[-1.0986,21.4822,0.12787],[-1.0843,21.5285,0.12797],
    [-1.0699,21.5742,0.12807],[-1.0553,21.6193,0.12816],[-1.0407,21.6638,0.12826],[-1.0260,21.7077,0.12836],
    [-1.0112,21.7510,0.12845],[-0.9962,21.7937,0.12855],[-0.9812,21.8358,0.12864],[-0.9661,21.8773,0.12874],
    [-0.9509,21.9182,0.12883],[-0.9356,21.9585,0.12893],[-0.9202,21.9982,0.12902],[-0.9048,22.0374,0.12911],
    [-0.8892,22.0760,0.12920],[-0.8735,22.1140,0.12930],[-0.8578,22.1514,0.12939],[-0.8419,22.1883,0.12948],
  ],
  Femenino: [
    [-0.8886,15.2441,0.09692],[-0.9068,15.2434,0.09738],[-0.9248,15.2433,0.09783],[-0.9427,15.2438,0.09829],
    [-0.9605,15.2448,0.09875],[-0.9780,15.2464,0.09920],[-0.9954,15.2487,0.09966],[-1.0126,15.2516,0.10012],
    [-1.0296,15.2551,0.10058],[-1.0464,15.2592,0.10104],[-1.0630,15.2641,0.10149],[-1.0794,15.2697,0.10195],
    [-1.0956,15.2760,0.10241],[-1.1115,15.2831,0.10287],[-1.1272,15.2911,0.10333],[-1.1427,15.2998,0.10379],
    [-1.1579,15.3095,0.10425],[-1.1728,15.3200,0.10471],[-1.1875,15.3314,0.10517],[-1.2019,15.3439,0.10562],
    [-1.2160,15.3572,0.10608],[-1.2298,15.3717,0.10654],[-1.2433,15.3871,0.10700],[-1.2565,15.4036,0.10746],
    [-1.2693,15.4211,0.10792],[-1.2819,15.4397,0.10837],[-1.2941,15.4593,0.10883],[-1.3060,15.4798,0.10929],
    [-1.3175,15.5014,0.10974],[-1.3287,15.5240,0.11020],[-1.3395,15.5476,0.11065],[-1.3499,15.5723,0.11110],
    [-1.3600,15.5979,0.11156],[-1.3697,15.6246,0.11201],[-1.3790,15.6523,0.11246],[-1.3880,15.6810,0.11291],
    [-1.3966,15.7107,0.11335],[-1.4047,15.7415,0.11380],[-1.4125,15.7732,0.11424],[-1.4199,15.8058,0.11469],
    [-1.4270,15.8394,0.11513],[-1.4336,15.8738,0.11557],[-1.4398,15.9090,0.11601],[-1.4456,15.9451,0.11644],
    [-1.4511,15.9818,0.11688],[-1.4561,16.0194,0.11731],[-1.4607,16.0575,0.11774],[-1.4650,16.0964,0.11816],
    [-1.4688,16.1358,0.11859],[-1.4723,16.1759,0.11901],[-1.4753,16.2166,0.11943],[-1.4780,16.2580,0.11985],
    [-1.4803,16.2999,0.12026],[-1.4823,16.3425,0.12067],[-1.4838,16.3858,0.12108],[-1.4850,16.4298,0.12148],
    [-1.4859,16.4746,0.12188],[-1.4864,16.5200,0.12228],[-1.4866,16.5663,0.12268],[-1.4864,16.6133,0.12307],
    [-1.4859,16.6612,0.12346],[-1.4851,16.7100,0.12384],[-1.4839,16.7595,0.12422],[-1.4825,16.8100,0.12460],
    [-1.4807,16.8614,0.12497],[-1.4787,16.9136,0.12534],[-1.4763,16.9667,0.12571],[-1.4737,17.0208,0.12607],
    [-1.4708,17.0757,0.12643],[-1.4677,17.1316,0.12678],[-1.4642,17.1883,0.12713],[-1.4606,17.2459,0.12748],
    [-1.4567,17.3044,0.12782],[-1.4526,17.3637,0.12816],[-1.4482,17.4238,0.12849],[-1.4436,17.4847,0.12882],
    [-1.4389,17.5464,0.12914],[-1.4339,17.6088,0.12946],[-1.4288,17.6719,0.12978],[-1.4235,17.7357,0.13009],
    [-1.4180,17.8001,0.13040],[-1.4123,17.8651,0.13070],[-1.4065,17.9306,0.13099],[-1.4006,17.9966,0.13129],
    [-1.3945,18.0630,0.13158],[-1.3883,18.1297,0.13186],[-1.3819,18.1967,0.13214],[-1.3755,18.2639,0.13241],
    [-1.3689,18.3312,0.13268],[-1.3621,18.3986,0.13295],[-1.3553,18.4660,0.13321],[-1.3483,18.5333,0.13347],
    [-1.3413,18.6006,0.13372],[-1.3341,18.6677,0.13397],[-1.3269,18.7346,0.13421],[-1.3195,18.8012,0.13445],
    [-1.3121,18.8675,0.13469],[-1.3046,18.9335,0.13492],[-1.2970,18.9991,0.13514],[-1.2894,19.0642,0.13537],
    [-1.2816,19.1289,0.13559],[-1.2739,19.1931,0.13580],[-1.2661,19.2567,0.13601],[-1.2583,19.3197,0.13622],
    [-1.2504,19.3820,0.13642],[-1.2425,19.4437,0.13662],[-1.2345,19.5045,0.13681],[-1.2266,19.5647,0.13700],
    [-1.2186,19.6240,0.13719],[-1.2107,19.6824,0.13738],[-1.2027,19.7400,0.13756],[-1.1947,19.7966,0.13774],
    [-1.1867,19.8523,0.13791],[-1.1788,19.9070,0.13808],[-1.1708,19.9607,0.13825],[-1.1629,20.0133,0.13841],
    [-1.1549,20.0648,0.13858],[-1.1470,20.1152,0.13873],[-1.1390,20.1644,0.13889],[-1.1311,20.2125,0.13904],
    [-1.1232,20.2595,0.13920],[-1.1153,20.3053,0.13934],[-1.1074,20.3499,0.13949],[-1.0996,20.3934,0.13963],
    [-1.0917,20.4357,0.13977],[-1.0838,20.4769,0.13991],[-1.0760,20.5170,0.14005],[-1.0681,20.5560,0.14018],
    [-1.0603,20.5938,0.14031],[-1.0525,20.6306,0.14044],[-1.0447,20.6663,0.14057],[-1.0368,20.7008,0.14070],
    [-1.0290,20.7344,0.14082],[-1.0212,20.7668,0.14094],[-1.0134,20.7982,0.14106],[-1.0055,20.8286,0.14118],
    [-0.9977,20.8580,0.14130],[-0.9898,20.8863,0.14142],[-0.9819,20.9137,0.14153],[-0.9740,20.9401,0.14164],
    [-0.9661,20.9656,0.14176],[-0.9582,20.9901,0.14187],[-0.9503,21.0138,0.14198],[-0.9423,21.0367,0.14208],
    [-0.9344,21.0587,0.14219],[-0.9264,21.0801,0.14230],[-0.9184,21.1007,0.14240],[-0.9104,21.1206,0.14250],
    [-0.9024,21.1399,0.14261],[-0.8944,21.1586,0.14271],[-0.8863,21.1768,0.14281],[-0.8783,21.1944,0.14291],
    [-0.8703,21.2116,0.14301],[-0.8623,21.2282,0.14311],[-0.8542,21.2444,0.14320],[-0.8462,21.2603,0.14330],
    [-0.8382,21.2757,0.14340],[-0.8301,21.2908,0.14349],[-0.8221,21.3055,0.14359],[-0.8140,21.3200,0.14368],
    [-0.8060,21.3341,0.14377],[-0.7980,21.3480,0.14386],[-0.7899,21.3617,0.14396],[-0.7819,21.3752,0.14405],
    [-0.7738,21.3884,0.14414],[-0.7658,21.4014,0.14423],[-0.7577,21.4143,0.14432],[-0.7496,21.4269,0.14441],
  ],
};

export const zImcParaLaEdadOMS2007 = (genero, edadMeses, imc) => {
  const tabla = genero === 'Masculino' ? TABLA_LMS_IMC_EDAD_OMS2007.Masculino
    : genero === 'Femenino' ? TABLA_LMS_IMC_EDAD_OMS2007.Femenino : null;
  const v = parseFloat(imc);
  const m = parseFloat(edadMeses);
  if (!tabla || !Number.isFinite(v) || v <= 0 || !Number.isFinite(m)) return null;
  const meses = Math.max(61, Math.min(228, Math.round(m)));
  const [L, M, S] = tabla[meses - 61];
  let z = ((v / M) ** L - 1) / (L * S);
  // Ajuste de la OMS fuera de ±3 DE: distancia fija entre las líneas
  // de 2 y 3 DE (las columnas SD de la tabla oficial lo reproducen).
  if (z > 3) {
    const sd3 = M * (1 + L * S * 3) ** (1 / L);
    const sd2 = M * (1 + L * S * 2) ** (1 / L);
    z = 3 + (v - sd3) / (sd3 - sd2);
  } else if (z < -3) {
    const sd3n = M * (1 + L * S * -3) ** (1 / L);
    const sd2n = M * (1 + L * S * -2) ** (1 / L);
    z = -3 + (v - sd3n) / (sd2n - sd3n);
  }
  return z;
};

// Clasificación del IMC con la referencia de la edad del paciente.
// Devuelve { tipo, categoria, z, motivo }:
//  - tipo 'adulto': 20 años o más, cortes OMS de adulto de siempre.
//  - tipo 'oms2007': 5–19 años con sexo capturado; categoria sale de la z
//    ('bajo' = delgadez en esta referencia) y z trae la puntuación.
//  - tipo 'sin_clasificacion': categoria null y motivo 'sin_edad',
//    'sin_sexo' o 'menor_de_5' — NUNCA se cae en silencio a los cortes
//    de adulto para un posible menor.
export const clasificacionImc = (imc, edad, genero) => {
  const v = parseFloat(imc);
  if (!Number.isFinite(v)) return { tipo: 'sin_clasificacion', categoria: null, z: null, motivo: 'sin_imc' };
  const e = parseFloat(edad);
  if (!Number.isFinite(e) || e <= 0) return { tipo: 'sin_clasificacion', categoria: null, z: null, motivo: 'sin_edad' };
  if (e >= 20) {
    const categoria = v < 18.5 ? 'bajo' : v < 25 ? 'normal' : v < 30 ? 'sobrepeso' : 'obesidad';
    return { tipo: 'adulto', categoria, z: null, motivo: null };
  }
  if (e < 5) return { tipo: 'sin_clasificacion', categoria: null, z: null, motivo: 'menor_de_5' };
  if (genero !== 'Masculino' && genero !== 'Femenino') return { tipo: 'sin_clasificacion', categoria: null, z: null, motivo: 'sin_sexo' };
  const z = zImcParaLaEdadOMS2007(genero, e * 12, v);
  if (z === null) return { tipo: 'sin_clasificacion', categoria: null, z: null, motivo: 'sin_sexo' };
  const categoria = z < -2 ? 'bajo' : z <= 1 ? 'normal' : z <= 2 ? 'sobrepeso' : 'obesidad';
  return { tipo: 'oms2007', categoria, z, motivo: null };
};

// Ronda 5 (punto 9): SOMATOCARTA visual de Heath-Carter. El punto se
// ubica con las coordenadas clásicas de la somatocarta:
//   X = ectomorfia − endomorfia
//   Y = 2 × mesomorfia − (endomorfia + ectomorfia)
// y se proyecta linealmente sobre el triángulo (Meso arriba, Endo
// abajo-izquierda, Ecto abajo-derecha); el centro del triángulo es
// X=0, Y=0. Solo presentación: no guarda nada ni cambia el cálculo.
export const SomatoCarta = ({ endo, meso, ecto }) => {
  const X = (parseFloat(ecto) || 0) - (parseFloat(endo) || 0);
  const Y = 2 * (parseFloat(meso) || 0) - ((parseFloat(endo) || 0) + (parseFloat(ecto) || 0));
  const px = Math.max(18, Math.min(182, 100 + X * 8.5));
  const py = Math.max(16, Math.min(154, 109 - Y * 7.6));
  return (
    <svg viewBox="0 0 200 172" className="w-full max-w-[220px] mx-auto mt-3" role="img" aria-label="Somatochart">
      <polygon points="100,12 14,158 186,158" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
      <line x1="100" y1="109" x2="100" y2="12" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
      <line x1="100" y1="109" x2="14" y2="158" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
      <line x1="100" y1="109" x2="186" y2="158" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
      <text x="100" y="9" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff">MESO</text>
      <text x="16" y="170" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff">ENDO</text>
      <text x="184" y="170" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff">ECTO</text>
      <circle cx={px} cy={py} r="6" fill="#fff" stroke="#7c3aed" strokeWidth="2.5" />
      <circle cx={px} cy={py} r="2" fill="#7c3aed" />
    </svg>
  );
};

export const calculateSomatotype = (measurements) => {
  // Forzamos a que todo se lea como número (Float)
  const talla = parseFloat(measurements.talla) || 1;
  const peso = parseFloat(measurements.peso) || 1;

  const tri = parseFloat(measurements.pliegueTri) || 0;
  const sub = parseFloat(measurements.pliegueSub) || 0;
  const supra = parseFloat(measurements.pliegueSupra) || 0;
  // Ronda 4 (punto 5): Heath-Carter pide el pliegue SUPRAESPINAL en la
  // endomorfia (la app sí lo captura); el suprailíaco queda solo como
  // respaldo cuando el supraespinal no se capturó, y esa simplificación
  // se declara en la tarjeta del somatotipo.
  const supraespinal = parseFloat(measurements.pliegueSupraespinal) || 0;
  const plieguePantorrilla = parseFloat(measurements.plieguePantorrilla) || 0;

  const diamHumero = parseFloat(measurements.diamHumero) || 0;
  const diamFemur = parseFloat(measurements.diamFemur) || 0;
  const circBrazo = parseFloat(measurements.circBrazo) || 0;
  const circPantorrilla = parseFloat(measurements.circPantorrilla) || 0;

  // Corrección de estatura para Endomorfia. Suma de 3 pliegues:
  // tricipital + subescapular + supraespinal (o suprailíaco si falta).
  const tercerPliegue = supraespinal > 0 ? supraespinal : supra;
  const sum3 = (tri + sub + tercerPliegue) * (170.18 / talla);

  let endomorphy = -0.7182 + 0.1451 * (sum3) - 0.00068 * Math.pow(sum3, 2) + 0.0000014 * Math.pow(sum3, 3);

  // Mesomorfia (Heath-Carter): los perímetros entran CORREGIDOS por sus
  // pliegues — brazo corregido = perímetro − pliegue tricipital/10 y
  // pantorrilla corregida = perímetro − pliegue de pantorrilla/10 —
  // porque el perímetro crudo incluye la grasa subcutánea y la
  // mesomorfia salía inflada (ronda 4, punto 5).
  const circBrazoCorregida = circBrazo - tri / 10;
  const circPantorrillaCorregida = circPantorrilla - plieguePantorrilla / 10;
  let mesomorphy = 0.858 * diamHumero + 0.601 * diamFemur + 0.188 * circBrazoCorregida + 0.161 * circPantorrillaCorregida - 0.131 * talla + 4.5;

  // Ronda 5 (punto 6): raíz cúbica EXACTA (antes peso^0.333, que movía
  // la ectomorfia ~0.1 en algunos sujetos).
  let ponderalIndex = talla / Math.cbrt(peso);
  let ectomorphy = 0;
  if (ponderalIndex >= 40.75) ectomorphy = 0.732 * ponderalIndex - 28.58;
  else if (ponderalIndex > 38.25) ectomorphy = 0.463 * ponderalIndex - 17.63;
  else ectomorphy = 0.1; // Valor mínimo

  return {
    endomorphy: Math.max(0.1, endomorphy),
    mesomorphy: Math.max(0.1, mesomorphy),
    ectomorphy: Math.max(0.1, ectomorphy)
  };
};

// Las finanzas de un registro NO viven en un campo superior: handleSave las
// guarda dentro de `extras`, serializado en el string `portionsJSON` del
// payload (datos.portionsJSON → extras.finance). También se acepta un
// `finance` superior si algún origen (Sheets) ya lo trae desempacado.
const getRecordFinance = (record) => {
  if (record?.finance) return record.finance;
  try {
    const raw = record?.portionsJSON || record?.PortionsJSON;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return parsed?.extras?.finance || null;
  } catch {
    return null;
  }
};

// Los «extras» completos de un registro (agenda, finanzas, labs, teléfono…)
// viven en la misma ruta: datos.portionsJSON → extras.
const getRecordExtras = (record) => {
  if (record?.extras) return record.extras;
  try {
    const raw = record?.portionsJSON || record?.PortionsJSON;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return parsed?.extras || null;
  } catch {
    return null;
  }
};

// Ronda 8 (punto 3): el PACIENTE DE PRÁCTICA lleva su marca dentro de
// extras (esPractica) en la misma ruta. Es un registro normal —se guarda,
// se edita y se borra igual—, pero queda FUERA de finanzas (tablero y
// cobranza) y de las exportaciones: existe para aprender sin riesgo.
const esRegistroPractica = (record) => getRecordExtras(record)?.esPractica === true;

// Ronda 8 (punto 8): el aviso «Requiere internet» de las funciones de IA
// REACCIONA al estado real de la conexión. Con conexión es una nota
// discreta; sin conexión se convierte en la advertencia que importa:
// «Sin conexión: la IA no está disponible». Antes era un letrero fijo
// que se mostraba igual siempre y se aprendía a ignorar.
// Ronda 9 (punto 4): el círculo se cierra — sin conexión, TODOS los
// botones que disparan IA quedan deshabilitados y atenuados (el estado
// `enLinea` de la app), no solo avisados: el toque ya no dispara un
// intento condenado a fallar.
const AvisoInternet = () => {
  const { t } = useTranslation();
  const [enLineaIA, setEnLineaIA] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  useEffect(() => {
    const alConectar = () => setEnLineaIA(true);
    const alDesconectar = () => setEnLineaIA(false);
    window.addEventListener('online', alConectar);
    window.addEventListener('offline', alDesconectar);
    return () => { window.removeEventListener('online', alConectar); window.removeEventListener('offline', alDesconectar); };
  }, []);
  if (!enLineaIA) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-black bg-amber-400 text-amber-950 px-2 py-0.5 rounded-full shadow-sm">
        <WifiOff className="w-3 h-3" /> {t('ia_sin_conexion', 'Sin conexión: la IA no está disponible')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-bold opacity-75">
      <Wifi className="w-3 h-3" /> {t('ia_requiere_internet', 'Requiere internet')}
    </span>
  );
};

// La fecha del registro es la fecha real de guardado: handleSave la genera al
// guardar (insertar o editar) y queda en `datos.fecha` / columna `fecha`.
// Llega como texto localizado (p. ej. "12/24/2026" en-US o "24/12/2026"
// es-MX); se interpreta detectando qué parte no puede ser mes y, si ambas
// pueden, se asume día/mes (es-MX). Respaldo: created_at de la fila.
//
// Ronda 3 (#10) — parseo heredado endurecido, de forma conservadora:
//  · La fecha ISO (fechaISO) NO pasa por aquí como texto ambiguo: se
//    detecta primero y se lee tal cual, sin cambios de comportamiento.
//  · En fechas con barras (o guiones) se validan los componentes: mes
//    1-12, día 1-31 y que la fecha construida no «ruede» a otro día
//    (31/02 ya no se convierte en 3 de marzo en silencio). Si la lectura
//    elegida es inválida se intenta la lectura cruzada; si ninguna es
//    válida, se devuelve null (el llamador cae a su respaldo) en vez de
//    dejar que el navegador la reinterprete a su manera.
//  · Si AMBAS partes pueden ser mes (ambiguo), la app opera en es-MX y
//    se interpreta día/mes, SALVO evidencia contraria en el propio
//    registro: si el llamador pasa `referencia` (la fecha de creación
//    del registro: creadoEn / created_at) y SOLO la lectura mes/día
//    coincide con ese día calendario, esa lectura es la correcta (la
//    fecha en texto se escribía al crear el registro). La evidencia
//    manda únicamente cuando desempata sin contradecir la otra lectura.
const parseRecordDate = (value, referencia) => {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value) ? null : value;
  const text = String(value).trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const slash = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    const year = Number(slash[3]);
    // construir(día, mes): null si los componentes no forman una fecha
    // real (sin rodadas de calendario).
    const construir = (day, month) => {
      if (month < 1 || month > 12 || day < 1 || day > 31) return null;
      const d = new Date(year, month - 1, day);
      return (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) ? d : null;
    };
    let parsed = null;
    if (a > 12 && b <= 12) {
      parsed = construir(a, b); // a no puede ser mes: es el día
    } else if (b > 12 && a <= 12) {
      parsed = construir(b, a); // b no puede ser mes: es el día
    } else if (a <= 12 && b <= 12) {
      const diaMes = construir(a, b); // lectura es-MX (día/mes)
      const mesDia = construir(b, a); // lectura en-US (mes/día)
      parsed = diaMes;
      const ref = referencia ? parseRecordDate(referencia) : null;
      if (ref && diaMes && mesDia && diaMes.getTime() !== mesDia.getTime()) {
        const mismoDia = (x) => x.getFullYear() === ref.getFullYear() && x.getMonth() === ref.getMonth() && x.getDate() === ref.getDate();
        if (!mismoDia(diaMes) && mismoDia(mesDia)) parsed = mesDia;
      }
      if (!parsed) parsed = mesDia;
    }
    // Si la lectura numérica no produjo fecha válida, NO se cae al
    // parseo libre del navegador (que asumiría mes/día en silencio).
    return parsed;
  }
  const parsed = new Date(text);
  return isNaN(parsed) ? null : parsed;
};

// --- FECHAS ISO (arreglo de usabilidad #3) ---
// Desde ahora la fecha de consulta se guarda SIEMPRE en ISO (aaaa-mm-dd),
// sin depender del idioma del navegador. Los registros viejos en texto se
// siguen leyendo con parseRecordDate, pero ningún guardado nuevo escribe
// texto localizado ni mueve la fecha original de un registro al editarlo.
const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const fechaAISO = (value, referencia) => {
  const d = parseRecordDate(value, referencia);
  if (!d) return hoyISO();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatoFechaLegible = (value, referencia) => {
  const d = parseRecordDate(value, referencia);
  if (!d) return value || '-';
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

// --- IDENTIDAD DE PACIENTE Y FOLIO POR CUENTA (arreglo #6) ---
// Los pacientes nuevos reciben un uid propio y estable (ya no se deriva del
// nombre: dos homónimos no se fusionan). Los registros que ya existían
// conservan como uid su nombre normalizado, para no partir su historial.
const generarPacienteUid = () => `pac_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
// Identidad LOCAL persistente de un registro creado sin conexión: viaja
// dentro de sus propios `datos` (idLocal) y es la llave de reconciliación
// al sincronizar — si un intento de subida sí llegó al servidor pero la
// respuesta se perdió, el reintento encuentra la fila por este idLocal y
// la adopta en vez de insertar un duplicado.
const generarIdLocal = () => `loc_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

// ¿El error es de RED (sin conexión / fetch caído) y no de la app ni de
// permisos? Solo los errores de red alimentan la cola offline: un error
// de RLS o de datos debe verse como error, no disfrazarse de «pendiente».
const esErrorDeRed = (e) => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const m = String(e?.message || e || '');
  return m.includes('Failed to fetch') || m.includes('NetworkError') || m.includes('fetch failed') || /network/i.test(m);
};

// --- FOTOS DE PACIENTES EN SUPABASE STORAGE (Fase Storage) ---
// Hasta esta fase la foto de control viajaba como base64 DENTRO de
// `datos` (cada foto pesaba ~10 KB en cada descarga del historial).
// Ahora el JPEG ya comprimido por el canvas de siempre (calidad 0.75,
// máx. 1080 px desde la ronda 4 — el flujo de entrada NO cambia:
// accept="image/*", todos los formatos) se sube como archivo al bucket privado
// `fotos-pacientes`, en la carpeta de la PROPIA cuenta
// (`<auth.uid()>/<archivo>.jpg`; las políticas RLS de Storage solo
// dejan tocar la carpeta propia), y en `datos.foto` queda únicamente
// la referencia `storage:<uid>/<archivo>.jpg`. La lectura es con URLs
// firmadas temporales generadas en cliente tras verificar sesión:
// nunca URLs públicas. Lector dual: un data URI heredado se usa tal
// cual (y migra a Storage en la primera carga con conexión, ver
// migrarFotoHeredada); una referencia se resuelve a su URL firmada.
const BUCKET_FOTOS = 'fotos-pacientes';
const PREFIJO_FOTO_STORAGE = 'storage:';

// Ronda 4 (punto 3): la foto de control ya no se reduce a 300 px. Ahora
// que vive en Storage (no infla la base), se guarda a un máximo de
// 1080 px por lado con JPEG 0.75: se puede ampliar frente al paciente
// sin verse borrosa, y la pantalla de captura lo avisa.
const FOTO_MAX_DIM = 1080;
const FOTO_CALIDAD_JPEG = 0.75;

const esFotoStorage = (foto) => typeof foto === 'string' && foto.startsWith(PREFIJO_FOTO_STORAGE);
const esFotoBase64 = (foto) => typeof foto === 'string' && foto.startsWith('data:image');
const rutaDeFotoStorage = (foto) => (esFotoStorage(foto) ? foto.slice(PREFIJO_FOTO_STORAGE.length) : '');

// Sube el data URI JPEG ya comprimido y devuelve los datos con la
// referencia en vez del base64. Si la foto ya es referencia o está
// vacía, devuelve los datos tal cual. La `semilla` (idLocal en altas,
// dbId en ediciones/migración) hace la ruta estable: con upsert, un
// reintento sube EL MISMO archivo y jamás duplica objetos.
const subirFotoSiAplica = async (cliente, datos, userId, semilla) => {
  const foto = datos?.foto || datos?.Foto || '';
  if (!esFotoBase64(foto)) return datos;
  const blob = await (await fetch(foto)).blob();
  const ruta = `${userId}/${semilla}.jpg`;
  const { error } = await cliente.storage.from(BUCKET_FOTOS)
    .upload(ruta, blob, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  const { Foto, ...resto } = datos;
  return { ...resto, foto: `${PREFIJO_FOTO_STORAGE}${ruta}` };
};

// Resuelve UNA foto a su src mostrable: data URI heredado tal cual;
// referencia → URL firmada temporal (1 h); sin red → '' (el dato
// guardado no se toca, solo no se ve la foto en ese momento).
const resolverFotoSrc = async (cliente, foto) => {
  if (!foto) return '';
  if (!esFotoStorage(foto)) return foto;
  const { data } = await cliente.storage.from(BUCKET_FOTOS).createSignedUrl(rutaDeFotoStorage(foto), 3600);
  return data?.signedUrl || '';
};

// Resuelve en LOTE las referencias de una lista del historial: las
// URLs firmadas van en `_fotoSrc` (campo SOLO de presentación; los
// `datos` guardados no se tocan jamás aquí).
const resolverFotosHistorial = async (cliente, items) => {
  const lista = items || [];
  const rutas = [...new Set(lista.map((it) => rutaDeFotoStorage(it?.foto || it?.Foto || '')).filter(Boolean))];
  if (rutas.length === 0) return lista;
  let firmadas = {};
  try {
    const { data } = await cliente.storage.from(BUCKET_FOTOS).createSignedUrls(rutas, 3600);
    (data || []).forEach((d) => { if (d?.path && d?.signedUrl) firmadas[d.path] = d.signedUrl; });
  } catch (e) { /* sin red: las fotos referenciadas quedan sin src visible, los datos intactos */ }
  return lista.map((it) => {
    const ruta = rutaDeFotoStorage(it?.foto || it?.Foto || '');
    return ruta ? { ...it, _fotoSrc: firmadas[ruta] || '' } : it;
  });
};

// Migración perezosa de UNA foto heredada en base64: la sube a Storage
// y actualiza la fila con la referencia. Protegida: antes de escribir
// re lee la fila y SOLO escribe si su foto sigue siendo ese mismo
// base64 (una edición simultánea jamás se pisa). Devuelve los datos
// migrados, o null si no había nada que migrar / la fila cambió.
const migrarFotoHeredada = async (cliente, dbId, datos, userId) => {
  const fotoOriginal = datos?.foto || datos?.Foto || '';
  if (!esFotoBase64(fotoOriginal)) return null;
  const migrados = await subirFotoSiAplica(cliente, datos, userId, datos.idLocal || dbId);
  if (!esFotoStorage(migrados?.foto || '')) return null;
  const { data: actual, error: errSel } = await cliente
    .from('pacientes').select('datos').eq('id', dbId).single();
  if (errSel || !actual?.datos) return null;
  if ((actual.datos.foto || actual.datos.Foto || '') !== fotoOriginal) return null;
  const { error } = await cliente
    .from('pacientes').update({ datos: migrados }).eq('id', dbId).eq('nutriologo_id', userId);
  if (error) throw error;
  return migrados;
};

// Paso previo de la cola offline (PR #30): si la foto de la entrada
// viaja como base64 temporal (solo vive en el dispositivo del dueño),
// primero sube a Storage y la entrada queda con la referencia — en la
// nube NUNCA queda base64 de fotos nuevas. Si la subida falla, lanza:
// la entrada permanece en la cola y se reintenta en el siguiente ciclo.
const prepararEntradaCola = async (cliente, entry, userId) => {
  if (!esFotoBase64(entry?.datos?.foto || entry?.datos?.Foto || '')) return entry;
  const datos = await subirFotoSiAplica(cliente, entry.datos, userId, entry.localId || entry.dbId);
  return { ...entry, datos };
};

// Exportador XML completo: las fotos referenciadas se descargan y se
// incrustan como data URI (el XML sigue llevando la imagen, como
// cuando vivía en base64). Sin conexión o si una descarga falla, esa
// foto se omite y se CUENTA en `fotosFaltantes` para avisar en
// pantalla: el exportador nunca truena por una foto.
const blobADataUri = async (blob) => {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  const TROZO = 0x8000;
  for (let i = 0; i < buf.length; i += TROZO) bin += String.fromCharCode.apply(null, buf.subarray(i, i + TROZO));
  return `data:${blob.type || 'image/jpeg'};base64,${btoa(bin)}`;
};

const prepararRegistrosParaExportar = async (cliente, registros) => {
  let fotosFaltantes = 0;
  const salida = [];
  for (const r of registros || []) {
    const foto = r?.foto || r?.Foto || '';
    if (!esFotoStorage(foto)) { salida.push(r); continue; }
    const { Foto, _fotoSrc, ...resto } = r;
    try {
      const { data, error } = await cliente.storage.from(BUCKET_FOTOS).download(rutaDeFotoStorage(foto));
      if (error || !data) throw error || new Error('Sin datos de la foto');
      salida.push({ ...resto, foto: await blobADataUri(data) });
    } catch (e) {
      fotosFaltantes += 1;
      salida.push({ ...resto, foto: '' });
    }
  }
  return { registros: salida, fotosFaltantes };
};

// Recencia de un registro para elegir la CITA VIGENTE de un paciente:
// manda la fecha de creación real (creadoEn, que las ediciones no
// mueven); sin ella, la fecha de la consulta; sin ninguna, el dbId.
const claveRecenciaRegistro = (r) => {
  const t = Date.parse(r?.creadoEn || r?.dbCreatedAt || r?.created_at || '');
  if (Number.isFinite(t)) return t;
  const f = parseRecordDate(r?.fechaISO || r?.fecha || r?.Fecha, r?.creadoEn)?.getTime();
  if (f) return f;
  return 0;
};
// ¿`h` es un registro más reciente que `actual` del mismo paciente?
// Un pendiente de subir es, por definición, lo último capturado en
// este dispositivo: manda sobre la fila del servidor.
const esRegistroMasReciente = (h, actual) => {
  if (h._pendienteSubida && !actual._pendienteSubida) return true;
  if (!h._pendienteSubida && actual._pendienteSubida) return false;
  const kh = claveRecenciaRegistro(h);
  const ka = claveRecenciaRegistro(actual);
  if (kh !== ka) return kh > ka;
  return (Number(h.dbId) || 0) >= (Number(actual.dbId) || 0);
};

// Fusiona los registros pendientes de subir (cola offline) sobre una
// lista de registros: un pendiente NUEVO va al frente; un pendiente que
// edita o reagenda un registro ya en la lista lo reemplaza en pantalla.
// La marca _pendienteSubida es solo de vista (no viaja en `datos`).
const fusionarPendientesEnLista = (lista, pendientes) => {
  if (!pendientes || pendientes.length === 0) return lista;
  const out = [...(lista || [])];
  for (const e of pendientes) {
    const item = { ...e.datos, dbId: e.dbId ?? null, _pendienteSubida: true, _localId: e.localId };
    const idx = out.findIndex(x => (e.localId && x._localId === e.localId) || (e.dbId != null && x.dbId != null && Number(x.dbId) === Number(e.dbId)));
    if (idx >= 0) out[idx] = { ...item, dbId: out[idx].dbId ?? e.dbId };
    else out.unshift(item);
  }
  return out;
};
const uidDesdeNombre = (nombre) => (nombre || '').trim().toLowerCase().replace(/\s+/g, '_');
const folioDeRegistro = (r) => {
  const directo = parseInt(r?.folio, 10);
  if (Number.isFinite(directo) && directo > 0) return directo;
  const n = parseInt(String(r?.registro_id || r?.ID || r?.id || r?.dbId || '').match(/\d+/)?.[0] || '', 10);
  return Number.isFinite(n) ? n : 0;
};

// Ronda 4 (punto 2): COBRANZA PENDIENTE — los registros cuyo cobro quedó
// en estado «Pendiente» y con monto, del más reciente al más viejo. Es
// la lista de quién debe y cuánto; el tablero solo suma lo «Pagado».
// Ronda 8 (punto 3): el paciente de PRÁCTICA nunca aparece en cobranza.
const cobrosPendientesDe = (historyData) => (historyData || [])
  .filter(r => !esRegistroPractica(r))
  .map(r => ({ registro: r, finance: getRecordFinance(r) }))
  .filter(x => x.finance && String(x.finance.estado || '').trim().toLowerCase() === 'pendiente' && (parseFloat(x.finance.monto) || 0) > 0)
  .sort((a, b) => (folioDeRegistro(b.registro) || 0) - (folioDeRegistro(a.registro) || 0));

const BusinessDashboard = ({ historyData, historialParcial = false }) => {
  const { t } = useTranslation();
  // Ronda 8 (punto 3): el paciente de PRÁCTICA no cuenta en ninguna
  // cifra del tablero (ni ingresos, ni pacientes activos, ni consultas).
  historyData = (historyData || []).filter(r => !esRegistroPractica(r));
  // «Ingresos del Mes»: solo dinero realmente cobrado (estado «Pagado»).
  // Ronda 5 (punto 2): el ingreso se atribuye al mes de la FECHA DE
  // PAGO del cobro (finance.fechaPago), no al de la consulta: un
  // paciente de noviembre que paga en diciembre cuenta en diciembre.
  // Los registros anteriores sin fecha de pago caen a la fecha del
  // registro (regla declarada en la pantalla de Finanzas).
  const now = new Date();
  const monthlyRevenue = historyData.reduce((acc, current) => {
    const finance = getRecordFinance(current);
    if (!finance) return acc;
    if (String(finance.estado || '').trim().toLowerCase() !== 'pagado') return acc;
    const recordDate = parseRecordDate(current.fechaISO || current.fecha || current.Fecha, current.creadoEn || current.dbCreatedAt || current.created_at) || parseRecordDate(current.dbCreatedAt || current.created_at);
    const fechaPago = finance.fechaPago ? parseRecordDate(finance.fechaPago) : null;
    const fechaIngreso = fechaPago || recordDate;
    if (!fechaIngreso || fechaIngreso.getFullYear() !== now.getFullYear() || fechaIngreso.getMonth() !== now.getMonth()) return acc;
    return acc + (parseFloat(finance.monto) || 0);
  }, 0);
  // Tablero honesto (arreglo #8): «Pacientes Activos» = pacientes con al
  // menos una consulta en los últimos 90 días (antes contaba todos los
  // nombres del historial). La tercera tarjeta ya no es un «Reto Salud»
  // escrito a mano: son las consultas reales del mes en curso.
  const hace90Dias = now.getTime() - 90 * 86400000;
  const pacientesActivosSet = new Set();
  let consultasDelMes = 0;
  historyData.forEach((p) => {
    const d = parseRecordDate(p.fechaISO || p.fecha || p.Fecha, p.creadoEn || p.dbCreatedAt || p.created_at) || parseRecordDate(p.dbCreatedAt || p.created_at);
    if (!d) return;
    if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) consultasDelMes += 1;
    if (d.getTime() >= hace90Dias) {
      pacientesActivosSet.add(p.pacienteUid || p.paciente_uid || (p.nombre || p.Nombre || p.Name || '').trim().toLowerCase());
    }
  });
  const activePatientsCount = pacientesActivosSet.size;

  return (
    <div className="mb-3 shrink-0">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 sm:gap-3">
        <div className="bg-gradient-to-br from-green-500 to-emerald-700 p-3 rounded-lg text-white shadow-sm">
          <h4 className="text-xs font-medium opacity-90 flex items-center"><BarChart className="w-3.5 h-3.5 mr-1.5" /> {t('dash_ingresos', 'Ingresos del Mes')}</h4>
          <p className="text-xl font-black mt-1">${monthlyRevenue.toFixed(2)} MXN</p>
        </div>
        <div className="bg-gradient-to-br from-blue-500 to-indigo-700 p-3 rounded-lg text-white shadow-sm">
          <h4 className="text-xs font-medium opacity-90 flex items-center"><Activity className="w-3.5 h-3.5 mr-1.5" /> {t('dash_pacientes', 'Pacientes Activos')}</h4>
          <p className="text-xl font-black mt-1">{activePatientsCount}</p>
          <p className="text-[10px] opacity-80 font-medium">{t('dash_pacientes_sub', 'con consulta en los últimos 90 días')}</p>
        </div>
        <div className="bg-gradient-to-br from-purple-500 to-pink-700 p-3 rounded-lg text-white shadow-sm">
          <h4 className="text-xs font-medium opacity-90 flex items-center"><CalendarDays className="w-3.5 h-3.5 mr-1.5" /> {t('dash_consultas', 'Consultas del Mes')}</h4>
          <p className="text-xl font-black mt-1">{consultasDelMes}</p>
          <p className="text-[10px] opacity-80 font-medium">{t('dash_consultas_sub', 'registros guardados este mes')}</p>
        </div>
      </div>
      {/* Ronda 4 (punto 13): mientras la descarga por ventana no termina,
          las cifras son parciales y se DICE: nunca números cortos en
          silencio. */}
      {historialParcial && (
        <p className="mt-2 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-start gap-2">
          <Hourglass className="w-3.5 h-3.5 shrink-0 mt-px" />
          <span>{t('dash_parcial', 'Calculando con tu historial parcial: estas cifras pueden crecer cuando termine de descargarse todo tu historial.')}</span>
        </p>
      )}
    </div>
  );
};

// CONTEXTO PLAY: dentro de la app Android (TWA de Google Play) no debe
// mostrarse ningún botón, enlace o flujo hacia el checkout de Mercado Pago.
// La marca se activa por el referrer android-app:// de la TWA o con el
// interruptor ?play=1 (y se quita con ?play=0) y persiste en localStorage.
const AVISO_CONTEXTO_PLAY = 'En la aplicación las suscripciones estarán disponibles muy pronto. Gracias por tu paciencia.';

function detectarContextoPlay() {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('play') === '1') {
      localStorage.setItem('nh_contexto_play', '1');
    } else if (params.get('play') === '0') {
      localStorage.removeItem('nh_contexto_play');
    } else if (document.referrer && document.referrer.startsWith('android-app://')) {
      localStorage.setItem('nh_contexto_play', '1');
    }
    return localStorage.getItem('nh_contexto_play') === '1';
  } catch (e) {
    return false;
  }
}

function useContextoPlay() {
  const [esContextoPlay] = useState(() => detectarContextoPlay());
  return esContextoPlay;
}


// Nombre visible y consistente del plan (arreglo #15): en todas las
// pantallas se dice «Plan Plus» / «Plan Estándar» / «Prueba gratuita»,
// aunque el valor guardado en la base traiga el nombre comercial completo.
const nombrePlanVisible = (planActual, infoAcceso) => {
  if (infoAcceso?.tipo === 'admin') return 'ADMIN NUTRI HEALTH';
  if (infoAcceso?.tipo === 'trial') return i18n.t('plan_prueba', 'Prueba gratuita');
  const texto = String(planActual || '').toLowerCase();
  if (texto.includes('plus')) return i18n.t('plan_plus_visible', 'Plan Plus');
  if (texto.includes('estándar') || texto.includes('estandar')) return i18n.t('plan_estandar_visible', 'Plan Estándar');
  return planActual || 'Nutri Health';
};

// GUÍA DE ACTIVIDAD Y ETA (ronda 3, #8): valores sugeridos estándar
// para que el profesional elija el AF % / ETA % por el nivel de actividad
// de su paciente en vez de adivinar un número. Son SOLO una guía de
// captura: la fórmula del GET no cambia (GEB + AF% + ETA% con los valores
// que el profesional deje elegidos).
const GUIA_NIVEL_AF = [
  { nivel: 'Sedentario', valor: 10, desc: 'oficina y poco movimiento', claveN: 'af_n_sedentario', claveD: 'af_d_sedentario' },
  { nivel: 'Ligero', valor: 25, desc: 'camina a diario, ejercicio 1-2 días/semana', claveN: 'af_n_ligero', claveD: 'af_d_ligero' },
  { nivel: 'Moderado', valor: 40, desc: 'ejercicio 3-5 días/semana', claveN: 'af_n_moderado', claveD: 'af_d_moderado' },
  { nivel: 'Activo', valor: 60, desc: 'ejercicio diario o trabajo físico', claveN: 'af_n_activo', claveD: 'af_d_activo' },
  { nivel: 'Deportista', valor: 80, desc: 'entrenamiento intenso o doble sesión', claveN: 'af_n_deportista', claveD: 'af_d_deportista' }
];
const GUIA_NIVEL_ETA = [
  { nivel: 'Bajo', valor: 5, desc: 'dieta baja en proteína o con ayunos frecuentes', claveN: 'eta_n_bajo', claveD: 'eta_d_bajo' },
  { nivel: 'Habitual', valor: 10, desc: 'dieta mixta típica', claveN: 'eta_n_habitual', claveD: 'eta_d_habitual' },
  { nivel: 'Alta en proteína', valor: 15, desc: 'dieta alta en proteína (la proteína gasta más energía al digerirse)', claveN: 'eta_n_alta', claveD: 'eta_d_alta' },
  // Ronda 8 (punto 7): la guía cubre TODO el rango del control (0–20 %);
  // el tramo 16–20 % ya no queda sin referencia, igual que en el AF.
  { nivel: 'Muy alta en proteína', valor: 20, desc: 'dieta muy alta en proteína (el tramo máximo del efecto térmico)', claveN: 'eta_n_muyalta', claveD: 'eta_d_muyalta' }
];

// COMPARATIVA DE PLANES (arreglo #5): la misma explicación clara de la
// portada pública, reutilizada en el muro de pago y en el modal de planes.
// En contexto Play NO muestra botones de pago (regla del PR #12).
// Ronda 3 (#5): cada renglón se verificó contra los candados REALES del
// código. La agenda/calendario y la cobranza/finanzas están abiertas para
// TODOS los planes (la Agenda Rápida dejó de ser Plus en la ronda 2 y el
// flujo de Cobrar/Finanzas nunca se cerró), así que van en la lista del
// Estándar, NO en la del Plus. La lista Plus solo nombra herramientas que
// sí responden al candado `hasPlusPlan` (panel lateral, Entrenamiento con
// IA y la extracción de la lista de compras con IA).
const INCLUYE_ESTANDAR_MURO = [
  'inc_historia',
  'inc_antro',
  'inc_energia',
  'inc_planes',
  'inc_seguimiento',
  'inc_agenda',
  'inc_cobranza'
];
const INCLUYE_PLUS_MURO = [
  'incp_todo',
  'incp_recetario',
  'incp_rutinas',
  'incp_ocr',
  'incp_graficas',
  'incp_whatsapp',
  'incp_preconsulta'
];

function ComparativaPlanes({ correoUsuario, esContextoPlay }) {
  const { t } = useTranslation();
  const enlaceCheckout = (planId) => correoUsuario
    ? `https://www.mercadopago.com.mx/subscriptions/checkout?preapproval_plan_id=${planId}&payer_email=${encodeURIComponent(correoUsuario)}`
    : `https://www.mercadopago.com.mx/subscriptions/checkout?preapproval_plan_id=${planId}`;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
      <div className="border-2 border-gray-200 rounded-2xl p-4 flex flex-col">
        <h3 className="font-black text-gray-800">{t('plan_estandar', 'Estándar')}</h3>
        <p className="text-xs font-bold text-gray-400 mb-2">{t('plan_estandar_desc', 'Lo esencial para tu consulta diaria')}</p>
        <p className="mb-3"><span className="text-2xl font-black text-gray-900">$399</span> <span className="text-xs font-bold text-gray-400">{t('mxn_mes', 'MXN / mes')}</span></p>
        <ul className="space-y-1.5 mb-4">
          {INCLUYE_ESTANDAR_MURO.map(item => (
            <li key={item} className="flex items-start gap-1.5 text-xs font-medium text-gray-600"><Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" /> {t(item)}</li>
          ))}
        </ul>
        {!esContextoPlay && (
          <a href={enlaceCheckout('f79c4a0f10094a1599596b6881167b68')} target="_blank" rel="noreferrer" className="mt-auto w-full text-center bg-gray-50 text-gray-800 border-2 border-gray-200 py-2.5 rounded-xl font-bold text-sm hover:bg-gray-100 transition">
            {t('elegir_estandar', 'Elegir Estándar')}
          </a>
        )}
      </div>
      <div className="border-2 border-emerald-600 bg-emerald-50/60 rounded-2xl p-4 flex flex-col relative">
        <span className="absolute -top-2.5 right-4 bg-amber-400 text-emerald-950 text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full">{t('plan_mas_completo', 'Más completo')}</span>
        <h3 className="font-black text-emerald-900">Plus</h3>
        <p className="text-xs font-bold text-emerald-600/70 mb-2">{t('plan_plus_desc', 'Todo lo del plan Estándar y las herramientas Plus')}</p>
        <p className="mb-3"><span className="text-2xl font-black text-emerald-900">$799</span> <span className="text-xs font-bold text-emerald-600/70">{t('mxn_mes', 'MXN / mes')}</span></p>
        <ul className="space-y-1.5 mb-4">
          {INCLUYE_PLUS_MURO.map(item => (
            <li key={item} className="flex items-start gap-1.5 text-xs font-medium text-emerald-900/80"><Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" /> {t(item)}</li>
          ))}
        </ul>
        {!esContextoPlay && (
          <a href={enlaceCheckout('2d6a32fbd9fb4af180556bec8af93e60')} target="_blank" rel="noreferrer" className="mt-auto w-full text-center bg-emerald-600 text-white py-2.5 rounded-xl font-black text-sm hover:bg-emerald-700 transition shadow flex items-center justify-center gap-2">
            <Zap className="w-4 h-4 fill-current" /> {t('elegir_plus', 'Elegir Plus')}
          </a>
        )}
      </div>
    </div>
  );
}

function MuroDePago({ children, accesoReal, correoUsuario, infoAcceso, onReverificar }) {
  const { t } = useTranslation();
  const esContextoPlay = useContextoPlay();
  const [verificando, setVerificando] = useState(false);
  const reverificarRef = useRef(onReverificar);
  reverificarRef.current = onReverificar;

  // Arreglo #5: tras pagar, el acceso se re-verifica SOLO (al volver a esta
  // pestaña y cada 20 s mientras el muro siga visible). Nadie tiene que
  // refrescar a mano ni esperar a ciegas.
  useEffect(() => {
    if (accesoReal !== false) return;
    const alVolver = () => { if (document.visibilityState === 'visible' && reverificarRef.current) reverificarRef.current(); };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('focus', alVolver);
    const intervalo = setInterval(() => { if (reverificarRef.current) reverificarRef.current(); }, 20000);
    return () => {
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('focus', alVolver);
      clearInterval(intervalo);
    };
  }, [accesoReal]);

  // 1. Mientras el sistema consulta a Supabase (Estado inicial)
  if (accesoReal === null) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-white">
        <Loader2 className="w-10 h-10 animate-spin text-emerald-600 mb-4" />
        <p className="font-black text-emerald-900 animate-pulse uppercase tracking-widest">{t('muro_verificando', 'Verificando tu acceso...')}</p>
      </div>
    );
  }

  // 2. Si el pago está aprobado, desbloqueamos la App
  if (accesoReal === true) {
    return <>{children}</>;
  }

  // 3. Muro con mensaje POR CASO (arreglo #5): no es lo mismo «tu prueba
  // terminó» que «tu plan venció» que «tu pago se está procesando».
  const caso = infoAcceso?.tipo;
  let tituloMuro = t('muro_titulo_default', 'Elige tu plan para continuar');
  let mensajeMuro = t('muro_msg_default', 'Tu cuenta no tiene un plan activo en este momento. Elige uno para seguir usando Nutri Health.');
  if (caso === 'trial_terminado') {
    tituloMuro = t('muro_titulo_trial', 'Tu prueba gratuita terminó');
    mensajeMuro = t('muro_msg_trial', 'Terminaron tus 14 días de prueba gratuita (tu prueba incluía el plan Estándar; las herramientas Plus se activan al contratar el plan Plus). Elige un plan para seguir entrando: tus pacientes y toda tu información siguen guardados, no pierdes nada.');
  } else if (caso === 'plan_vencido') {
    tituloMuro = t('muro_titulo_vencido', 'Tu plan venció');
    mensajeMuro = t('muro_msg_vencido', 'Tu plan venció el {{fecha}}. Renueva para seguir entrando: tus pacientes y tu información siguen guardados.', { fecha: infoAcceso?.fechaVencimiento ? new Date(infoAcceso.fechaVencimiento).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }) : '—' });
  } else if (caso === 'pago_en_proceso') {
    // Ronda 2 (N10): estado propio para pagos pendientes de confirmación.
    tituloMuro = t('muro_titulo_proceso', 'Tu pago se está procesando');
    mensajeMuro = t('muro_msg_proceso', 'Mercado Pago todavía está confirmando tu pago. En cuanto lo apruebe, esta pantalla se desbloquea sola (se revisa automáticamente cada 20 segundos y al volver a esta pestaña): no tienes que hacer nada más, y tus pacientes y tu información siguen guardados.');
  } else if (caso === 'sin_conexion') {
    // Ronda 3 (hallazgo 3): la verificación NO se pudo hacer por red.
    // No se afirma que no haya plan ni se ofrecen planes a la venta:
    // solo el aviso de conexión y el Reintentar (abajo).
    tituloMuro = t('muro_titulo_sinconexion', 'Sin conexión');
    mensajeMuro = t('muro_msg_sinconexion', 'Sin conexión: no pudimos verificar tu plan. Revisa tu internet y toca Reintentar. Si tu cuenta tiene prueba o plan vigente, en cuanto vuelva la conexión esta pantalla se desbloquea sola.');
  }

  // Ronda 2 (N12): el muro también dice la verdad sobre el trabajo en
  // curso: si en ESTE dispositivo quedó un borrador sin guardar, se
  // conserva y se podrá recuperar al restablecer el acceso.
  let hayBorradorLocal = false;
  try { hayBorradorLocal = Object.keys(localStorage).some(k => k.startsWith('nutri_borrador_')); } catch (e) { /* sin almacenamiento */ }

  const verificarAhora = async () => {
    if (!onReverificar || verificando) return;
    setVerificando(true);
    try { await onReverificar(); } finally { setTimeout(() => setVerificando(false), 600); }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-100 p-4 relative z-[9999] overflow-y-auto">
      <div className="bg-white p-6 sm:p-8 rounded-[2.5rem] shadow-2xl w-full max-w-2xl text-center border-t-8 border-emerald-600 my-6">
        <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6">
          {caso === 'sin_conexion' ? <WifiOff className="w-10 h-10 text-emerald-700" /> : <Lock className="w-10 h-10 text-emerald-700" />}
        </div>
        <h2 className="text-3xl font-black text-gray-800 mb-4 tracking-tighter">{tituloMuro}</h2>
        <p className="text-gray-600 mb-6 text-base font-medium leading-relaxed max-w-lg mx-auto">{mensajeMuro}</p>
        {hayBorradorLocal && (
          <p className="text-xs text-gray-500 font-medium max-w-lg mx-auto -mt-3 mb-6">{t('muro_nota_borrador', 'Nota: en este dispositivo quedó un borrador de una captura sin guardar. Se conserva tal cual y podrás recuperarlo en cuanto restablezcas tu acceso.')}</p>
        )}

        {esContextoPlay ? (
          <p className="text-gray-600 text-base font-medium leading-relaxed bg-gray-50 border border-gray-200 rounded-2xl p-4">{t('aviso_play', 'En la aplicación las suscripciones estarán disponibles muy pronto. Gracias por tu paciencia.')}</p>
        ) : caso === 'sin_conexion' ? (
          // Ronda 3 (hallazgo 3): sin conexión NO se vende ningún plan
          // (la cuenta puede tener uno vigente): solo Reintentar.
          <div className="flex flex-col items-center gap-2">
            <button onClick={verificarAhora} disabled={verificando} className="px-6 py-3 bg-emerald-600 text-white rounded-xl font-black text-sm hover:bg-emerald-700 transition flex items-center gap-2 disabled:opacity-60">
              {verificando ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} {t('ui_reintentar', 'Reintentar')}
            </button>
            <p className="text-xs text-gray-400 font-medium max-w-md">
              {t('muro_reintento_auto', 'También se reintenta solo cada 20 segundos y al volver a esta pestaña.')}
            </p>
          </div>
        ) : (
          <ComparativaPlanes correoUsuario={correoUsuario} esContextoPlay={esContextoPlay} />
        )}

        {!esContextoPlay && caso !== 'sin_conexion' && (
          <div className="mt-6 flex flex-col items-center gap-2">
            <button onClick={verificarAhora} disabled={verificando} className="px-5 py-2.5 bg-white border-2 border-emerald-600 text-emerald-700 rounded-xl font-black text-sm hover:bg-emerald-50 transition flex items-center gap-2 disabled:opacity-60">
              {verificando ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} {t('muro_ya_pague', 'Ya pagué — verificar ahora')}
            </button>
            <p className="text-xs text-gray-400 font-medium max-w-md">
              {t('muro_ya_pague_nota', 'Si ya pagaste, no necesitas refrescar: en cuanto Mercado Pago confirme tu pago, esta pantalla se desbloquea sola (se revisa automáticamente cada 20 segundos y al volver a esta pestaña).')}
            </p>
          </div>
        )}

        {/* Ronda 6 (punto 1): canal de soporte visible también en el
            muro de pago — un problema de cobro o de acceso tiene a
            dónde escribir sin salir de la plataforma. */}
        <p className="text-sm text-gray-500 font-medium mt-6">
          <Mail className="w-4 h-4 inline-block mr-1.5 -mt-0.5 text-emerald-600" />
          <strong className="text-gray-700">{t('soporte_titulo', '¿Necesitas ayuda?')}</strong>{' '}
          {t('soporte_texto', 'Escríbenos y te ayudamos con tu cuenta, tu plan o cualquier duda de la plataforma:')}{' '}
          <a href={SOPORTE_MAILTO} className="font-bold text-emerald-700 underline underline-offset-2">{SOPORTE_EMAIL}</a>
          {' · '}{t('soporte_plazo', SOPORTE_PLAZO_TEXTO)}
        </p>
      </div>
    </div>
  );
}

// HASTA AQUÍ TERMINA EL MURO DE PAGO

// --- NUEVO COMPONENTE DE LOGIN CON RECUPERACIÓN DE CONTRASEÑA ---
const LoginNutriHealth = ({ onComplete, isDarkMode, initialUser, initialMode, onBack }) => {
  const { t, i18n } = useTranslation();
  // Ronda 12 (punto 7): el cambio de idioma de la puerta de entrada se
  // guarda en el dispositivo, para que la portada y el acceso recuerden
  // la elección sin necesidad de tener sesión.
  const cambiarIdioma = (lng) => {
    i18n.changeLanguage(lng);
    try { localStorage.setItem('nutri_idioma_dispositivo', lng); } catch (e) { /* sin almacenamiento */ }
  };

  // Agregamos el modo 'reset' para cuando el usuario ya viene del correo
  // initialMode permite abrir directo en 'register' desde la portada pública
  const [authMode, setAuthMode] = useState(initialMode || 'login');
  const [userData, setUserData] = useState(initialUser || { name: '', email: '', password: '', confirmPassword: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  // Arreglo #10: ojito para ver la contraseña mientras se escribe.
  const [verPassword, setVerPassword] = useState(false);
  // Ronda 8 (punto 11): en registro y restablecer hay DOS campos de
  // contraseña y UN solo control «Mostrar contraseñas» para ambos (antes
  // cada campo traía su propio ojito y se podían dejar desparejados).
  const [verPasswords, setVerPasswords] = useState(false);
  // Ronda 3 (#7): si el error al entrar es «correo no confirmado», junto
  // al error aparece el botón para reenviar el correo de confirmación
  // (antes el usuario quedaba atorado si el primer correo se perdía).
  const [correoSinConfirmar, setCorreoSinConfirmar] = useState(false);
  const [reenviandoCorreo, setReenviandoCorreo] = useState(false);

  const reenviarConfirmacion = async () => {
    if (!userData.email) {
      setError(t('auth_correo_reenvio_vacio', 'Escribe tu correo en el campo de arriba para poder reenviarte el enlace de confirmación.'));
      return;
    }
    setReenviandoCorreo(true);
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: userData.email,
        options: { emailRedirectTo: window.location.origin }
      });
      if (resendError) throw resendError;
      setError('');
      setCorreoSinConfirmar(false);
      setSuccessMsg(t('auth_correo_reenviado', 'Correo de confirmación reenviado. Revisa tu bandeja de entrada (y el spam) y toca el enlace para confirmar tu cuenta; después inicia sesión aquí.'));
    } catch (err) {
      const crudo = err.message || '';
      if (crudo.includes('rate limit') || crudo.includes('Rate limit') || crudo.includes('over_email_send_rate_limit') || crudo.includes('email rate limit')) {
        setError(t('auth_demasiados_correos', 'Pediste demasiados correos seguidos. Espera unos minutos y vuelve a tocar «Reenviar correo de confirmación».'));
      } else if (crudo.includes('Failed to fetch') || crudo.includes('NetworkError') || crudo.includes('fetch failed')) {
        setError(t('auth_sin_conexion', 'Sin conexión: revisa tu internet e inténtalo de nuevo. No se perdió nada.'));
      } else {
        setError(t('auth_reenvio_fallo', 'No pudimos reenviar el correo de confirmación. Revisa que el correo esté bien escrito e inténtalo de nuevo en unos minutos.'));
      }
    } finally {
      setReenviandoCorreo(false);
    }
  };

  // ESCUCHADOR MÁGICO: Detecta si el usuario viene de un correo de recuperación
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setAuthMode('reset'); // Cambia la pantalla automáticamente al detectar el enlace
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setCorreoSinConfirmar(false);
    setIsLoading(true);

    try {
      if (authMode === 'login') {
        const { data, error: loginError } = await supabase.auth.signInWithPassword({
          email: userData.email,
          password: userData.password
        });
        if (loginError) throw loginError;
        onComplete(data.user);

      } else if (authMode === 'register') {
        // Arreglo #10: confirmar la contraseña ANTES de crear la cuenta
        // (un error de dedo ya no deja al usuario fuera de su propia cuenta).
        if (!userData.password || userData.password.length < 6) {
          throw new Error(t('auth_pass_corta', 'La contraseña debe tener al menos 6 caracteres'));
        }
        if (userData.password !== userData.confirmPassword) {
          throw new Error(t('auth_pass_no_coinciden_largo', 'Las contraseñas no coinciden. Escríbelas iguales en los dos campos.'));
        }
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: userData.email,
          password: userData.password,
          options: { data: { full_name: userData.name || 'Nutriólogo' } }
        });
        if (signUpError) throw signUpError;
        if (data.user) {
          // Arreglo #10: al terminar el registro se pasa directo a la
          // pantalla de entrar, con el correo ya escrito y el paso siguiente
          // explicado en lenguaje claro.
          setAuthMode('login');
          // Ronda 4 (punto 15): se anticipa la salida si el correo no
          // llega — el reenvío vive en el intento de inicio de sesión.
          setSuccessMsg(t('auth_cuenta_creada', 'Cuenta creada. Te enviamos un correo: toca el enlace de confirmación y luego inicia sesión aquí con tu correo y contraseña. Si el correo no llega, no te preocupes: al intentar iniciar sesión aquí mismo podrás reenviarlo con un botón.'));
        }

      } else if (authMode === 'forgot') {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(userData.email, {
          redirectTo: window.location.origin, // Esto es vital para que regrese aquí
        });
        if (resetError) throw resetError;
        setSuccessMsg(t('auth_enlace_enviado', '¡Enlace enviado! Revisa tu bandeja de entrada.'));

      } else if (authMode === 'reset') {
        // --- AQUÍ ES DONDE SE CAMBIA LA CONTRASEÑA REALMENTE ---
        if (userData.password !== userData.confirmPassword) {
          throw new Error(t('auth_pass_no_coinciden', 'Las contraseñas no coinciden'));
        }
        const { error: updateError } = await supabase.auth.updateUser({
          password: userData.password
        });
        if (updateError) throw updateError;
        setSuccessMsg(t('auth_pass_actualizada', '¡Contraseña actualizada! Ya puedes iniciar sesión.'));
        setAuthMode('login');
      }
    } catch (err) {
      // Arreglo #10 + ronda 2 (#10): TODOS los errores en español claro
      // y accionable, nunca el mensaje crudo en inglés de Supabase. La
      // lista es finita, así que al final hay un RESPALDO genérico: si
      // ningún patrón coincide, jamás se muestra el texto crudo.
      const crudo = err.message || '';
      let msg = null;
      if (crudo.includes("Invalid login")) msg = t('auth_login_invalido', 'Correo o contraseña incorrectos. Revisa que estén bien escritos e inténtalo de nuevo.');
      else if (crudo.includes("Email not confirmed")) { msg = t('auth_correo_sin_confirmar', 'Tu correo aún no está confirmado. Revisa tu bandeja de entrada (y el spam) y toca el enlace de confirmación que te enviamos al registrarte.'); setCorreoSinConfirmar(true); }
      else if (crudo.includes("User already registered")) msg = t('auth_correo_ya_registrado', 'Este correo ya tiene una cuenta. Inicia sesión o usa «¿Olvidaste tu contraseña?» si no la recuerdas.');
      else if (crudo.includes("Password should be")) msg = t('auth_pass_corta_p', 'La contraseña debe tener al menos 6 caracteres.');
      else if (crudo.includes("Unable to validate email") || crudo.includes("invalid format")) msg = t('auth_correo_invalido', 'Ese correo no se ve válido. Revisa que tenga la forma nombre@correo.com.');
      else if (crudo.includes("rate limit") || crudo.includes("Rate limit") || crudo.includes("over_email_send_rate_limit") || crudo.includes("email rate limit")) msg = t('auth_demasiados_intentos', 'Hiciste demasiados intentos seguidos o pediste demasiados correos. Espera unos minutos e inténtalo de nuevo.');
      else if (crudo.includes("Failed to fetch") || crudo.includes("NetworkError") || crudo.includes("fetch failed")) msg = t('auth_sin_conexion', 'Sin conexión: revisa tu internet e inténtalo de nuevo. No se perdió nada.');
      else if (crudo.includes("JWT expired") || crudo.includes("Token has expired") || crudo.includes("token is expired")) msg = t('auth_sesion_vencida', 'Tu sesión venció. Vuelve a iniciar sesión para continuar.');
      else if (crudo.includes("User not found")) msg = t('auth_cuenta_no_existe', 'No existe una cuenta con ese correo. Revisa que esté bien escrito o regístrate primero.');
      else if (crudo && (crudo === t('auth_pass_corta', 'La contraseña debe tener al menos 6 caracteres') || crudo === t('auth_pass_no_coinciden_largo', 'Las contraseñas no coinciden. Escríbelas iguales en los dos campos.') || crudo === t('auth_pass_no_coinciden', 'Las contraseñas no coinciden'))) msg = crudo; // errores propios de la app, ya traducidos al lanzarse
      else if (crudo && /[áéíóúñ¿¡]/i.test(crudo)) msg = crudo; // ya viene en español (errores propios de la app, p. ej. «Las contraseñas no coinciden»)
      if (!msg) msg = t('auth_error_generico', 'Algo salió mal y no pudimos completar la acción. Revisa tu conexión e inténtalo de nuevo; si sigue pasando, cierra sesión y vuelve a entrar.');
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-emerald-900/95 overflow-hidden">
      <div className="w-full max-w-sm bg-white rounded-[3rem] shadow-2xl p-6 sm:p-10 relative z-10">

        {/* Ronda 12 (punto 7): idioma ES/EN en la puerta de entrada —
            el acceso y el registro se pueden leer en inglés sin tener
            que entrar primero a la app. */}
        <div className="flex justify-end mb-2">
          <div className="flex bg-gray-100 p-1 rounded-lg" role="group" aria-label={t('aj_idioma', 'Idioma')}>
            <button type="button" onClick={() => cambiarIdioma('es')} className={`px-3 py-1 rounded-md text-[11px] font-black transition-all ${i18n.language === 'es' ? 'bg-white text-emerald-800 shadow' : 'text-gray-500'}`}>ES</button>
            <button type="button" onClick={() => cambiarIdioma('en')} className={`px-3 py-1 rounded-md text-[11px] font-black transition-all ${i18n.language === 'en' ? 'bg-white text-emerald-800 shadow' : 'text-gray-500'}`}>EN</button>
          </div>
        </div>

        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4 text-emerald-600 shadow-inner">
            <Lock size={28} />
          </div>
          <h2 className="text-2xl font-black text-gray-800">
            NUTRI <span className="text-emerald-500">HEALTH</span>
          </h2>
          <p className="text-xs font-bold text-gray-400 mt-1 uppercase tracking-widest">
            {authMode === 'reset' ? t('reset_title', 'Nueva Contraseña') : authMode === 'forgot' ? t('auth_sub_recuperar', 'Recuperar') : authMode === 'register' ? t('auth_sub_registro', 'Crear Cuenta') : t('auth_sub_acceso', 'Acceso Clínico')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">

          {/* Input de Nombre (Solo visible en registro) */}
          {authMode === 'register' && (
            <div>
              {/* Ronda 6 (punto 4): etiqueta FIJA sobre el campo, no
                  solo el texto de ejemplo que se borra al escribir. */}
              <label className="block text-xs font-bold text-gray-500 mb-1 ml-1">{t('auth_lab_nombre', 'Nombre profesional')}</label>
              <input
                type="text"
                placeholder={t('auth_ph_nombre', 'Tu Nombre Profesional')}
                className="w-full p-4 rounded-xl border-2 border-gray-50 bg-gray-50 text-center"
                value={userData.name}
                onChange={e => setUserData({ ...userData, name: e.target.value })}
              />
              {/* Ronda 5 (punto 12): el campo se explica en el momento
                  de capturarlo, no después de ver el primer PDF. */}
              <p className="text-[11px] text-gray-400 font-bold text-center mt-1.5">{t('auth_nombre_nota', 'Este nombre encabeza los PDF de tus pacientes.')}</p>
            </div>
          )}

          {authMode !== 'reset' && (
            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1 ml-1">{t('auth_lab_correo', 'Correo electrónico')}</label>
              <input
                type="email"
                placeholder={authMode === 'forgot' ? t('auth_ph_correo_escribe', 'Escribe tu correo...') : t('auth_ph_correo', 'Tu correo registrado')}
                className="w-full p-4 rounded-xl border-2 border-gray-50 bg-gray-50 text-center"
                value={userData.email}
                onChange={e => setUserData({ ...userData, email: e.target.value })}
              />
            </div>
          )}

          {authMode !== 'forgot' && (
            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1 ml-1">{authMode === 'reset' ? t('auth_lab_nueva_pass', 'Nueva contraseña') : t('contrasena', 'Contraseña')}</label>
              <div className="relative">
              <input
                type={((authMode === 'reset' || authMode === 'register') ? verPasswords : verPassword) ? "text" : "password"}
                placeholder={authMode === 'reset' ? t('reset_title', 'Nueva Contraseña') : t('contrasena', 'Contraseña')}
                className="w-full p-4 rounded-xl border-2 border-gray-50 bg-gray-50 text-center pr-12"
                value={userData.password}
                onChange={e => setUserData({ ...userData, password: e.target.value })}
              />
              {!(authMode === 'reset' || authMode === 'register') && (
              <button
                type="button"
                onClick={() => setVerPassword(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-emerald-600"
                title={verPassword ? t('auth_ocultar_pass', 'Ocultar contraseña') : t('auth_ver_pass', 'Ver contraseña')}
                aria-label={verPassword ? t('auth_ocultar_pass', 'Ocultar contraseña') : t('auth_ver_pass', 'Ver contraseña')}
              >
                {verPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
              )}
              </div>
            </div>
          )}

          {/* Ronda 8 (punto 11) + Ronda 9 (punto 5): un solo control para
              ver u ocultar AMBAS contraseñas a la vez, ENTRE los dos
              campos — visible ya al escribir la primera contraseña, no
              recién al llegar al final del formulario. Ronda 11: la
              etiqueta también alterna («Mostrar» ↔ «Ocultar»). */}
          {(authMode === 'reset' || authMode === 'register') && (
            <button
              type="button"
              onClick={() => setVerPasswords(v => !v)}
              className="flex items-center justify-center gap-2 w-full text-xs font-bold text-gray-500 hover:text-emerald-600 transition-colors py-1"
              aria-pressed={verPasswords}
            >
              {verPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />} {verPasswords ? t('auth_ocultar_passwords', 'Ocultar contraseñas') : t('auth_mostrar_passwords', 'Mostrar contraseñas')}
            </button>
          )}

          {(authMode === 'reset' || authMode === 'register') && (
            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1 ml-1">{authMode === 'reset' ? t('auth_lab_confirma_nueva', 'Confirma tu nueva contraseña') : t('auth_lab_confirma', 'Confirma tu contraseña')}</label>
              <div className="relative">
              <input
                type={verPasswords ? "text" : "password"}
                placeholder={authMode === 'reset' ? t('auth_ph_confirmar_nueva', 'Confirmar Nueva Contraseña') : t('auth_ph_confirmar', 'Confirma tu contraseña')}
                className="w-full p-4 rounded-xl border-2 border-gray-50 bg-gray-50 text-center"
                value={userData.confirmPassword}
                onChange={e => setUserData({ ...userData, confirmPassword: e.target.value })}
              />
              </div>
            </div>
          )}

          {/* Arreglo #10: errores y avisos en letra legible (12 px), sin gritar en mayúsculas */}
          {error && <p className="text-red-600 text-xs font-bold text-center leading-relaxed bg-red-50 p-3 rounded-lg">{error}</p>}
          {successMsg && <p className="text-emerald-700 text-xs font-bold text-center leading-relaxed bg-emerald-50 p-3 rounded-lg">{successMsg}</p>}

          {/* Ronda 3 (#7): con el error de correo no confirmado, el botón
              para reenviar el correo va JUNTO al error, no escondido. */}
          {correoSinConfirmar && authMode === 'login' && (
            <button
              type="button"
              onClick={reenviarConfirmacion}
              disabled={reenviandoCorreo}
              className="w-full py-3 bg-white text-emerald-700 font-black rounded-xl border-2 border-emerald-600 hover:bg-emerald-50 transition-all disabled:opacity-60"
            >
              {reenviandoCorreo ? t('auth_reenviando', 'Reenviando…') : t('auth_reenviar_correo', 'Reenviar correo de confirmación')}
            </button>
          )}

          <button type="submit" disabled={isLoading} className="w-full py-4 bg-emerald-600 text-white font-black rounded-xl shadow-lg hover:bg-emerald-700 transition-all">
            {isLoading ? '...' : authMode === 'reset' ? t('auth_guardar_cambios', 'GUARDAR CAMBIOS') : authMode === 'forgot' ? t('auth_enviar_enlace', 'ENVIAR ENLACE') : authMode === 'register' ? t('auth_registrarme', 'REGISTRARME') : t('auth_continuar', 'CONTINUAR')}
          </button>
        </form>

        {/* EL FOOTER INTELIGENTE */}
        <div className="mt-6 text-center border-t border-gray-100 pt-4 flex flex-col gap-3">
          {authMode === 'login' ? (
            <>
              <button type="button" onClick={() => { setAuthMode('forgot'); setError(''); setSuccessMsg(''); setCorreoSinConfirmar(false); }} className="text-xs font-bold text-gray-400 hover:text-emerald-600 transition-colors">
                {t('olvidaste_pass', '¿Olvidaste tu contraseña?')}
              </button>
              <div className="text-xs font-medium text-gray-400">
                {t('no_tienes_cuenta', '¿No tienes cuenta?')} <button type="button" onClick={() => { setAuthMode('register'); setError(''); setSuccessMsg(''); setCorreoSinConfirmar(false); }} className="font-bold text-emerald-500 uppercase tracking-wide">{t('registrate', 'Regístrate')}</button>
              </div>
              {onBack && (
                <button type="button" onClick={onBack} className="text-[10px] font-black text-gray-400 hover:text-emerald-600 transition-colors uppercase tracking-widest">
                  {t('auth_volver_portada', '← Volver a la portada')}
                </button>
              )}
            </>
          ) : (
            <button type="button" onClick={() => { setAuthMode('login'); setError(''); setSuccessMsg(''); setCorreoSinConfirmar(false); }} className="text-[10px] font-black text-gray-400 hover:text-emerald-600 transition-colors uppercase tracking-widest">
              {t('auth_volver_inicio', '← Volver al inicio')}
            </button>
          )}
        </div>

      </div>
    </div>
  );
};

// --- BLOQUEO CON NIP ---
// Bloquear NO cierra la sesión de Supabase: solo oculta la app tras un NIP de
// 4 dígitos para volver rápido sin escribir correo y contraseña.
// El NIP se guarda SOLO con hash (SHA-256 + sal aleatoria), nunca en texto
// plano, asociado a la cuenta (userId) en este dispositivo (localStorage).
const nipStorageKey = (userId) => `nutri_nip_${userId || 'anon'}`;

const nipHash = async (nip, salt) => {
  if (window.crypto && crypto.subtle) {
    const data = new TextEncoder().encode(`${salt}:${nip}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  // Respaldo para contextos sin crypto.subtle (no debería ocurrir en https)
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  const texto = `${salt}:${nip}`;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `fb${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
};

const leerNipGuardado = (userId) => {
  try {
    const raw = localStorage.getItem(nipStorageKey(userId));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};

const guardarNip = async (userId, nip) => {
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b => b.toString(16).padStart(2, '0')).join('');
  const hash = await nipHash(nip, salt);
  localStorage.setItem(nipStorageKey(userId), JSON.stringify({ salt, hash }));
};

const verificarNip = async (userId, nip) => {
  const guardado = leerNipGuardado(userId);
  if (!guardado || !guardado.salt || !guardado.hash) return false;
  return (await nipHash(nip, guardado.salt)) === guardado.hash;
};

// Ronda 14 (punto 2): la pantalla de bloqueo NO muestra el correo
// completo de la cuenta (queda a la vista de quien pase frente al
// aparato del mostrador). Se enmascara: primeras letras + dominio.
// Ronda 16 (punto 8): el enmascarado se endurece. Con un nombre de
// usuario de 1 o 2 letras, mostrar «las dos primeras» lo revelaba
// COMPLETO, y el dominio siempre iba íntegro. Ahora: nombre de 1
// letra no muestra ninguna; de 2, solo la primera; de 3 o más, las
// dos primeras. Del dominio solo se ve la primera letra de su
// primera parte y la extensión final (.com, .mx, .test…):
// «e2***@g***.com». El dueño sigue reconociendo su cuenta sin que
// la dirección quede expuesta en el mostrador.
const enmascararCorreo = (correo) => {
  const partes = String(correo || '').split('@');
  if (partes.length !== 2 || !partes[1]) return '***';
  const local = partes[0];
  const visibleLocal = local.length <= 1 ? '' : local.length === 2 ? local.slice(0, 1) : local.slice(0, 2);
  const dominioPartes = partes[1].split('.');
  const dominioVisible = dominioPartes.length > 1
    ? `${dominioPartes[0].slice(0, 1)}***.${dominioPartes[dominioPartes.length - 1]}`
    : `${dominioPartes[0].slice(0, 1)}***`;
  return `${visibleLocal}***@${dominioVisible}`;
};

// Pantalla de bloqueo: pide el NIP del usuario actual. Tras 5 intentos
// fallidos sale del bloqueo y exige el ingreso completo (correo + contraseña).
const PantallaBloqueo = ({ email, userId, onUnlock, onUsePassword, onSignOut }) => {
  const { t } = useTranslation();
  const [nip, setNip] = useState('');
  const [intentos, setIntentos] = useState(0);
  const [error, setError] = useState('');
  const [verificando, setVerificando] = useState(false);

  const intentarDesbloqueo = async (e) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(nip) || verificando) return;
    setVerificando(true);
    const ok = await verificarNip(userId, nip);
    if (ok) { onUnlock(); return; }
    const nuevosIntentos = intentos + 1;
    setIntentos(nuevosIntentos);
    setNip('');
    setVerificando(false);
    if (nuevosIntentos >= 5) {
      // Demasiados intentos fallidos: se abandona el bloqueo y se pide el
      // ingreso completo con correo y contraseña.
      onUsePassword();
      return;
    }
    setError(t('nip_incorrecto', 'NIP incorrecto. Te quedan {{restantes}} intento(s).', { restantes: 5 - nuevosIntentos }));
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-emerald-900/95 overflow-hidden">
      <div className="w-full max-w-sm bg-white rounded-[3rem] shadow-2xl p-6 sm:p-10 relative z-10">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4 text-emerald-600 shadow-inner">
            <Lock size={28} />
          </div>
          <h2 className="text-2xl font-black text-gray-800">
            NUTRI <span className="text-emerald-500">HEALTH</span>
          </h2>
          <p className="text-xs font-bold text-gray-400 mt-1 uppercase tracking-widest">{t('nip_pantalla_bloqueada', 'Pantalla bloqueada')}</p>
          {email && <p className="text-xs font-medium text-gray-500 mt-3">{enmascararCorreo(email)}</p>}
          <p className="text-xs text-gray-400 mt-1">{t('nip_escribe', 'Escribe tu NIP de 4 dígitos para desbloquear.')}</p>
        </div>

        <form onSubmit={intentarDesbloqueo} className="space-y-4">
          <input
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={4}
            placeholder="••••"
            className="w-full p-4 rounded-xl border-2 border-gray-50 bg-gray-50 text-center text-2xl tracking-[0.5em] font-black"
            value={nip}
            onChange={e => setNip(e.target.value.replace(/\D/g, '').slice(0, 4))}
            autoFocus
          />
          {error && <p className="text-red-500 text-xs font-bold text-center">{error}</p>}
          <button type="submit" disabled={verificando || nip.length !== 4} className="w-full py-4 bg-emerald-600 text-white font-black rounded-xl shadow-lg hover:bg-emerald-700 transition-all disabled:opacity-50">
            {verificando ? '...' : t('nip_desbloquear', 'DESBLOQUEAR')}
          </button>
        </form>

        <div className="mt-6 text-center border-t border-gray-100 pt-4 flex flex-col gap-3">
          <button type="button" onClick={onUsePassword} className="text-xs font-bold text-gray-400 hover:text-emerald-600 transition-colors">
            {t('nip_olvide', '¿No recuerdas tu NIP? Usa tu contraseña')}
          </button>
          <button type="button" onClick={onSignOut} className="text-[10px] font-black text-gray-400 hover:text-red-500 transition-colors uppercase tracking-widest">
            {t('ui_cerrar_sesion', 'Cerrar sesión')}
          </button>
        </div>
      </div>
    </div>
  );
};

// Caché local de la biblioteca (recetas, plantillas, menús, notas y rutinas)
// separada por cuenta: la fuente de verdad es la tabla `biblioteca` de
// Supabase; esta caché solo acelera la primera pintura de cada cuenta y
// nunca se comparte entre cuentas del mismo navegador.
const leerCacheBiblioteca = (userId, legacyKey, defecto) => {
  try {
    const raw = localStorage.getItem(`${legacyKey}_${userId || 'anon'}`);
    return raw ? JSON.parse(raw) : defecto;
  } catch (e) { return defecto; }
};

function MainApp({ externoEmail, userId, onLogout }) {
  const { t, i18n } = useTranslation();
  const cambiarIdioma = (lng) => i18n.changeLanguage(lng);

  // Contexto Google Play (TWA): oculta todo enlace de pago de Mercado Pago
  const esContextoPlay = useContextoPlay();

  // --- VARIABLES FALTANTES DE RECETAS Y PLANTILLAS ---
  const [newRecipeTitle, setNewRecipeTitle] = useState('');
  const [newRecipeContent, setNewRecipeContent] = useState('');
  const [newTemplateName, setNewTemplateName] = useState('');


  // Control de suscripción real desde Supabase
  const [suscripcionActiva, setSuscripcionActiva] = useState(false);
  const [planActual, setPlanActual] = useState(null);


  // --- 1. ACCESO, SEGURIDAD Y SaaS (SUPABASE + LLAVE MAESTRA) ---
  const [accesoPermitido, setAccesoPermitido] = useState(null); // Empezamos en null para que muestre "Verificando..."
  // Arreglo #5: el «porqué» del acceso (prueba activa / plan vencido /
  // prueba terminada) para que el muro de pago explique el caso real.
  const [infoAcceso, setInfoAcceso] = useState(null);
  const [showPlanesModal, setShowPlanesModal] = useState(false);
  // Ronda 3 (#4): aviso de herramienta bloqueada por el Plus — ya no es un
  // «Requiere Plan Plus.» seco: explica qué incluye el Plus y abre la
  // comparativa de planes desde ahí mismo.
  const [showPlusInfo, setShowPlusInfo] = useState(false);
  const [showAjustesAvanzados, setShowAjustesAvanzados] = useState(false);
  const [usuarioEmail, setUsuarioEmail] = useState(externoEmail || "");
  const [hasPlusPlan, setHasPlusPlan] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(true); // Si MainApp se montó, es porque ya está autenticado

  // --- BLOQUEO CON NIP Y CIERRE DE SESIÓN REAL ---
  const [isLocked, setIsLocked] = useState(false);
  const [showNipSetup, setShowNipSetup] = useState(false);
  const [nipNuevo, setNipNuevo] = useState('');
  const [nipConfirmacion, setNipConfirmacion] = useState('');
  const [nipSetupError, setNipSetupError] = useState('');

  // Cierre de sesión REAL: signOut en Supabase + limpiar el estado de la app.
  // destino: 'landing' (portada) o 'login' (ingreso completo directo).
  const cerrarSesionReal = async (destino = 'landing') => {
    // Ronda 9 (punto 3): los borrados en ventana se EJECUTAN antes de
    // salir, con la sesión aún viva; no quedan esperando en el limbo.
    try { await vaciarBorradosPendientes(); } catch (e) { /* los que fallen quedan persistidos para el próximo ingreso */ }
    try { await supabase.auth.signOut(); } catch (e) { /* la limpieza local va igual abajo */ }
    localStorage.removeItem('nutri_auth');
    if (onLogout) {
      onLogout(destino);
    } else {
      window.location.reload();
    }
  };

  const handleCerrarSesion = () => cerrarSesionReal('landing');

  // Bloquear: la sesión sigue viva; solo se oculta la app tras el NIP.
  // Si aún no hay NIP en este dispositivo, primero se crea (con confirmación).
  const handleBloquear = () => {
    if (leerNipGuardado(userId)) {
      setIsLocked(true);
    } else {
      setNipNuevo('');
      setNipConfirmacion('');
      setNipSetupError('');
      setShowNipSetup(true);
    }
  };

  const handleCrearNipYBloquear = async (e) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(nipNuevo)) { setNipSetupError(t('nip_err_4', 'El NIP debe tener exactamente 4 dígitos.')); return; }
    if (nipNuevo !== nipConfirmacion) { setNipSetupError(t('nip_err_coinciden', 'Los NIP no coinciden. Escríbelo dos veces igual.')); return; }
    await guardarNip(userId, nipNuevo);
    setShowNipSetup(false);
    setIsLocked(true);
  };
  // 1. NUEVOS ESTADOS PARA EL BOTÓN "S" 
  const [diasTrialRestantes, setDiasTrialRestantes] = useState(0);
  const [mostrarInfoTrial, setMostrarInfoTrial] = useState(false);
  // ESTADO PARA LA ANIMACIÓN DE PAGO 
  const [isRedirectingToPay, setIsRedirectingToPay] = useState(false);

  // --- 2. HISTORIAL Y BUSCADOR INTELIGENTE ---
  const [historyData, setHistoryData] = useState(() => {
    // Caché del historial POR CUENTA: en un mismo dispositivo, cada nutriólogo
    // solo puede ver los pacientes de su propia cuenta (antes la clave era
    // compartida y otra cuenta veía el caché de la anterior).
    try { localStorage.removeItem('nutri_history_cache'); } catch (e) {}
    try { return JSON.parse(localStorage.getItem(`nutri_history_cache_${userId}`)) || []; } catch (e) { return []; }
  });
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  // Ronda 2 (N4): false hasta que la PRIMERA descarga completa del
  // historial termina; mientras tanto, lo visible puede ser solo la
  // caché local (últimos 30) y exportar daría un archivo parcial.
  const [historialListo, setHistorialListo] = useState(false);
  // Ronda 3 (hallazgo 1): true cuando la ÚLTIMA descarga del historial
  // falló (red/Supabase). Mientras esté activo NO se pisa la lista ni la
  // caché con un resultado vacío: se conserva lo que haya (última copia
  // buena) y se muestra el aviso con «Reintentar». Solo una descarga
  // exitosa lo apaga.
  const [historialError, setHistorialError] = useState(false);
  // Modo offline: true cuando la descarga falló PERO en pantalla hay una
  // copia válida (la caché de este dispositivo o la última descarga
  // buena). El aviso pasa a ser «estás viendo tu copia local», distinto
  // del error de descarga (que queda para cuando no hay NADA que ver).
  const [historialOffline, setHistorialOffline] = useState(false);
  // Crecimiento: la carga inicial del historial es una VENTANA (los 200
  // registros más recientes); el resto llega en segundo plano o con el
  // botón «Cargar más». hayMasHistorial = la ventana aún no es todo.
  // historialListo conserva su significado (N4): SOLO es true con el
  // historial COMPLETO descargado — el exportador sigue bloqueado
  // hasta entonces, para no entregar archivos parciales en silencio.
  const [hayMasHistorial, setHayMasHistorial] = useState(false);
  // Agendas ligeras de TODA la cuenta (solo folio, nombre, fechas y
  // portionsJSON — sin foto ni el resto de `datos`): con ellas, la cita
  // vigente de un paciente antiguo fuera de la ventana no se pierde en
  // «Citas de hoy» ni en el Mini Calendario.
  const [agendasLigeras, setAgendasLigeras] = useState([]);
  const [historySearchTerm, setHistorySearchTerm] = useState('');
  const [historyViewMode, setHistoryViewMode] = useState('pacientes');
  const [patientSuggestions, setPatientSuggestions] = useState([]);
  const [showPatientSuggestions, setShowPatientSuggestions] = useState(false);
  const [currentRecordId, setCurrentRecordId] = useState(null);
  // Modo offline: si el expediente en pantalla es un registro creado sin
  // conexión que aún vive solo en este dispositivo, aquí va su idLocal
  // (su identidad hasta que el servidor lo adopte y le dé dbId y folio
  // reales). Mientras exista, guardar sigue siendo una INSERCIÓN.
  const [pendienteLocalId, setPendienteLocalId] = useState(null);
  const [patientToDelete, setPatientToDelete] = useState(null);
  // Identidad y folio del expediente en curso (arreglos #3 y #6):
  // - pacienteUidActual: uid estable del paciente (real si es nuevo; el
  //   nombre normalizado si viene de un registro anterior, para no partirlo).
  // - fechaConsultaActual: fecha ISO del registro cargado; al editar NO se
  //   mueve (solo se anota modificadoEn). Una consulta nueva usa hoy.
  // - folioActual: folio secuencial DENTRO de esta cuenta.
  const [pacienteUidActual, setPacienteUidActual] = useState(null);
  const [fechaConsultaActual, setFechaConsultaActual] = useState(() => hoyISO());
  const [folioActual, setFolioActual] = useState(null);
  const [creadoEnActual, setCreadoEnActual] = useState(null);

  // --- 3. CORAZÓN CLÍNICO (PACIENTE, ANTROPOMETRÍA E ISAK) ---
  // Arreglo #1: el paciente nuevo nace SIN valores inventados. Edad, género,
  // peso y talla van vacíos («sin capturar») hasta que el nutriólogo los
  // capture; los cálculos se marcan como pendientes mientras falten.
  const [patient, setPatient] = useState({
    nombre: '', edad: '', genero: '', peso: '', talla: '', motivoConsulta: '', suplementos: '', foto: ''
  });
  const [antropo, setAntropo] = useState({
    pliegueTri: '', pliegueSub: '', pliegueSupra: '', pliegueBici: '',
    pliegueSupraespinal: '', pliegueAbdominal: '', pliegueMuslo: '', plieguePantorrilla: '',
    circBrazo: '', circBrazoFlex: '', circCintura: '', circCadera: '', circPantorrilla: '',
    diamMuneca: '', diamHumero: '', diamFemur: ''
  });
  const [energySettings, setEnergySettings] = useState({ formula: 'harris', af: 10, eta: 10 });
  const [macros, setMacros] = useState({ protPercent: 20, lipPercent: 25, hcPercent: 55 });
  const [portions, setPortions] = useState(Object.keys(SMAE).reduce((acc, key) => ({ ...acc, [key]: 0 }), {}));
  const [distribution, setDistribution] = useState(Object.keys(SMAE).reduce((acc, key) => ({ ...acc, [key]: { des: 0, col1: 0, com: 0, col2: 0, cen: 0 } }), {}));
  const [medicalHistory, setMedicalHistory] = useState(DEFAULT_MEDICAL_HISTORY);

  // --- 4. LIBRERÍAS, RECETARIOS Y MENÚS ---
  const [menuText, setMenuText] = useState('');
  const [menuText2, setMenuText2] = useState('');
  const [notesText, setNotesText] = useState('');
  const [groceryListText, setGroceryListText] = useState('');
  const [groceryListText2, setGroceryListText2] = useState('');
  const [menuOptionsCount, setMenuOptionsCount] = useState(1);
  const [menuLibrary, setMenuLibrary] = useState(() => leerCacheBiblioteca(userId, 'nutri_menu_library', { 'KETO': [], 'VEGAN': [], 'GENERAL': [] }));
  const [notesLibrary, setNotesLibrary] = useState(() => leerCacheBiblioteca(userId, 'nutri_notes_library', { 'DIGESTIÓN': [], 'DEPORTE': [], 'GENERAL': [] }));
  const [globalRecipes, setGlobalRecipes] = useState(() => leerCacheBiblioteca(userId, 'nutri_recipes', []));
  const [savedTemplates, setSavedTemplates] = useState(() => leerCacheBiblioteca(userId, 'nutri_templates', []));

  // --- 5. MÓDULO DE ENTRENAMIENTO PLUS (CLOUD SYNC) ---
  const [workoutLibrary, setWorkoutLibrary] = useState(() => leerCacheBiblioteca(userId, 'nutri_workout_library_v4', { 'PIERNA': [], 'BRAZO': [], 'ESPALDA': [], 'PECHO': [], 'GENERAL': [] }));
  const [selectedFolder, setSelectedFolder] = useState('PIERNA');
  const [newRoutineName, setNewRoutineName] = useState('');
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [expandedTemplates, setExpandedTemplates] = useState({});
  const [editingFolder, setEditingFolder] = useState(null);
  const [editingFolderName, setEditingFolderName] = useState('');

  // --- BIBLIOTECA EN LA NUBE (tabla `biblioteca`, una fila por tipo y cuenta) ---
  // Recetas, plantillas, menús, notas y rutinas viven en Supabase con RLS por
  // usuario: siguen a la cuenta entre equipos y NO se comparten entre cuentas
  // del mismo navegador. La caché local queda separada por cuenta.
  const BIBLIOTECA_TIPOS = [
    { tipo: 'recetas', key: 'nutri_recipes' },
    { tipo: 'plantillas', key: 'nutri_templates' },
    { tipo: 'menus', key: 'nutri_menu_library' },
    { tipo: 'notas', key: 'nutri_notes_library' },
    { tipo: 'rutinas', key: 'nutri_workout_library_v4' },
  ];
  // --- Biblioteca en la nube con sincronización VISIBLE (ronda 2, N5) ---
  // Antes el guardado era «fire-and-forget»: si la subida fallaba solo
  // quedaba un console.error y al entrar desde otro equipo la nube
  // pisaba lo local sin avisar. Ahora: (a) cada subida verifica la
  // versión (actualizado_en) que esta sesión conocía; si la nube trae
  // una más nueva, hay CONFLICTO visible y el nutriólogo decide qué
  // queda; (b) si la subida falla, el dato queda en una cola persistida
  // por cuenta y se reintenta solo (al volver la conexión y cada 30 s);
  // (c) una franja en el panel lateral muestra el estado de la sync.
  const [biblioSync, setBiblioSync] = useState({ estado: 'ok', mensaje: '' });
  const biblioVersionRef = useRef({});   // tipo -> actualizado_en conocido de la nube
  const biblioPendientesRef = useRef({}); // tipo -> datos aún no subidos
  const biblioEditadosRef = useRef({});  // tipo -> true si se editó en esta sesión
  const biblioDatosRef = useRef({});     // tipo -> últimos datos locales
  const BIBLIO_SETTERS = { recetas: setGlobalRecipes, plantillas: setSavedTemplates, menus: setMenuLibrary, notas: setNotesLibrary, rutinas: setWorkoutLibrary };
  const BIBLIO_KEYS = { recetas: 'nutri_recipes', plantillas: 'nutri_templates', menus: 'nutri_menu_library', notas: 'nutri_notes_library', rutinas: 'nutri_workout_library_v4' };

  const persistirBiblioPendientes = () => {
    try {
      const clave = `nutri_biblio_pendientes_${userId}`;
      if (Object.keys(biblioPendientesRef.current).length > 0) localStorage.setItem(clave, JSON.stringify(biblioPendientesRef.current));
      else localStorage.removeItem(clave);
    } catch (e) { /* sin almacenamiento */ }
  };

  const subirBiblioteca = async (tipo, datos, forzar = false) => {
    if (!userId) return false;
    try {
      if (!forzar) {
        // Control de versión: si la nube cambió desde otra sesión, no se pisa.
        const { data: fila, error: errSel } = await supabase.from('biblioteca').select('actualizado_en').eq('user_id', userId).eq('tipo', tipo).maybeSingle();
        if (errSel) throw errSel;
        const versionNube = fila?.actualizado_en || null;
        const versionConocida = biblioVersionRef.current[tipo] ?? null;
        if (versionNube && versionNube !== versionConocida) {
          biblioPendientesRef.current[tipo] = datos;
          persistirBiblioPendientes();
          setBiblioSync({ estado: 'conflicto', mensaje: t('biblio_conflicto', 'Tu biblioteca cambió en otro dispositivo. Revisa el aviso en el panel de herramientas para decidir qué versión queda.') });
          return false;
        }
      }
      const ahora = new Date().toISOString();
      const { error } = await supabase.from('biblioteca').upsert({ user_id: userId, tipo, datos, actualizado_en: ahora }, { onConflict: 'user_id,tipo' });
      if (error) throw error;
      biblioVersionRef.current[tipo] = ahora;
      delete biblioPendientesRef.current[tipo];
      persistirBiblioPendientes();
      setBiblioSync(prev => (Object.keys(biblioPendientesRef.current).length === 0 && prev.estado !== 'conflicto') ? { estado: 'ok', mensaje: '' } : prev);
      return true;
    } catch (e) {
      console.error('Error al guardar la biblioteca en la nube:', e);
      biblioPendientesRef.current[tipo] = datos;
      persistirBiblioPendientes();
      setBiblioSync({ estado: 'pendiente', mensaje: t('biblio_no_subio', 'La biblioteca no se pudo subir (sin conexión o error de la nube). Quedó guardada en este dispositivo y se subirá sola en cuanto se pueda.') });
      return false;
    }
  };

  const guardarBiblioteca = (tipo, legacyKey, datos) => {
    try { localStorage.setItem(`${legacyKey}_${userId || 'anon'}`, JSON.stringify(datos)); } catch (e) { /* sin almacenamiento */ }
    biblioDatosRef.current[tipo] = datos;
    if (!userId) return;
    biblioEditadosRef.current[tipo] = true;
    setBiblioSync(prev => prev.estado === 'conflicto' ? prev : { estado: 'guardando', mensaje: t('biblio_subiendo', 'Subiendo tu biblioteca a la nube…') });
    subirBiblioteca(tipo, datos);
  };

  // Reintento de la cola pendiente: al cargar la sesión, al volver la
  // conexión y cada 30 s mientras haya algo pendiente.
  useEffect(() => {
    if (!userId) return;
    try {
      const guardados = JSON.parse(localStorage.getItem(`nutri_biblio_pendientes_${userId}`) || '{}');
      Object.entries(guardados || {}).forEach(([tipo, datos]) => { if (!(tipo in biblioPendientesRef.current)) biblioPendientesRef.current[tipo] = datos; });
      if (Object.keys(biblioPendientesRef.current).length > 0) setBiblioSync({ estado: 'pendiente', mensaje: t('biblio_pendientes', 'Hay cambios de tu biblioteca pendientes de subir: se reintentan solos.') });
    } catch (e) { /* sin pendientes */ }
    const reintentar = () => { Object.entries(biblioPendientesRef.current).forEach(([tipo, datos]) => subirBiblioteca(tipo, datos)); };
    const id = setInterval(() => { if (Object.keys(biblioPendientesRef.current).length > 0) reintentar(); }, 30000);
    window.addEventListener('online', reintentar);
    return () => { clearInterval(id); window.removeEventListener('online', reintentar); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // --- MODO OFFLINE: COLA DE REGISTROS DE PACIENTES ---
  // Mismo patrón probado de la biblioteca (N5), extendido a los
  // registros de pacientes: si guardar (crear, editar o el guardado
  // rápido de agenda) falla por RED, el registro entra en una cola
  // persistente POR CUENTA (`nutri_registros_pendientes_<userId>`), la
  // lista lo refleja de inmediato con su marca de «pendiente de subir»
  // y la sincronización lo sube sola al volver la conexión (evento
  // online, foco/visibilidad y cada 30 s). La cola es de ESTA cuenta:
  // con otra sesión ni se lee ni se sube — queda esperando a su dueño.
  // Sin duplicados: las ediciones/agendas son UPDATE por dbId
  // (idempotentes) y las altas nuevas se reconcilian por el `idLocal`
  // que viaja dentro de los datos del propio registro.
  const [regSync, setRegSync] = useState({ pendientes: 0, sincronizando: false });
  const [enLinea, setEnLinea] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const regPendientesRef = useRef([]);
  const regSubiendoRef = useRef(false);
  const historialCompletoRef = useRef(false); // ¿ya bajó TODO el historial en esta sesión?
  const cargandoCompletoRef = useRef(false);  // ¿hay una carga completa en curso?
  const historyDataRef = useRef(historyData);
  const pendienteLocalIdRef = useRef(null);
  // Fase Storage: foto del registro abierto en el formulario, en dos
  // versiones — `guardada` (lo que vive en `datos.foto`: referencia o
  // base64 heredado) y `mostrada` (el src visible: la URL firmada
  // temporal de esa referencia). Al guardar sin tocar la foto se
  // restaura `guardada`: la URL temporal NUNCA se persiste.
  const fotoOrigenRef = useRef(null);
  useEffect(() => { historyDataRef.current = historyData; }, [historyData]);
  useEffect(() => { pendienteLocalIdRef.current = pendienteLocalId; }, [pendienteLocalId]);

  useEffect(() => {
    const alConectar = () => setEnLinea(true);
    const alDesconectar = () => setEnLinea(false);
    window.addEventListener('online', alConectar);
    window.addEventListener('offline', alDesconectar);
    return () => { window.removeEventListener('online', alConectar); window.removeEventListener('offline', alDesconectar); };
  }, []);

  const persistirRegPendientes = () => {
    try {
      const clave = `nutri_registros_pendientes_${userId}`;
      if (regPendientesRef.current.length > 0) localStorage.setItem(clave, JSON.stringify(regPendientesRef.current));
      else localStorage.removeItem(clave);
    } catch (e) { /* sin almacenamiento */ }
    setRegSync(prev => ({ ...prev, pendientes: regPendientesRef.current.length }));
  };

  // Encola un guardado que no pudo subir; si ya había una operación con
  // el mismo localId (p. ej. dos ediciones offline del mismo registro),
  // la reemplaza: en la cola siempre manda la versión más reciente.
  const encolarRegistro = (entry) => {
    const idx = regPendientesRef.current.findIndex(x => x.localId === entry.localId);
    if (idx >= 0) regPendientesRef.current[idx] = entry;
    else regPendientesRef.current = [...regPendientesRef.current, entry];
    persistirRegPendientes();
  };

  // La lista (y su caché) reflejan el pendiente al momento: el
  // nutriólogo VE su registro aunque aún no exista en el servidor.
  const reflejarPendienteEnLista = (entry) => {
    const next = fusionarPendientesEnLista(historyDataRef.current, [entry]);
    historyDataRef.current = next;
    setHistoryData(next);
    try { localStorage.setItem(`nutri_history_cache_${userId}`, JSON.stringify(next.slice(0, 30))); } catch (e) { /* sin almacenamiento */ }
  };

  const subirRegistrosPendientes = async () => {
    if (!userId || regSubiendoRef.current) return;
    if (regPendientesRef.current.length === 0) { setRegSync(prev => ({ ...prev, sincronizando: false })); return; }
    regSubiendoRef.current = true;
    setRegSync(prev => ({ ...prev, sincronizando: true }));
    let huboCambios = false;
    try {
      while (regPendientesRef.current.length > 0) {
        let entry = regPendientesRef.current[0];
        try {
          // Fase Storage — paso previo: si la foto viaja como base64
          // temporal en la cola, primero sube a Storage y la entrada
          // queda con la referencia (la versión preparada se persiste
          // en la cola ANTES de seguir: un corte aquí no la pierde).
          // Si la subida falla, el catch de abajo conserva la entrada
          // y se reintenta en el siguiente ciclo, como todo lo demás.
          const entradaPreparada = await prepararEntradaCola(supabase, entry, userId);
          if (entradaPreparada !== entry) {
            entry = entradaPreparada;
            regPendientesRef.current[0] = entry;
            persistirRegPendientes();
          }
          if (entry.op === 'insert') {
            // Reconciliación ANTES de insertar: si un intento anterior
            // sí subió el registro pero la respuesta se perdió, la fila
            // ya existe con este mismo idLocal dentro de sus datos: se
            // adopta tal cual y NO se inserta un duplicado.
            const { data: filas, error: errBusq } = await supabase
              .from('pacientes').select('id, datos')
              .eq('nutriologo_id', userId)
              .eq('paciente_uid', entry.datos.pacienteUid);
            if (errBusq) throw errBusq;
            const existente = (filas || []).find(f => f?.datos?.idLocal === entry.localId);
            let dbIdReal = existente?.id || null;
            let datosFinales = existente?.datos || entry.datos;
            if (!existente) {
              // El folio provisional era solo local: el real lo asigna
              // el servidor (asignar_folio), como en un guardado en línea.
              let folioReal = entry.datos.folio;
              try {
                const maxLocal = historyDataRef.current.reduce((m, r) => Math.max(m, folioDeRegistro(r)), 0);
                const { data: fRpc, error: errFolio } = await supabase.rpc('asignar_folio', { p_minimo: Math.max(0, maxLocal - 1) });
                if (!errFolio && Number.isFinite(Number(fRpc))) folioReal = Number(fRpc);
              } catch (e) { /* se conserva el folio provisional */ }
              const idReal = formatExpedienteId(folioReal);
              datosFinales = { ...entry.datos, folio: folioReal, ID: idReal, id: idReal, registroId: idReal };
              const { data, error } = await supabase.from('pacientes').insert([{
                registro_id: idReal, paciente_uid: entry.datos.pacienteUid,
                nombre: entry.datos.nombre, fecha: entry.datos.fecha,
                datos: datosFinales, nutriologo_id: userId
              }]).select();
              if (error) throw error;
              dbIdReal = data?.[0]?.id || null;
            }
            // Adopción en pantalla: la fila real (dbId y folio del
            // servidor) reemplaza a la local y pierde la marca.
            setHistoryData(prev => prev.map(x => x._localId === entry.localId ? { ...datosFinales, dbId: dbIdReal } : x));
            // Si el formulario muestra justo este registro, su identidad
            // pasa a ser la del servidor.
            if (pendienteLocalIdRef.current === entry.localId) {
              setPendienteLocalId(null);
              if (dbIdReal) setCurrentRecordId(dbIdReal);
              if (datosFinales.folio) setFolioActual(datosFinales.folio);
            }
          } else {
            // update / agenda: UPDATE por dbId — idempotente por
            // naturaleza: reintentarlo jamás duplica nada.
            const cambios = entry.op === 'update'
              ? { nombre: entry.datos.nombre, fecha: entry.datos.fecha, datos: entry.datos, paciente_uid: entry.datos.pacienteUid }
              : { datos: entry.datos };
            const { error } = await supabase.from('pacientes').update(cambios).eq('id', entry.dbId);
            if (error) throw error;
            setHistoryData(prev => prev.map(x => {
              if (x.dbId == null || Number(x.dbId) !== Number(entry.dbId)) return x;
              const { _pendienteSubida, _localId, ...resto } = x;
              return resto;
            }));
          }
          regPendientesRef.current = regPendientesRef.current.slice(1);
          persistirRegPendientes();
          huboCambios = true;
        } catch (e) {
          // Se conserva el orden de la cola: se reanuda en el siguiente
          // reintento automático, sin perder ni adelantar operaciones.
          console.error('Sincronización de registros pendientes: se reintentará sola.', e);
          break;
        }
      }
    } finally {
      regSubiendoRef.current = false;
      setRegSync({ pendientes: regPendientesRef.current.length, sincronizando: false });
      if (huboCambios) fetchHistory(true);
    }
  };

  // Carga la cola persistida de ESTA cuenta al montar y la deja
  // reintentando sola (al volver la conexión, al recuperar el foco y
  // cada 30 s mientras haya pendientes), como la cola de la biblioteca.
  useEffect(() => {
    if (!userId) return;
    try {
      const guardados = JSON.parse(localStorage.getItem(`nutri_registros_pendientes_${userId}`) || '[]');
      if (Array.isArray(guardados)) regPendientesRef.current = guardados;
    } catch (e) { /* cola ilegible: se ignora */ }
    setRegSync(prev => ({ ...prev, pendientes: regPendientesRef.current.length }));
    if (regPendientesRef.current.length > 0) {
      setHistoryData(prev => fusionarPendientesEnLista(prev, regPendientesRef.current));
      subirRegistrosPendientes();
    }
    const reintentar = () => { if (regPendientesRef.current.length > 0) subirRegistrosPendientes(); };
    const alFoco = () => { if (document.visibilityState === 'visible') reintentar(); };
    const id = setInterval(reintentar, 30000);
    window.addEventListener('online', reintentar);
    window.addEventListener('focus', alFoco);
    document.addEventListener('visibilitychange', alFoco);
    return () => { clearInterval(id); window.removeEventListener('online', reintentar); window.removeEventListener('focus', alFoco); document.removeEventListener('visibilitychange', alFoco); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Resolución del conflicto entre dispositivos (la decide el nutriólogo).
  const resolverConflictoBiblioteca = async (usarNube) => {
    if (!userId) return;
    if (usarNube) {
      // Queda lo de la nube: se descarta la cola local y se repinta.
      biblioPendientesRef.current = {};
      persistirBiblioPendientes();
      try {
        const { data } = await supabase.from('biblioteca').select('tipo, datos, actualizado_en').eq('user_id', userId);
        (data || []).forEach(r => {
          biblioVersionRef.current[r.tipo] = r.actualizado_en;
          BIBLIO_SETTERS[r.tipo]?.(r.datos);
          try { localStorage.setItem(`${BIBLIO_KEYS[r.tipo]}_${userId}`, JSON.stringify(r.datos)); } catch (e) { /* sin almacenamiento */ }
        });
      } catch (e) { console.error('Error al releer la biblioteca:', e); }
      setBiblioSync({ estado: 'ok', mensaje: '' });
      setAlertMessage(t('biblio_nube_queda', 'Se quedó la versión de la nube. Tus cambios locales en conflicto se descartaron.'));
    } else {
      // Queda lo de ESTE dispositivo: se fuerza la subida de la cola.
      const pendientes = { ...biblioPendientesRef.current };
      for (const [tipo, datos] of Object.entries(pendientes)) {
        await subirBiblioteca(tipo, datos, true);
      }
      setBiblioSync({ estado: 'ok', mensaje: '' });
      setAlertMessage(t('biblio_dispositivo_queda', 'Se subió la versión de este dispositivo: ahora es la que manda en tu cuenta.'));
    }
  };
  // Ronda 2 (N7): datos viejos del navegador (llaves sin cuenta) que
  // podrían migrarse a ESTA cuenta. Ya NO se migran ni se borran solos:
  // el nutriólogo confirma que son suyos antes de atribuírselos.
  const [migracionBiblioteca, setMigracionBiblioteca] = useState(null);
  const bibliotecaCargadaRef = useRef(false);
  useEffect(() => {
    if (!userId || bibliotecaCargadaRef.current) return;
    bibliotecaCargadaRef.current = true;
    (async () => {
      try {
        const { data, error } = await supabase.from('biblioteca').select('tipo, datos, actualizado_en').eq('user_id', userId);
        if (error) throw error;
        const porTipo = {};
        const versiones = {};
        (data || []).forEach(r => { porTipo[r.tipo] = r.datos; versiones[r.tipo] = r.actualizado_en; });
        biblioVersionRef.current = { ...biblioVersionRef.current, ...versiones };
        const candidatosMigracion = [];
        for (const { tipo, key } of BIBLIOTECA_TIPOS) {
          if (porTipo[tipo] !== undefined && porTipo[tipo] !== null) {
            if (biblioEditadosRef.current[tipo]) {
              // Ronda 2 (N5): esta sesión ya editó este tipo antes de que
              // terminara la carga: NO se pisa lo tecleado; se sube.
              subirBiblioteca(tipo, biblioDatosRef.current[tipo]);
            } else {
              // La nube manda: se pinta lo de la cuenta y se refresca su caché.
              BIBLIO_SETTERS[tipo](porTipo[tipo]);
              try { localStorage.setItem(`${key}_${userId}`, JSON.stringify(porTipo[tipo])); } catch (e) { /* sin almacenamiento */ }
            }
          } else {
            // Sin fila en la nube: lo viejo del navegador queda como
            // CANDIDATO a migración, intacto, hasta que el nutriólogo
            // confirme que es suyo (N7). Nada se borra aquí.
            let local = null;
            try { local = JSON.parse(localStorage.getItem(key)); } catch (e) { /* sin datos */ }
            const tiene = Array.isArray(local) ? local.length > 0 : (local && Object.values(local).some(a => Array.isArray(a) && a.length > 0));
            if (tiene) {
              const cantidad = Array.isArray(local) ? local.length : Object.values(local).reduce((n, a) => n + (Array.isArray(a) ? a.length : 0), 0);
              candidatosMigracion.push({ tipo, key, datos: local, cantidad });
            }
          }
        }
        if (candidatosMigracion.length > 0) {
          let yaDescartada = false;
          try { yaDescartada = !!localStorage.getItem(`nutri_biblio_migracion_no_${userId}`); } catch (e) { /* sin almacenamiento */ }
          if (!yaDescartada) setMigracionBiblioteca(candidatosMigracion);
        }
      } catch (e) { console.error('Error al cargar la biblioteca en la nube:', e); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Confirmación de la migración (N7): solo con el «sí» del nutriólogo
  // los datos viejos del navegador se atribuyen a esta cuenta. Antes de
  // borrar la llave vieja se deja un respaldo local.
  const confirmarMigracionBiblioteca = async () => {
    const candidatos = migracionBiblioteca || [];
    setMigracionBiblioteca(null);
    for (const { tipo, key, datos } of candidatos) {
      BIBLIO_SETTERS[tipo]?.(datos);
      try {
        localStorage.setItem(`${key}_${userId}`, JSON.stringify(datos));
        const crudo = localStorage.getItem(key);
        if (crudo !== null) localStorage.setItem(`nutri_biblio_respaldo_${key}`, crudo);
        localStorage.removeItem(key);
      } catch (e) { /* sin almacenamiento */ }
      await subirBiblioteca(tipo, datos, true);
    }
    setAlertMessage(t('biblio_migrada', 'Biblioteca migrada: los datos que tenías en este navegador ya están en tu cuenta y en tu nube.'));
  };
  const rechazarMigracionBiblioteca = () => {
    // No son de esta cuenta (o no se quieren): las llaves viejas quedan
    // INTACTAS y no se vuelve a preguntar para esta cuenta.
    try { localStorage.setItem(`nutri_biblio_migracion_no_${userId}`, '1'); } catch (e) { /* sin almacenamiento */ }
    setMigracionBiblioteca(null);
    setAlertMessage(t('biblio_no_subida', 'Entendido: esos datos NO se subieron a tu cuenta. Quedan guardados solo en este navegador, sin tocar.'));
  };

  // --- 6. HERRAMIENTAS PLUS (OCR, FINANZAS, AGENDA, MARCAS) ---
  const [extras, setExtras] = useState({
    countryCode: '+52', phone: '', recall: '', agendaDate: '', agendaTime: '', pesoMeta: '', workoutGoal: '', workoutRoutine: '',
    labs: { glucosa: '', colesterol: '', trigliceridos: '', notas: '' }, labsFeedback: '',
    finance: { monto: '', metodo: 'Efectivo', estado: 'Pagado', notas: '' }, brands: [], activeRecipes: [], showISAK: false, groceryCost: '', groceryCost2: ''
  });

  // Ronda 8 (punto 3): ¿el registro abierto en el formulario es el de
  // PRÁCTICA? La marca vive en extras.esPractica y viaja con el guardado
  // (misma ruta portionsJSON → extras que el resto de los extras).
  const esPracticaActual = extras?.esPractica === true;

  // --- 7. ESTADOS DE CARGA Y PROCESOS ---
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isGeneratingMenu, setIsGeneratingMenu] = useState(false);
  const [isGeneratingGroceryList, setIsGeneratingGroceryList] = useState(false);
  const [isGeneratingSupplements, setIsGeneratingSupplements] = useState(false);
  const [isGeneratingPortions, setIsGeneratingPortions] = useState(false);
  const [isGeneratingDistribution, setIsGeneratingDistribution] = useState(false);
  const [isGeneratingMacros, setIsGeneratingMacros] = useState(false);
  const [isGeneratingWorkout, setIsGeneratingWorkout] = useState(false);
  const [isAnalyzingLabs, setIsAnalyzingLabs] = useState(false);
  const [isScanningOCR, setIsScanningOCR] = useState(false);
  const [isSyncingRoutines, setIsSyncingRoutines] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);

  // Ronda 12 (punto 1): el documento del paciente SIEMPRE sale en su
  // paleta clara, aunque la app esté en tema oscuro. La vista del
  // documento usa clases claras que la capa `.dark` repinta; mientras
  // el documento está en pantalla se retira la clase `dark` de <html>
  // (así la pantalla, la captura de html2canvas y el papel salen
  // claros) y al salir se restaura el tema de la cuenta. El bloque
  // @media print de index.css es el segundo seguro.
  useEffect(() => {
    if (!isPrinting) return;
    const teniaOscuro = document.documentElement.classList.contains('dark');
    document.documentElement.classList.remove('dark');
    return () => {
      if (teniaOscuro) document.documentElement.classList.add('dark');
    };
  }, [isPrinting]);

  // --- 8. MODALES, NAVEGACIÓN Y CONFIGURACIÓN ---
  // Ronda 4 (punto 4): la app abre en «Inicio», no en el formulario.
  const [activeTab, setActiveTab] = useState('inicio');
  // Integración con Google Forms: al volver del consentimiento de Google
  // la URL trae ?google=conectado|error y la app abre directo la pantalla
  // de Formularios (la vista lee el mismo parámetro para mostrar su
  // aviso y limpiarlo de la URL).
  useEffect(() => {
    try {
      const g = new URLSearchParams(window.location.search).get('google');
      if (g === 'conectado' || g === 'error') setActiveTab('formularios');
    } catch { /* sin URL disponible */ }
  }, []);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  // Ronda 15 (punto 3): lo secundario del pie del menú (idioma, tema,
  // ayuda, exportar, PDF, recetario, biblioteca) vive agrupado en
  // «Más opciones», plegado por omisión; lo de diario (Guardar, Nuevo
  // Paciente, Bloquear, Cerrar sesión) queda siempre a la vista.
  const [showMasOpciones, setShowMasOpciones] = useState(false);
  const [isRightDrawerOpen, setIsRightDrawerOpen] = useState(false);
  const [expandedTool, setExpandedTool] = useState(null);
  const [showWorkoutModal, setShowWorkoutModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [cobranzaAbierta, setCobranzaAbierta] = useState(false);
  const [busquedaInicio, setBusquedaInicio] = useState('');
  const [showExportModal, setShowExportModal] = useState(false);
  // Ronda 5 (punto 7): total REAL de registros de la cuenta (conteo
  // exacto en la nube) para que la espera de la primera exportación se
  // vea como progreso «X de Y» y no como un botón muerto.
  const [totalRegistrosNube, setTotalRegistrosNube] = useState(null);
  useEffect(() => {
    if (!showExportModal || !userId) return;
    let vivo = true;
    (async () => {
      try {
        const { count, error } = await supabase.from('pacientes').select('id', { count: 'exact', head: true }).eq('nutriologo_id', userId);
        if (vivo && !error && typeof count === 'number') setTotalRegistrosNube(count);
      } catch (e) { /* sin total: el modal usa su texto general de espera */ }
    })();
    return () => { vivo = false; };
  }, [showExportModal, userId]);
  const [isExporting, setIsExporting] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showFinanceModal, setShowFinanceModal] = useState(false);
  // Ronda 2 (N1): confirmación explícita al guardar con datos base faltantes.
  const [showSaveValidation, setShowSaveValidation] = useState(false);
  // Ronda 8 (punto 9): campo resaltado tras tocar «Completar los datos»
  // en el aviso de faltantes — el aviso lleva al campo, no solo se cierra.
  const [campoResaltado, setCampoResaltado] = useState(null);
  // Ronda 8 (punto 10) + Ronda 9 (punto 3): borrado con deshacer
  // ROBUSTO — cada borrado confirmado tiene su PROPIA ventana de 10 s
  // (pueden convivir varios, cada uno deshacible por separado) y la
  // ventana SOBREVIVE al cierre de la app: los borrados en ventana se
  // persisten por cuenta y, al volver a abrir, los vencidos se ejecutan
  // y los vigentes reanudan su ventana. Al cerrar sesión se ejecutan
  // todos. Antes: una sola ventana (el segundo borrado ejecutaba el
  // primero al momento) y cerrar la app en la ventana perdía el borrado.
  const [borradosPendientes, setBorradosPendientes] = useState([]);
  // Ronda 12 (punto 6): reloj de las ventanas de deshacer — mientras
  // haya borrados en ventana, un pulso de 250 ms actualiza «ahora»
  // para que cada barra muestre los segundos que le quedan y su
  // barra de progreso; sin borrados en ventana no hay pulso.
  const [ahoraDeshacer, setAhoraDeshacer] = useState(() => Date.now());
  useEffect(() => {
    if (borradosPendientes.length === 0) return;
    setAhoraDeshacer(Date.now());
    const id = setInterval(() => setAhoraDeshacer(Date.now()), 250);
    return () => clearInterval(id);
  }, [borradosPendientes.length]);
  const borradosPendientesRef = useRef([]);
  const borradoTimersRef = useRef({});
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [showLibModal, setShowLibModal] = useState(false);
  const [showNewConfirm, setShowNewConfirm] = useState(false);
  // Arreglo #2: control de cambios sin guardar y borrador automático.
  const [formDirty, setFormDirty] = useState(false);
  const [snapshotHash, setSnapshotHash] = useState(null);
  const [pacientePendiente, setPacientePendiente] = useState(null);
  const [showSwitchConfirm, setShowSwitchConfirm] = useState(false);
  const [borradorRecuperable, setBorradorRecuperable] = useState(null);
  const pendienteBaselineRef = useRef(false);
  // Ronda 2 (N9): último borrador capturado, listo para volcarse a
  // localStorage también al ocultar o cerrar la pestaña.
  const borradorPendienteRef = useRef(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showPdfConfirm, setShowPdfConfirm] = useState(false);
  const [showWaConfirm, setShowWaConfirm] = useState(false);
  const [showMiniCalendar, setShowMiniCalendar] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [helpView, setHelpView] = useState('selection');
  // Ronda 5 (punto 10): BUSCADOR dentro del manual de Ayuda. Filtra las
  // tarjetas/secciones de la vista abierta cuyo texto (sin acentos ni
  // mayúsculas) contiene lo buscado; las demás se ocultan y, si
  // ninguna coincide, se dice tal cual. Al cambiar de vista la
  // búsqueda se limpia.
  const [helpQuery, setHelpQuery] = useState('');
  const [helpSinResultados, setHelpSinResultados] = useState(false);
  const helpContentRef = useRef(null);
  useEffect(() => { setHelpQuery(''); setHelpSinResultados(false); }, [helpView]);
  useEffect(() => {
    const cont = helpContentRef.current;
    if (!cont || !showHelpModal) return;
    const normalizar = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const q = normalizar(helpQuery.trim());
    const bloques = new Set();
    cont.querySelectorAll('h5, h6').forEach(h => {
      let el = h;
      while (el.parentElement && el.parentElement !== cont && !/(space-y-6|space-y-8|grid)/.test(el.parentElement.className || '')) el = el.parentElement;
      if (el.parentElement && el.parentElement !== cont) bloques.add(el);
    });
    let visibles = 0;
    bloques.forEach(b => {
      const ok = !q || normalizar(b.textContent).includes(q);
      b.style.display = ok ? '' : 'none';
      if (ok) visibles++;
    });
    setHelpSinResultados(!!q && bloques.size > 0 && visibles === 0);
  }, [helpQuery, helpView, showHelpModal]);
  const [showGuides, setShowGuides] = useState(() => localStorage.getItem('nutri_show_guides') !== 'false');
  // Ronda 5 (punto 11): la sugerencia del Modo Asistido se muestra UNA
  // vez (al abrir Antropometría) y se recuerda por cuenta en este
  // dispositivo: quien ya la vio —o ya activó desde ahí— no la vuelve
  // a ver. Arranca oculta hasta saber la cuenta (userId).
  const [sugerenciaAsistido, setSugerenciaAsistido] = useState(false);
  useEffect(() => {
    if (!userId) { setSugerenciaAsistido(false); return; }
    try { setSugerenciaAsistido(localStorage.getItem(`nutri_sugerencia_asistido_${userId}`) !== '1'); }
    catch (e) { setSugerenciaAsistido(false); }
  }, [userId]);
  const descartarSugerenciaAsistido = () => {
    setSugerenciaAsistido(false);
    try { if (userId) localStorage.setItem(`nutri_sugerencia_asistido_${userId}`, '1'); } catch (e) { /* sin almacenamiento */ }
  };
  const activarModoAsistido = () => {
    setShowGuides(true);
    try { localStorage.setItem('nutri_show_guides', 'true'); } catch (e) { /* sin almacenamiento */ }
    subirAjustesNube({ ...ajustesActuales(), showGuides: true });
    descartarSugerenciaAsistido();
  };
  const [alertMessage, setAlertMessage] = useState('');
  const [showSaveMessage, setShowSaveMessage] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFullscreenWarning, setShowFullscreenWarning] = useState(false);
  const [portionsError, setPortionsError] = useState(false);
  const [distributionError, setDistributionError] = useState(false);

  // --- 9. CONFIGURACIÓN DEL SERVIDOR Y MULTIMEDIA ---
  // Ronda 2 (N8): los ajustes se guardan POR CUENTA (`<clave>_<userId>`),
  // igual que el historial y la biblioteca. La llave vieja sin cuenta
  // solo se lee como respaldo la primera vez: ya no hay llaves
  // compartidas entre cuentas en el mismo navegador.
  const leerAjuste = (clave, defecto = '') => {
    try {
      const porCuenta = localStorage.getItem(`${clave}_${userId}`);
      if (porCuenta !== null) return porCuenta;
      const vieja = localStorage.getItem(clave);
      return vieja !== null ? vieja : defecto;
    } catch (e) { return defecto; }
  };
  const [scriptUrl, setScriptUrl] = useState(() => leerAjuste('nutri_scriptUrl', DEFAULT_SCRIPT_URL));
  const [sheetsUrl, setSheetsUrl] = useState(() => leerAjuste('nutri_sheetsUrl', DEFAULT_SHEETS_URL));
  const [professionalName, setProfessionalName] = useState(() => leerAjuste('nutri_professionalName', 'EL NUTRIÓLOGO'));
  const [location, setLocation] = useState(() => leerAjuste('nutri_location', 'Jalisco, México'));
  const [onboardingUrl, setOnboardingUrl] = useState(() => leerAjuste('nutri_onboardingUrl', ''));

  // Estados temporales para Settings
  const [tempScriptUrl, setTempScriptUrl] = useState('');
  const [tempSheetsUrl, setTempSheetsUrl] = useState('');
  const [tempProfessionalName, setTempProfessionalName] = useState('');
  const [tempLocation, setTempLocation] = useState('');
  const [tempOnboardingUrl, setTempOnboardingUrl] = useState('');

  // --- RONDA 4 (puntos 8 y 9): AJUSTES EN LA CUENTA, TEMA E IDIOMA ---
  // Los ajustes personales (nombre profesional, ubicación, guía de
  // pre-consulta, modo asistido, tema e idioma) viven también en la
  // NUBE, en la misma tabla `biblioteca` (tipo «ajustes») y con el
  // mismo aislamiento por cuenta que la biblioteca (RLS: cada quien
  // solo toca su fila). El dispositivo conserva su copia local por
  // cuenta; la nube es la que hace que los ajustes viajen al cambiar
  // de celular.
  const [temaOscuro, setTemaOscuro] = useState(() => {
    try {
      const guardado = localStorage.getItem(`nutri_tema_${userId}`);
      if (guardado !== null) return guardado === 'oscuro';
    } catch (e) { /* sin almacenamiento */ }
    try { return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; }
  });
  const [idioma, setIdioma] = useState(() => {
    // Ronda 12 (punto 7): si la cuenta no tiene idioma propio en este
    // dispositivo, se hereda el que se haya elegido en la puerta de
    // entrada, para que entrar no cambie el idioma de golpe.
    try {
      return localStorage.getItem(`nutri_idioma_${userId}`)
        || localStorage.getItem('nutri_idioma_dispositivo')
        || 'es';
    } catch (e) { return 'es'; }
  });
  const ajustesNubeCargadosRef = useRef(false);

  // El tema se aplica poniendo/quitando la clase `dark` en <html>; la
  // capa de tema (superficies, textos y bordes) vive en index.css.
  useEffect(() => {
    try {
      document.documentElement.classList.toggle('dark', temaOscuro);
      localStorage.setItem(`nutri_tema_${userId}`, temaOscuro ? 'oscuro' : 'claro');
    } catch (e) { /* sin almacenamiento */ }
  }, [temaOscuro, userId]);

  useEffect(() => {
    try {
      localStorage.setItem(`nutri_idioma_${userId}`, idioma);
      localStorage.setItem('nutri_idioma_dispositivo', idioma);
    } catch (e) { /* sin almacenamiento */ }
    if (i18n.language !== idioma) i18n.changeLanguage(idioma);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idioma]);

  const ajustesActuales = () => ({ professionalName, location, onboardingUrl, showGuides, temaOscuro, idioma });

  const subirAjustesNube = async (datos) => {
    if (!userId) return;
    try {
      const { error } = await supabase.from('biblioteca')
        .upsert({ user_id: userId, tipo: 'ajustes', datos, actualizado_en: new Date().toISOString() }, { onConflict: 'user_id,tipo' });
      if (error) throw error;
    } catch (e) { console.warn('Ajustes: no se pudieron subir a la cuenta (quedan en este dispositivo):', e); }
  };

  // Carga inicial de ajustes: si la cuenta ya tiene ajustes en la nube,
  // mandan ellos; si no, se suben los de este dispositivo (migración
  // suave desde el valor local existente: son del mismo dueño).
  useEffect(() => {
    if (!userId || ajustesNubeCargadosRef.current) return;
    ajustesNubeCargadosRef.current = true;
    (async () => {
      try {
        const { data, error } = await supabase.from('biblioteca')
          .select('datos').eq('user_id', userId).eq('tipo', 'ajustes').maybeSingle();
        if (error) throw error;
        const nube = data?.datos;
        if (nube && typeof nube === 'object') {
          if (typeof nube.professionalName === 'string') { setProfessionalName(nube.professionalName); try { localStorage.setItem(`nutri_professionalName_${userId}`, nube.professionalName); } catch (e) { /* sin almacenamiento */ } }
          if (typeof nube.location === 'string') { setLocation(nube.location); try { localStorage.setItem(`nutri_location_${userId}`, nube.location); } catch (e) { /* sin almacenamiento */ } }
          if (typeof nube.onboardingUrl === 'string') { setOnboardingUrl(nube.onboardingUrl); try { localStorage.setItem(`nutri_onboardingUrl_${userId}`, nube.onboardingUrl); } catch (e) { /* sin almacenamiento */ } }
          if (typeof nube.showGuides === 'boolean') { setShowGuides(nube.showGuides); try { localStorage.setItem('nutri_show_guides', String(nube.showGuides)); } catch (e) { /* sin almacenamiento */ } }
          if (typeof nube.temaOscuro === 'boolean') setTemaOscuro(nube.temaOscuro);
          if (nube.idioma === 'es' || nube.idioma === 'en') setIdioma(nube.idioma);
        } else {
          await subirAjustesNube(ajustesActuales());
        }
      } catch (e) { console.warn('Ajustes: no se pudieron leer de la cuenta:', e); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState('environment');
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  // --- 10. LÓGICA DE SUSCRIPCIÓN SaaS (ACTUALIZADA Y SEGURA) ---
  const verificarAcceso = async (emailDelUsuario) => {
    if (!emailDelUsuario) {
      console.warn("No se recibió email para verificar.");
      setAccesoPermitido(false);
      return;
    }

    const correoLimpio = emailDelUsuario.trim().toLowerCase();
    const adminEmail = import.meta.env.VITE_ADMIN_EMAIL?.toLowerCase() || "";

    // 2. VERIFICACIÓN DE ADMINISTRADOR
    if (correoLimpio === adminEmail) {
      setAccesoPermitido(true);
      setHasPlusPlan(true);
      setSuscripcionActiva(true);
      setPlanActual("ADMIN NUTRI HEALTH");
      setDiasTrialRestantes('PRO');
      setInfoAcceso({ tipo: 'admin' });
      return;
    }

    try {
      // 3. VERIFICAR PAGO EN SUPABASE
      const { data, error } = await supabase
        .from('suscripciones')
        .select('estado_pago, plan_actual, fecha_vencimiento')
        .eq('correo_nutriologo', correoLimpio)
        .or('estado_pago.eq.approved,estado_pago.eq.authorized')
        .order('id', { ascending: false }) // NUEVO: Ordena del más nuevo al más viejo
        .limit(1)                          // NUEVO: Toma solo el primero
        .maybeSingle();

      if (error) {
        console.error("Error en consulta Supabase:", error);
        throw error;
      }

      // 3b. VIGENCIA: la suscripción solo cuenta si no ha vencido
      // (sin fecha_vencimiento registrada se considera vigente)
      const suscripcionVigente = !!data && (!data.fecha_vencimiento || new Date(data.fecha_vencimiento) >= new Date());
      // PLAN: Plus solo cuando plan_actual indica Plus
      const esPlanPlus = !!data && typeof data.plan_actual === 'string' && data.plan_actual.toLowerCase().includes('plus');

      if (suscripcionVigente) {
        setSuscripcionActiva(true);
        setPlanActual(data.plan_actual);
        setAccesoPermitido(true);
        setHasPlusPlan(esPlanPlus);
        setDiasTrialRestantes('PRO');
        setInfoAcceso({ tipo: esPlanPlus ? 'plus' : 'estandar', fechaVencimiento: data.fecha_vencimiento || null });
      } else {
        // Sin suscripción vigente: aplica la lógica de prueba (trial).
        setSuscripcionActiva(false);
        setPlanActual(null);

        // Hay una suscripción pero ya venció: el muro debe decirlo así
        // (arreglo #5: mensaje por caso, no un genérico que asusta).
        const planVencido = !!data && !!data.fecha_vencimiento;

        // Ronda 2 (N10): ¿hay un pago EN PROCESO? La verificación solo
        // reconocía approved/authorized: un pago que Mercado Pago aún
        // está confirmando caía al mensaje de prueba terminada. Ahora
        // se revisa la suscripción más reciente SIN filtro de estado.
        let pagoEnProceso = false;
        try {
          const { data: ultimaSub } = await supabase
            .from('suscripciones')
            .select('estado_pago')
            .eq('correo_nutriologo', correoLimpio)
            .order('id', { ascending: false })
            .limit(1)
            .maybeSingle();
          const estadoNorm = String(ultimaSub?.estado_pago || '').trim().toLowerCase();
          pagoEnProceso = ['pending', 'in_process', 'in process', 'pendiente', 'processing', 'en proceso', 'authorized_pending'].includes(estadoNorm);
        } catch (e) { console.warn('No se pudo revisar si hay un pago en proceso.', e); }

        // --- AQUÍ SIGUE TU LÓGICA DE TRIAL (14 DÍAS) ---

        // 4. LÓGICA DE TRIAL DE 14 DÍAS — ANCLADA A LA CUENTA (arreglo #14)
        // El inicio de la prueba vive en Supabase (tabla cuentas_prueba), no
        // en el navegador: el conteo es el mismo en todos los dispositivos y
        // no se reinicia limpiando datos locales. localStorage queda como
        // caché y como respaldo si la nube no responde.
        const regKey = `fecha_registro_${correoLimpio}`;
        let inicio = null;
        try {
          const { data: filaPrueba } = await supabase
            .from('cuentas_prueba')
            .select('inicio_prueba')
            .eq('correo', correoLimpio)
            .maybeSingle();
          if (filaPrueba?.inicio_prueba) {
            inicio = filaPrueba.inicio_prueba;
          } else {
            // Primera vez en la nube: se hereda la fecha local si este
            // navegador ya la tenía (migración sin regalar ni quitar días).
            inicio = localStorage.getItem(regKey) || new Date().toISOString();
            const { error: errIns } = await supabase
              .from('cuentas_prueba')
              .insert({ correo: correoLimpio, user_id: userId || null, inicio_prueba: inicio });
            if (errIns) console.warn('No se pudo registrar la prueba en la nube:', errIns.message);
          }
        } catch (e) {
          console.warn('Sin acceso a la tabla de pruebas; se usa el respaldo local.', e);
        }
        if (!inicio) inicio = localStorage.getItem(regKey);
        if (!inicio) inicio = new Date().toISOString();
        localStorage.setItem(regKey, inicio);

        const diasTranscurridos = Math.floor((new Date() - new Date(inicio)) / 86400000);
        const esValidoTrial = (14 - diasTranscurridos) > 0;
        const diasRestantes = Math.max(0, 14 - diasTranscurridos);

        setDiasTrialRestantes(diasRestantes);

        setAccesoPermitido(esValidoTrial);
        setHasPlusPlan(false); // El trial da acceso normal, nunca Plus
        setInfoAcceso(
          esValidoTrial
            ? { tipo: 'trial', diasRestantes }
            : pagoEnProceso
              ? { tipo: 'pago_en_proceso' }
              : planVencido
                ? { tipo: 'plan_vencido', fechaVencimiento: data.fecha_vencimiento }
                : { tipo: 'trial_terminado', diasRestantes: 0 }
        );
      }
    } catch (err) {
      console.error("Error crítico validando acceso:", err);
      // Ronda 3 (hallazgo 3): «sin conexión» NO es «sin plan». Si la
      // verificación falló por RED (la consulta a suscripciones devolvió
      // un error de fetch o no hay conectividad), el muro muestra su
      // propio estado «sin_conexion» con Reintentar, sin afirmar que la
      // cuenta no tiene plan. La reverificación automática del muro
      // (cada 20 s y al volver a la pestaña) sigue activa y desbloquea
      // sola en cuanto la conexión regresa.
      const mensajeErrorAcceso = String(err?.message || err || '');
      const esErrorDeRed = (typeof navigator !== 'undefined' && navigator.onLine === false)
        || /failed to fetch|network|load failed|timeout|aborted/i.test(mensajeErrorAcceso);
      if (esErrorDeRed) {
        setInfoAcceso({ tipo: 'sin_conexion' });
      }
      setAccesoPermitido(false);
    }
  };

  // --- ARRANQUE AUTOMÁTICO CON SENSORES ---
  useEffect(() => {
    if (isAuthenticated && usuarioEmail && userId) {
      verificarAcceso(usuarioEmail);
      fetchHistory();
    } else {
      console.warn("BLOQUEADO: Falta información para iniciar.");
    }
  }, [isAuthenticated, usuarioEmail, userId]);

  // --- 11. FUNCIONES DE APOYO (IDs, CALENDARIO, SYNC) ---
  const formatExpedienteId = (id) => `EX-${String(id || 0).match(/\d+/)?.[0]?.padStart(4, '0') || '0000'}`;
  // Folio secuencial POR CUENTA (arreglo #6): el siguiente folio es el mayor
  // folio entre los registros de ESTA cuenta + 1. Antes el folio salía del id
  // global de la tabla compartida y «saltaba» entre cuentas.
  const siguienteFolio = historyData.reduce((max, r) => Math.max(max, folioDeRegistro(r)), 0) + 1;
  // Ronda 14 (punto 3): el folio se asigna SOLO AL GUARDAR (la RPC
  // asignar_folio se invoca en handleSave, o en la sincronización de la
  // cola offline). Un formulario aún NO guardado no tiene folio: ni la
  // barra superior ni el documento/PDF muestran el «siguiente» folio
  // como si ya existiera (antes el PDF de un formulario vacío salía con
  // un EX-#### que no existía en la base y la serie quedaba con huecos).
  const displayId = folioActual ? formatExpedienteId(folioActual) : t('folio_sin_asignar', 'Sin folio');
  const folioParaArchivo = folioActual ? formatExpedienteId(folioActual) : 'Sin_folio';

  // Sincronización de Rutinas Cloud
  const syncRoutinesToSheets = async (dataToSave) => {
    if (!scriptUrl || scriptUrl.includes("TU_URL_DE_GOOGLE")) return;
    const lib = (dataToSave && dataToSave.PIERNA) ? dataToSave : workoutLibrary;
    setIsSyncingRoutines(true);
    try {
      await fetch(scriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ action: 'saveRoutines', routinesJSON: JSON.stringify(lib) })
      });
    } catch (e) { console.error(e); } finally { setIsSyncingRoutines(false); }
  };

  // --- 12. FUNCIONES DE INTERFAZ (SETTINGS, CÁMARA Y MÁS) ---

  // Abrir configuración cargando los datos actuales en los "temporales"
  const openSettings = () => {
    setTempScriptUrl(scriptUrl);
    setTempSheetsUrl(sheetsUrl);
    setTempProfessionalName(professionalName);
    setTempLocation(location);
    setTempOnboardingUrl(onboardingUrl);
    setShowSettingsModal(true);
  };

  // --- 12. ESTADOS DE IA Y PROMPTS (PARA DIETOSINTÉTICO Y MENÚS) ---
  const [aiMode, setAiMode] = useState('rapido');
  const [aiSelectedGoal, setAiSelectedGoal] = useState('(Usar motivo de consulta general)');
  const [aiPromptModifier, setAiPromptModifier] = useState('');
  const [aiPortionsPromptModifier, setAiPortionsPromptModifier] = useState('');
  const [aiDistributionPromptModifier, setAiDistributionPromptModifier] = useState('');
  const [aiCustomPrompt, setAiCustomPrompt] = useState('');

  // --- FUNCIÓN PARA AGREGAR PROMPTS RÁPIDOS AL EDITOR DE IA ---
  const addQuickPrompt = (textToAdd) => {
    setAiPromptModifier(prev => prev ? `${prev}\n- ${textToAdd}` : `- ${textToAdd}`);
  };

  // Estados para la biblioteca de IA
  const [newLibItemName, setNewLibItemName] = useState('');
  const [libType, setLibType] = useState('menus');
  const [activeLibFolder, setActiveLibFolder] = useState('GENERAL');
  const [showLibSaveForm, setShowLibSaveForm] = useState(false);

  // Guardar configuración y cerrar modal
  const saveSettings = async () => {
    // Ronda 4 (punto 10): los enlaces heredados de Google (Apps Script y
    // Sheets) ya NO se editan en Ajustes — la app guarda todo en la
    // cuenta. Solo se valida el enlace del formulario de pre-consulta,
    // que sí es un ajuste personal visible.
    const guiaLimpia = (tempOnboardingUrl || '').trim();
    if (guiaLimpia) {
      let urlObj = null;
      try { urlObj = new URL(guiaLimpia); } catch (e) { /* no es una URL */ }
      if (!urlObj || !/^https?:$/.test(urlObj.protocol) || !urlObj.hostname.includes('.')) {
        setAlertMessage(t('aj_url_invalida', 'El campo «URL del Formulario Pre-Consulta» no es un enlace válido: debe ser una dirección web completa, por ejemplo https://… (o déjalo vacío). No se guardaron los cambios.'));
        return;
      }
    }
    setProfessionalName(tempProfessionalName);
    setLocation(tempLocation);
    setOnboardingUrl(tempOnboardingUrl);

    // Persistencia en LocalStorage
    // Ronda 2 (N8): se guarda con la llave de ESTA cuenta y se retiran
    // las llaves viejas sin cuenta, para que otra cuenta en este mismo
    // navegador no herede estos ajustes.
    localStorage.setItem(`nutri_scriptUrl_${userId}`, tempScriptUrl);
    localStorage.setItem(`nutri_sheetsUrl_${userId}`, tempSheetsUrl);
    localStorage.setItem(`nutri_professionalName_${userId}`, tempProfessionalName);
    localStorage.setItem(`nutri_location_${userId}`, tempLocation);
    localStorage.setItem(`nutri_onboardingUrl_${userId}`, tempOnboardingUrl);
    ['nutri_scriptUrl', 'nutri_sheetsUrl', 'nutri_professionalName', 'nutri_location', 'nutri_onboardingUrl'].forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ } });

    // Ronda 4 (punto 8): los ajustes personales también quedan en la
    // CUENTA (nube), para que viajen al cambiar de dispositivo.
    subirAjustesNube({ professionalName: tempProfessionalName, location: tempLocation, onboardingUrl: tempOnboardingUrl, showGuides, temaOscuro, idioma });

    setShowSettingsModal(false);
    setAlertMessage(t('aj_guardada', 'Configuración guardada correctamente.'));
  };

  // Función para pantalla completa
  // Ronda 5 (punto 8): el aviso SOLO aparece si la expansión automática
  // FALLA (antes salía siempre, con un texto de escritorio que pedía
  // maximizar el navegador a mano —sin sentido en el celular— y
  // aparecía justo cuando la expansión SÍ había funcionado). Si la
  // expansión funciona, no se dice nada.
  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen()
        .then(() => { setIsFullscreen(true); setShowFullscreenWarning(false); })
        .catch(() => {
          setShowFullscreenWarning(true);
          setTimeout(() => setShowFullscreenWarning(false), 6000);
        });
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
      setShowFullscreenWarning(false);
    }
  };

  // --- 13. LÓGICA DE CÁMARA ---
  const startCamera = async (mode = 'environment') => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setAlertMessage(t('cam_no_soportada', 'Cámara no soportada o sin HTTPS.'));
      return;
    }
    setIsCameraOpen(true);
    setCameraFacingMode(mode);
    setCameraError('');
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode } });
      streamRef.current = stream;
      const attach = () => {
        if (videoRef.current) videoRef.current.srcObject = stream;
        else requestAnimationFrame(attach);
      };
      attach();
    } catch (err) {
      setAlertMessage(t('cam_error_acceso', 'Error al acceder a la cámara.'));
      setIsCameraOpen(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    setIsCameraOpen(false);
    setCameraError('');
  };

  // Capturar el frame actual del video: misma compresión que «Cargar Archivo»
  // (máx. 1080 px por lado, JPEG calidad 0.75 — ronda 4, punto 3) y mismo
  // destino (patient.foto).
  // Cualquier fallo muestra un mensaje dentro del modal; la app nunca se rompe.
  const capturePhoto = () => {
    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || !video.videoWidth || !video.videoHeight) {
        setCameraError(t('cam_no_lista', 'La cámara aún no está lista. Espera un momento e inténtalo de nuevo.'));
        return;
      }
      let width = video.videoWidth;
      let height = video.videoHeight;
      const MAX_DIMENSION = FOTO_MAX_DIM;
      if (width > height) {
        if (width > MAX_DIMENSION) {
          height *= MAX_DIMENSION / width;
          width = MAX_DIMENSION;
        }
      } else {
        if (height > MAX_DIMENSION) {
          width *= MAX_DIMENSION / height;
          height = MAX_DIMENSION;
        }
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas sin contexto 2D');
      ctx.drawImage(video, 0, 0, width, height);
      const compressedBase64 = canvas.toDataURL('image/jpeg', FOTO_CALIDAD_JPEG);
      setPatient(prev => ({ ...prev, foto: compressedBase64 }));
      stopCamera();
    } catch (err) {
      console.error('Error al capturar la foto:', err);
      setCameraError(t('cam_no_capturada', 'No se pudo capturar la foto. Inténtalo de nuevo o cierra la cámara con la X.'));
    }
  };

  // Alternar entre cámara trasera ('environment') y frontal ('user')
  // reiniciando el stream con el nuevo facingMode.
  const toggleCamera = async () => {
    try {
      const nextMode = cameraFacingMode === 'environment' ? 'user' : 'environment';
      setCameraError('');
      await startCamera(nextMode);
    } catch (err) {
      console.error('Error al cambiar de cámara:', err);
      setCameraError(t('cam_no_cambio', 'No se pudo cambiar de cámara.'));
    }
  };

  const bodyComp = useMemo(() => {
    // Forzamos la lectura numérica
    const tri = parseFloat(antropo.pliegueTri) || 0;
    const sub = parseFloat(antropo.pliegueSub) || 0;
    const supra = parseFloat(antropo.pliegueSupra) || 0;
    const bici = parseFloat(antropo.pliegueBici) || 0;
    const peso = parseFloat(patient.peso) || 0;

    const sumaPliegues = tri + sub + supra + bici;
    // Ronda 5 (punto 1): la densidad usa los coeficientes de
    // Durnin-Womersley DEL GRUPO DE EDAD del paciente (tabla completa
    // por sexo), no los fijos de adulto joven.
    const densidad = densidadDurninWomersley(patient.genero, patient.edad, sumaPliegues);

    const siriFat = Math.max(0, ((4.95 / densidad) - 4.5) * 100);
    const fatMass = (siriFat / 100) * peso;
    const leanMass = peso - fatMass;

    // Ronda 2 (N1): la composición SOLO es un dato real si están los
    // insumos que la fórmula usa: la suma de los 4 pliegues de Siri > 0,
    // el peso y el género (sin género NO se aplica la rama femenina por
    // defecto). Si falta algo, `valida` es false y la app muestra y
    // guarda «sin capturar» en vez de un 0.0 % fabricado. Con los
    // insumos completos el cálculo es exactamente el de siempre.
    // Ronda 15 (punto 2): la EDAD también es insumo obligatorio —
    // Durnin-Womersley elige sus coeficientes POR grupo de edad, y sin
    // edad la app calculaba y guardaba el % de grasa EN SILENCIO con
    // la banda 20–29 (una paciente de 52 sin edad: 33.66 % en vez de
    // 39.54 %). Ahora, sin edad válida no hay resultado: `valida` es
    // false, la pantalla muestra «—» con el aviso específico
    // (`faltaEdad`) y lo guardado queda «sin capturar», igual que en
    // pantalla y en el PDF, que leen esta misma bandera.
    const edadNum = parseFloat(patient.edad);
    const edadValida = Number.isFinite(edadNum) && edadNum > 0;
    const valida = sumaPliegues > 0 && peso > 0 && edadValida && (patient.genero === 'Masculino' || patient.genero === 'Femenino');
    const faltaEdad = sumaPliegues > 0 && peso > 0 && (patient.genero === 'Masculino' || patient.genero === 'Femenino') && !edadValida;

    return { densidad, siriFat, fatMass, leanMass, sumaPliegues, valida, faltaEdad };
  }, [antropo, patient.genero, patient.peso, patient.edad]);

  // CALCULO ISAK
  const somatotypeData = useMemo(() => calculateSomatotype({ ...antropo, talla: patient.talla, peso: patient.peso }), [antropo, patient]);

  const energy = useMemo(() => {
    let geb = 0;
    const p = parseFloat(patient.peso);
    const t = parseFloat(patient.talla);
    const e = parseFloat(patient.edad);

    // Arreglo #1: sin peso/talla/edad capturados no se calcula nada (antes
    // los valores inventados 65/160/25 producían un GET «real» falso).
    if (Number.isNaN(p) || Number.isNaN(t) || Number.isNaN(e)) {
      return { geb: 0, afKcal: 0, etaKcal: 0, get: 0 };
    }

    // Ronda 2 (N1): sin género tampoco se calcula energía: aplicar la
    // rama femenina por defecto fabricaría un GET «real» sin medirlo.
    if (patient.genero !== 'Masculino' && patient.genero !== 'Femenino') {
      return { geb: 0, afKcal: 0, etaKcal: 0, get: 0 };
    }

    if (energySettings.formula === 'harris') {
      // Ronda 16 (punto 2): coeficientes ORIGINALES de Harris-Benedict
      // (1919) con 4 decimales. Antes se usaban los redondeados de uso
      // común (66.5/13.75/5.003/6.75 y 655.1/9.563/1.850/4.676), que
      // diferían del cálculo canónico en +0.01 a +0.06 kcal por caso:
      // era la última fórmula que no cerraba al centésimo contra su
      // fuente.
      if (patient.genero === 'Masculino') {
        geb = 66.4730 + (13.7516 * p) + (5.0033 * t) - (6.7550 * e);
      } else {
        geb = 655.0955 + (9.5634 * p) + (1.8496 * t) - (4.6756 * e);
      }
    } else if (energySettings.formula === 'mifflin') {
      if (patient.genero === 'Masculino') {
        geb = (10 * p) + (6.25 * t) - (5 * e) + 5;
      } else {
        geb = (10 * p) + (6.25 * t) - (5 * e) - 161;
      }
    }

    const afKcal = geb * (energySettings.af / 100);
    const etaKcal = geb * (energySettings.eta / 100);
    const get = geb + afKcal + etaKcal;

    return { geb, afKcal, etaKcal, get };
  }, [patient, energySettings]);

  // Arreglo #1: marcas de «sin capturar» para la interfaz y los resultados.
  const faltanDatosBase = patient.peso === '' || patient.peso === null || patient.peso === undefined
    || patient.talla === '' || patient.talla === null || patient.talla === undefined
    || patient.edad === '' || patient.edad === null || patient.edad === undefined
    || !patient.genero;
  const sinPliegues = !['pliegueTri', 'pliegueSub', 'pliegueSupra', 'pliegueBici', 'pliegueSupraespinal', 'pliegueAbdominal']
    .some((k) => parseFloat(antropo[k]) > 0);

  const targets = useMemo(() => {
    const totalKcal = energy.get;
    const protKcal = totalKcal * (macros.protPercent / 100);
    const lipKcal = totalKcal * (macros.lipPercent / 100);
    const hcKcal = totalKcal * (macros.hcPercent / 100);

    return {
      kcal: totalKcal, protG: protKcal / 4, lipG: lipKcal / 9, hcG: hcKcal / 4,
      protKcal, lipKcal, hcKcal
    };
  }, [energy.get, macros]);

  const currentDiet = useMemo(() => {
    let kcal = 0, prot = 0, lip = 0, hc = 0;
    Object.keys(portions).forEach(key => {
      const q = parseFloat(portions[key]) || 0;
      kcal += q * SMAE[key].energia;
      prot += q * SMAE[key].prot;
      lip += q * SMAE[key].lip;
      hc += q * SMAE[key].hc;
    });
    return { kcal, prot, lip, hc };
  }, [portions]);

  // --- FUNCIÓN DE GUARDADO (FIX: HISTORIAL CRONOLÓGICO) ---
  const handleSave = async (confirmado = false) => {
    // Ronda 2 (N1): validación mínima ANTES de persistir. Sin nombre no
    // hay expediente que guardar; si faltan datos base se pide
    // confirmación explícita y la composición corporal se guarda como
    // «sin capturar» (null), jamás como un 0.0 % fabricado.
    if (!patient.nombre?.trim()) {
      setAlertMessage(t('guardar_falta_nombre', 'Falta el nombre del paciente: escríbelo en Historia Clínica para poder guardar el expediente.'));
      setActiveTab('historia');
      return false;
    }
    if (!confirmado && faltanDatosBase) {
      setShowSaveValidation(true);
      return false;
    }
    setIsSaving(true);
    // Modo offline: un registro que aún vive solo en este dispositivo
    // (pendienteLocalId) se sigue tratando como INSERCIÓN —con su mismo
    // idLocal y su folio provisional— hasta que el servidor lo adopte.
    const esPendienteLocal = !!pendienteLocalId;
    // Todo registro NUEVO nace con idLocal dentro de sus datos: si la
    // subida llega al servidor pero la respuesta se pierde, la cola
    // offline reconcilia por este idLocal y no duplica el registro.
    const localId = esPendienteLocal ? pendienteLocalId : (!currentRecordId ? generarIdLocal() : null);
    // Folio secuencial dentro de ESTA cuenta (arreglo #6) e identidad
    // estable del paciente: si el expediente ya traía uid se conserva (los
    // registros viejos conservan su uid de nombre normalizado); un paciente
    // realmente nuevo recibe un uid propio, no derivado del nombre.
    const esEdicion = !!currentRecordId;
    // Ronda 2 (N11): el folio de un registro NUEVO lo asigna el SERVIDOR
    // (función asignar_folio con contador por cuenta en Supabase): dos
    // sesiones a la vez ya no pueden recibir el mismo folio, y borrar
    // el registro más alto ya no reusa su número. Si la función no
    // responde, se usa el cálculo local de siempre (nunca bloquea).
    let folioServidor = null;
    if (!esEdicion && !folioActual) {
      try {
        const { data: fRpc, error: errFolio } = await supabase.rpc('asignar_folio', { p_minimo: Math.max(0, siguienteFolio - 1) });
        if (!errFolio && Number.isFinite(Number(fRpc))) folioServidor = Number(fRpc);
      } catch (e) { /* respaldo local abajo */ }
    }
    const folio = folioActual || folioServidor || siguienteFolio;
    const idPaciente = formatExpedienteId(folio);
    const pacienteUID = pacienteUidActual || generarPacienteUid();
    // Fecha ISO inmutable (arreglo #3): al editar se conserva la fecha
    // original del registro y solo se anota la modificación; una consulta
    // nueva nace con la fecha de hoy en ISO (aaaa-mm-dd).
    const fechaFinal = esEdicion ? (fechaConsultaActual || hoyISO()) : hoyISO();
    const ahoraISO = new Date().toISOString();

    // Ronda 5 (punto 2): un cobro en estado «Pagado» sin fecha de pago
    // nace con la fecha de HOY (el campo del modal la trae por defecto
    // y es editable; este es el respaldo si el cobro se marcó Pagado
    // sin pasar por ese campo). Los «Ingresos del Mes» se atribuyen a
    // esta fecha.
    let extrasAGuardar = extras;
    if (extras?.finance && String(extras.finance.estado || '').trim().toLowerCase() === 'pagado' && !extras.finance.fechaPago) {
      extrasAGuardar = { ...extras, finance: { ...extras.finance, fechaPago: hoyISO() } };
    }

    let payload = {
      ID: idPaciente,
      id: idPaciente,
      registroId: idPaciente,
      folio,
      ...(localId ? { idLocal: localId } : {}),
      pacienteUid: pacienteUID,
      fecha: fechaFinal,
      fechaISO: fechaFinal,
      creadoEn: esEdicion ? (creadoEnActual || ahoraISO) : ahoraISO,
      modificadoEn: ahoraISO,
      ...patient,
      ...antropo,
      // Ronda 2 (N1): sin insumos completos NO hay composición que
      // guardar: queda null («sin capturar»), no un 0.0 inventado. Y sin
      // datos base tampoco hay GET objetivo que afirmar.
      porcentajeGrasa: bodyComp.valida ? bodyComp.siriFat.toFixed(2) : null,
      getObjetivo: faltanDatosBase ? null : energy.get.toFixed(0),
      portionsJSON: JSON.stringify({
        portions,
        energySettings,
        macros,
        distribution,
        extras: extrasAGuardar,
        medicalHistory,
        antropoCompleto: antropo
      }),
      menuText,
      notesText,
      groceryListText
    };

    // Fase Storage: si la foto en pantalla es la URL firmada de
    // presentación de la referencia ya guardada (el nutriólogo no la
    // tocó), se restaura la referencia: la URL temporal NUNCA se
    // guarda como si fuera la foto.
    if (fotoOrigenRef.current && payload.foto && payload.foto === fotoOrigenRef.current.mostrada) {
      payload.foto = fotoOrigenRef.current.guardada;
    }

    try {
      // Fase Storage: una foto NUEVA (el data URI recién capturado)
      // sube a Storage y el payload queda solo con la referencia. Si
      // la subida falla por RED, el payload conserva el base64 y el
      // flujo de abajo cae en la cola offline, que la subirá al
      // sincronizar; si falla por otra causa (permisos/cupo), se
      // avisa y no se guarda un registro apuntando a una foto que
      // no existe.
      if (esFotoBase64(payload.foto)) {
        try {
          payload = await subirFotoSiAplica(supabase, payload, userId, esEdicion ? currentRecordId : localId);
        } catch (eFoto) {
          if (!esErrorDeRed(eFoto)) {
            setAlertMessage(t('foto_no_subida', 'La foto no se pudo subir a tu nube privada. Tu captura sigue en pantalla y no se perdió: inténtalo de nuevo en un momento.'));
            return false;
          }
        }
      }
      if (esEdicion) {
        // EDITAR: Corregir consulta existente (la fecha NO se mueve)
        const { error } = await supabase
          .from('pacientes')
          .update({
            nombre: patient.nombre,
            fecha: payload.fecha,
            datos: payload,
            paciente_uid: pacienteUID // <--- AGREGADO
          })
          .eq('id', currentRecordId);
        if (error) throw error;
      } else {
        // INSERTAR: Nueva consulta
        const { data, error } = await supabase
          .from('pacientes')
          .insert([{
            registro_id: idPaciente,
            paciente_uid: pacienteUID, // <--- AGREGADO PARA EXPEDIENTE ÚNICO
            nombre: patient.nombre,
            fecha: payload.fecha,
            datos: payload,
            nutriologo_id: userId
          }])
          .select();
        if (error) throw error;
        if (data && data[0]) {
          setCurrentRecordId(data[0].id);
          setFolioActual(folio);
          setPacienteUidActual(pacienteUID);
          setFechaConsultaActual(fechaFinal);
          setCreadoEnActual(payload.creadoEn);
          if (esPendienteLocal) {
            // El registro local por fin subió: sale de la cola offline
            // y su identidad pasa a ser la del servidor.
            regPendientesRef.current = regPendientesRef.current.filter(x => x.localId !== localId);
            persistirRegPendientes();
            setPendienteLocalId(null);
          }
        }
      }

      pendienteBaselineRef.current = true; // lo guardado ya no es «cambio sin guardar» ni borrador
      // Fase Storage: la foto guardada y la mostrada quedan apareadas
      // (referencia ↔ lo que se ve en el formulario): un segundo
      // guardado sin tocar la foto restaura la referencia en vez de
      // resubir el archivo o de persistir la URL de presentación.
      fotoOrigenRef.current = { guardada: payload.foto || '', mostrada: patient.foto || '' };
      setShowSaveMessage(true);
      setTimeout(() => setShowSaveMessage(false), 3000);
      fetchHistory(true);
      return true;

    } catch (error) {
      console.error("Error al guardar:", error);
      if (esErrorDeRed(error)) {
        // MODO OFFLINE: el guardado no subió, pero NO se pierde ni
        // queda solo como borrador: entra en la cola persistente de
        // ESTA cuenta, la lista lo refleja ya con su marca de
        // «pendiente de subir» y la sincronización lo subirá sola
        // cuando vuelva la conexión. El guardado SÍ ocurrió (en este
        // dispositivo), por eso se devuelve true.
        const entry = esEdicion
          ? { localId: `upd_${currentRecordId}`, op: 'update', dbId: currentRecordId, datos: payload, nombre: patient.nombre, encoladoEn: ahoraISO }
          : { localId, op: 'insert', dbId: null, datos: payload, nombre: patient.nombre, encoladoEn: ahoraISO };
        encolarRegistro(entry);
        reflejarPendienteEnLista(entry);
        if (!esEdicion) {
          // El formulario queda apuntando al registro local: seguir
          // editándolo actualiza la MISMA entrada de la cola.
          setPendienteLocalId(localId);
          setFolioActual(folio);
          setPacienteUidActual(pacienteUID);
          setFechaConsultaActual(fechaFinal);
          setCreadoEnActual(payload.creadoEn);
        }
        pendienteBaselineRef.current = true; // quedó guardado (en el dispositivo): ya no es «cambio sin guardar»
        setAlertMessage(t('guardado_offline', 'Sin conexión: el registro quedó guardado en este dispositivo y se subirá solo a tu nube cuando vuelva tu conexión. Puedes seguir trabajando.'));
        return true;
      }
      // Arreglo #10: mensajes accionables, no «Error de privacidad».
      setAlertMessage(t('guardado_fallo', 'No se pudo guardar en tu nube privada. Tu captura sigue en pantalla y quedó un borrador en este dispositivo: no se perdió. Inténtalo de nuevo en un momento.'));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Ronda 8 (punto 9): «Completar los datos» LLEVA al primer campo
  // faltante: cambia a la pestaña del formulario, desplaza la vista
  // hasta el campo, lo enfoca y lo resalta unos segundos. Antes el
  // botón solo cerraba el aviso y el campo había que buscarlo a mano.
  const irAlCampoFaltante = () => {
    const candidatos = [
      ['peso', patient.peso],
      ['talla', patient.talla],
      ['edad', patient.edad],
      ['genero', patient.genero]
    ];
    const primero = candidatos.find(([, v]) => v === '' || v === null || v === undefined)?.[0];
    setShowSaveValidation(false);
    if (!primero) return;
    setActiveTab('historia');
    setCampoResaltado(primero);
    setTimeout(() => {
      const el = document.querySelector(`[name="${primero}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        try { el.focus({ preventScroll: true }); } catch { /* el resaltado basta */ }
      }
      setTimeout(() => setCampoResaltado(null), 3200);
    }, 90);
  };

  // --- Ronda 9 (punto 3): BORRADOS EN VENTANA, robustos ---
  // Identidad de un registro para el sistema de borrados: los que solo
  // viven en este dispositivo se identifican por su idLocal; los del
  // servidor, por su dbId.
  const claveBorradoDe = (registro) => (registro?._localId && !registro?.dbId)
    ? `local:${registro._localId}`
    : `db:${registro?.dbId || registro?.id}`;
  const esMismoRegistro = (a, b) => {
    if (!a || !b) return false;
    if (a._localId && b._localId) return a._localId === b._localId;
    const ida = a.dbId || a.id;
    const idb = b.dbId || b.id;
    return ida != null && idb != null && Number(ida) === Number(idb);
  };

  // Los borrados en ventana se PERSISTEN por cuenta: cerrar la app ya
  // no los pierde. Al volver, los vencidos se ejecutan y los vigentes
  // reanudan su ventana con el tiempo que les quedaba.
  const persistirBorradosPendientes = () => {
    try {
      const clave = `nutri_borrados_pendientes_${userId}`;
      if (borradosPendientesRef.current.length > 0) {
        localStorage.setItem(clave, JSON.stringify(borradosPendientesRef.current));
      } else {
        localStorage.removeItem(clave);
      }
    } catch (e) { /* sin almacenamiento: la ventana vive solo en memoria */ }
  };

  const quitarBorradoPendiente = (clave) => {
    if (borradoTimersRef.current[clave]) {
      clearTimeout(borradoTimersRef.current[clave]);
      delete borradoTimersRef.current[clave];
    }
    borradosPendientesRef.current = borradosPendientesRef.current.filter(b => b.clave !== clave);
    setBorradosPendientes(borradosPendientesRef.current);
    persistirBorradosPendientes();
  };

  const programarVencimientoBorrado = (clave, ms) => {
    if (borradoTimersRef.current[clave]) clearTimeout(borradoTimersRef.current[clave]);
    borradoTimersRef.current[clave] = setTimeout(() => { vencerBorrado(clave); }, Math.max(0, ms));
  };

  // Vence la ventana de UN borrado: sale de la lista de pendientes y
  // el borrado real se ejecuta. Los demás borrados en ventana no se
  // tocan (cada uno tiene la suya).
  const vencerBorrado = (clave) => {
    const entrada = borradosPendientesRef.current.find(b => b.clave === clave);
    if (!entrada) return;
    quitarBorradoPendiente(clave);
    ejecutarBorradoReal(entrada.registro);
  };

  // Ronda 14 (punto 4): cuando el borrado de un registro se hace
  // EFECTIVO, si el borrador local del formulario corresponde a ESE
  // registro, el borrador se limpia: ya no «recuerda» a un paciente que
  // ya no existe. Si el borrado se deshace, esta función nunca corre y
  // el borrador se conserva. También corre al ejecutar los borrados en
  // ventana durante el cierre de sesión (vaciarBorradosPendientes pasa
  // por ejecutarBorradoReal).
  const limpiarBorradorSiEsDe = (registro) => {
    const dbId = registro.dbId || registro.id;
    const coincide = (f) => !!f && (
      (dbId != null && f.currentRecordId != null && Number(f.currentRecordId) === Number(dbId))
      || (registro._localId && f.pendienteLocalId && f.pendienteLocalId === registro._localId)
    );
    try {
      const raw = localStorage.getItem(`nutri_borrador_${userId}`);
      if (raw && coincide(JSON.parse(raw)?.formulario)) {
        localStorage.removeItem(`nutri_borrador_${userId}`);
      }
    } catch (e) { /* sin almacenamiento */ }
    if (coincide(borradorPendienteRef.current?.formulario)) borradorPendienteRef.current = null;
    setBorradorRecuperable(prev => (coincide(prev?.formulario) ? null : prev));
  };

  // Ronda 8 (punto 10): el BORRADO REAL de un registro (en la nube o
  // solo en este dispositivo). Ya no lo invoca la confirmación: primero
  // corre la ventana de deshacer de executeDelete. Devuelve true si el
  // registro quedó borrado (o ya no existía) y false si falló.
  const ejecutarBorradoReal = async (registro) => {
    if (!registro) return true;

    // Modo offline: un registro que solo vive en este dispositivo
    // (pendiente de subir) se borra quitándolo de la cola; en el
    // servidor no hay nada que borrar. (executeDelete ya lo sacó de la
    // cola al confirmar; esto es la red de seguridad.)
    if (registro._localId && !registro.dbId) {
      regPendientesRef.current = regPendientesRef.current.filter(x => x.localId !== registro._localId);
      persistirRegPendientes();
      if (pendienteLocalIdRef.current === registro._localId) setPendienteLocalId(null);
      limpiarBorradorSiEsDe(registro);
      return true;
    }

    try {
      // Borramos de Supabase usando el ID único de la fila
      const { error } = await supabase
        .from('pacientes')
        .delete()
        .eq('id', registro.dbId || registro.id);

      if (error) throw error;

      // Si este registro tenía cambios offline en cola, ya no hay nada
      // que subir: la fila dejó de existir en el servidor.
      const dbIdBorrado = registro.dbId || registro.id;
      if (regPendientesRef.current.some(x => x.dbId != null && Number(x.dbId) === Number(dbIdBorrado))) {
        regPendientesRef.current = regPendientesRef.current.filter(x => !(x.dbId != null && Number(x.dbId) === Number(dbIdBorrado)));
        persistirRegPendientes();
      }
      limpiarBorradorSiEsDe(registro);
      return true;
    } catch (error) {
      console.error("Error al borrar:", error);
      // El borrado falló: el registro VUELVE a la lista y se avisa —
      // nunca desaparece en silencio sin haberse borrado.
      setHistoryData(prev => (prev.some(p => esMismoRegistro(p, registro)) ? prev : [registro, ...prev]));
      setAlertMessage(t('eliminado_error', 'Error: No se pudo eliminar el registro.'));
      return false;
    }
  };

  // Confirmar el borrado: el registro sale de la lista AL MOMENTO y
  // arranca SU ventana de 10 segundos con «Deshacer» visible. Varios
  // borrados pueden estar en ventana a la vez, cada uno con su barra
  // y su botón; ninguno ejecuta a otro. La ventana se persiste: si la
  // app se cierra, el borrado no se pierde (se ejecuta al volver o al
  // cerrar sesión).
  const executeDelete = () => {
    if (!patientToDelete) return;
    const registro = patientToDelete;
    const clave = claveBorradoDe(registro);
    const esLocal = registro._localId && !registro.dbId;
    // Un registro que solo vive en este dispositivo sale de la cola
    // offline DESDE YA (con su entrada resguardada en la ventana): así
    // la sincronización no lo sube mientras su borrado está en ventana.
    // Al deshacer, la entrada regresa a la cola tal como estaba.
    let entradaCola = null;
    if (esLocal) {
      const idx = regPendientesRef.current.findIndex(x => x.localId === registro._localId);
      if (idx >= 0) {
        entradaCola = regPendientesRef.current[idx];
        regPendientesRef.current = regPendientesRef.current.filter(x => x.localId !== registro._localId);
        persistirRegPendientes();
      }
    }
    const indice = historyDataRef.current.findIndex(p => esMismoRegistro(p, registro));
    setHistoryData(prev => prev.filter(p => !esMismoRegistro(p, registro)));
    const entrada = { clave, registro, indice, venceEn: Date.now() + 10000, entradaCola };
    borradosPendientesRef.current = [...borradosPendientesRef.current.filter(b => b.clave !== clave), entrada];
    setBorradosPendientes(borradosPendientesRef.current);
    persistirBorradosPendientes();
    setShowDeleteConfirm(false);
    setPatientToDelete(null);
    programarVencimientoBorrado(clave, 10000);
  };

  // Deshacer UN borrado: su registro regresa a su lugar de la lista y
  // el borrado real nunca ocurre. Los demás en ventana siguen su curso.
  const deshacerBorrado = (clave) => {
    const entrada = borradosPendientesRef.current.find(b => b.clave === clave);
    if (!entrada) return;
    quitarBorradoPendiente(clave);
    const { registro, indice, entradaCola } = entrada;
    if (entradaCola) {
      // Era un registro solo de este dispositivo: su entrada regresa
      // a la cola offline y la fusión lo vuelve a pintar en la lista.
      encolarRegistro(entradaCola);
      setHistoryData(prev => fusionarPendientesEnLista(prev, [entradaCola]));
      return;
    }
    setHistoryData(prev => {
      if (prev.some(p => esMismoRegistro(p, registro))) return prev;
      const copia = [...prev];
      const pos = indice >= 0 && indice <= copia.length ? indice : 0;
      copia.splice(pos, 0, registro);
      return copia;
    });
  };

  // Al entrar con la cuenta: se restauran los borrados que quedaron en
  // ventana de una sesión anterior (la app se cerró a media ventana).
  // Los ya vencidos se ejecutan de inmediato; los vigentes reanudan su
  // ventana con el tiempo restante y sus registros quedan fuera del
  // historial que se cargue (aplicarHistorial los filtra por la ref).
  const borradosRestauradosRef = useRef(false);
  useEffect(() => {
    if (!userId || borradosRestauradosRef.current) return;
    borradosRestauradosRef.current = true;
    let guardados = [];
    try {
      guardados = JSON.parse(localStorage.getItem(`nutri_borrados_pendientes_${userId}`) || '[]');
    } catch (e) { guardados = []; }
    if (!Array.isArray(guardados) || guardados.length === 0) return;
    const ahora = Date.now();
    const vigentes = [];
    guardados.forEach((entrada) => {
      if (!entrada || !entrada.registro || !entrada.clave) return;
      if ((entrada.venceEn || 0) <= ahora) {
        ejecutarBorradoReal(entrada.registro);
      } else {
        vigentes.push(entrada);
        programarVencimientoBorrado(entrada.clave, entrada.venceEn - ahora);
      }
    });
    borradosPendientesRef.current = vigentes;
    setBorradosPendientes(vigentes);
    persistirBorradosPendientes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Cerrar sesión con borrados en ventana: se ejecutan TODOS antes de
  // salir (la sesión sigue viva para poder borrar). Los que fallen se
  // quedan persistidos y se ejecutan al próximo ingreso de la cuenta.
  const vaciarBorradosPendientes = async () => {
    const entradas = [...borradosPendientesRef.current];
    for (const entrada of entradas) {
      if (borradoTimersRef.current[entrada.clave]) {
        clearTimeout(borradoTimersRef.current[entrada.clave]);
        delete borradoTimersRef.current[entrada.clave];
      }
      const ok = await ejecutarBorradoReal(entrada.registro);
      if (ok) {
        borradosPendientesRef.current = borradosPendientesRef.current.filter(b => b.clave !== entrada.clave);
      }
    }
    setBorradosPendientes(borradosPendientesRef.current);
    persistirBorradosPendientes();
  };

  // --- CARGA DE HISTORIAL HÍBRIDO (CORREGIDO PARA HISTORIAL) ---
  // Crecimiento: entrar ya NO trae todo el historial de golpe. La
  // primera carga es la VENTANA reciente (los 200 registros más nuevos
  // de la cuenta) y el resto baja en segundo plano (o al instante con
  // «Cargar más» / al abrir el exportador). `historialListo` conserva
  // su significado de N4: historial COMPLETO descargado — hasta
  // entonces el exportador sigue bloqueado con su explicación.
  const LIMITE_VENTANA_HISTORIAL = 200;

  // Pasos 2–5 de siempre (Sheets + parseo + fusión + orden) sobre las
  // filas crudas de Supabase, compartidos por la ventana y la completa.
  const procesarFilasHistorial = async (supabaseData) => {
    // Traer de Google Sheets
    let sheetsData = [];
    if (scriptUrl && scriptUrl.trim() !== "" && !scriptUrl.includes("TU_URL")) {
      try {
        const response = await fetch(`${scriptUrl}?action=getHistory`);
        if (response.ok) sheetsData = await response.json();
      } catch (e) {
        console.warn("No se pudo obtener historial de Sheets.");
      }
    }
    // Procesar datos de Supabase para que incluyan su ID real de DB
    const sbParsed = supabaseData ? supabaseData.map(item => ({
      ...item.datos,
      dbId: item.id // <--- CLAVE: Guardamos el ID único de la fila
    })) : [];
    // Fusionar (Usando el dbId único para que no se borren citas del mismo día)
    // Ronda 2 (N8): los registros de Sheets quedan etiquetados con su
    // origen: dato de solo lectura de la cuenta que configuró SU enlace.
    const sheetsEtiquetados = (sheetsData || []).map(p => ({ ...p, _origenSheets: true }));
    const combined = [...sbParsed, ...sheetsEtiquetados];
    const uniqueData = Array.from(new Map(combined.map(item => [
      // CAMBIO CLAVE: Usamos el ID de la fila de la DB como llave
      item.dbId || `${item.ID || item.id}_${item.fecha}_${item.registroId}`,
      item
    ])).values());
    // Ordenar por fecha o ID de mayor a menor
    const ordenados = uniqueData.sort((a, b) => {
      const numA = parseInt(String(a.ID || 0).match(/\d+/)) || 0;
      const numB = parseInt(String(b.ID || 0).match(/\d+/)) || 0;
      return numB - numA;
    });
    // Fase Storage: las fotos que ya viven como referencia se
    // resuelven en lote a URLs firmadas en `_fotoSrc` (solo
    // presentación; los datos guardados no se tocan).
    return resolverFotosHistorial(supabase, ordenados);
  };

  // Fase Storage — migración perezosa de fotos heredadas: en la
  // primera carga con conexión de la sesión, cada registro cuya foto
  // siga en base64 se sube a Storage y su fila queda con la
  // referencia (migrarFotoHeredada re lee la fila antes de escribir:
  // una edición simultánea jamás se pisa). Sin conexión no se intenta
  // y el lector dual sigue mostrando el base64 tal cual. Una sola
  // pasada por sesión: si algo falla, se reintenta en la próxima.
  const migracionFotosRef = useRef(false);
  const migrarFotosHeredadas = async (items) => {
    if (!userId || migracionFotosRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const heredados = (items || []).filter((it) => it?.dbId && !it._origenSheets && esFotoBase64(it.foto || it.Foto || ''));
    if (heredados.length === 0) return;
    migracionFotosRef.current = true;
    for (const it of heredados) {
      try {
        const { dbId, _fotoSrc, _pendienteSubida, _localId, _origenSheets, ...datosItem } = it;
        const migrados = await migrarFotoHeredada(supabase, dbId, datosItem, userId);
        if (migrados) {
          const next = historyDataRef.current.map((x) => (x.dbId === dbId ? { ...migrados, dbId } : x));
          historyDataRef.current = next;
          setHistoryData(next);
          try { localStorage.setItem(`nutri_history_cache_${userId}`, JSON.stringify(next.slice(0, 30))); } catch (e) { /* sin almacenamiento */ }
        }
      } catch (e) {
        console.warn('Migración de foto heredada pendiente para la próxima sesión.', e);
      }
    }
  };

  // Aplica una lista ya procesada: fusiona los pendientes offline por
  // encima, actualiza estados y caché. `completo` = la lista ES todo
  // el historial de la cuenta (solo entonces historialListo se enciende).
  const aplicarHistorial = (sorted, completo) => {
    // Ronda 9 (punto 3): los registros con borrado EN VENTANA no
    // reaparecen al recargar el historial (su ventana puede venir de
    // una sesión anterior, restaurada al entrar).
    const visibles = (sorted || []).filter(r => !borradosPendientesRef.current.some(b => b.clave === claveBorradoDe(r)));
    const fusionada = fusionarPendientesEnLista(visibles, regPendientesRef.current);
    setHistoryData(fusionada);
    setHistorialError(false); // descarga sana: el aviso de error se apaga
    setHistorialOffline(false);
    if (completo) {
      historialCompletoRef.current = true;
      setHistorialListo(true); // ronda 2 (N4): la nube ya respondió completa
      setHayMasHistorial(false);
    }
    localStorage.setItem(`nutri_history_cache_${userId}`, JSON.stringify(fusionada.slice(0, 30)));
    // Si la nube respondió, la conexión vive: se aprovecha para
    // subir lo que la cola offline tenga pendiente.
    if (regPendientesRef.current.length > 0) subirRegistrosPendientes();
    // Fase Storage: con la nube respondiendo, las fotos heredadas en
    // base64 migran solas a Storage (pasada única por sesión).
    migrarFotosHeredadas(fusionada);
  };

  // Agendas ligeras de TODA la cuenta: una sola consulta que trae por
  // fila solo lo que la agenda necesita (folio, nombre, fechas y el
  // portionsJSON donde vive la próxima cita) — sin la foto ni el resto
  // de `datos`, que es el peso grande. Si falla, las citas se siguen
  // construyendo solo con el historial cargado, como antes.
  const cargarAgendasLigeras = async () => {
    if (!userId) return;
    try {
      const { data, error } = await supabase
        .from('pacientes')
        .select('id, paciente_uid, nombre, fecha, folio:datos->>folio, fechaISO:datos->>fechaISO, creadoEn:datos->>creadoEn, portionsJSON:datos->>portionsJSON')
        .eq('nutriologo_id', userId);
      if (error) throw error;
      setAgendasLigeras((data || []).map(r => ({
        dbId: r.id,
        pacienteUid: r.paciente_uid || undefined,
        paciente_uid: r.paciente_uid || undefined,
        nombre: r.nombre || '',
        fecha: r.fecha || '',
        folio: r.folio ? Number(r.folio) : undefined,
        fechaISO: r.fechaISO || undefined,
        creadoEn: r.creadoEn || undefined,
        portionsJSON: r.portionsJSON || '',
        _soloAgenda: true // versión ligera: jamás se guarda desde aquí
      })));
    } catch (e) {
      console.warn('Agendas ligeras no disponibles; las citas usan solo el historial cargado.', e);
    }
  };

  // La carga COMPLETA (sin límite): en segundo plano tras entrar, al
  // tocar «Cargar más» o al abrir el exportador. Al terminar, el
  // exportador se desbloquea con el historial entero (N4).
  const cargarHistorialCompleto = async (silent = true) => {
    if (!userId || cargandoCompletoRef.current || historialCompletoRef.current) return;
    cargandoCompletoRef.current = true;
    if (!silent) setIsLoadingHistory(true);
    try {
      const { data, error } = await supabase
        .from('pacientes')
        .select('id, datos')
        .eq('nutriologo_id', userId)
        .order('id', { ascending: false });
      if (error) throw error;
      const sorted = await procesarFilasHistorial(data);
      aplicarHistorial(sorted, true);
    } catch (e) {
      // La ventana sigue en pantalla y el exportador sigue bloqueado
      // con su explicación honesta: no se finge un historial completo.
      console.error('Error al cargar el historial completo:', e);
    } finally {
      cargandoCompletoRef.current = false;
      if (!silent) setIsLoadingHistory(false);
    }
  };

  const fetchHistory = async (silent = false) => {
    if (!userId) return;

    if (!silent) setIsLoadingHistory(true);
    try {
      // 1. Traer de Supabase (Pedimos el 'id' único de la fila y los 'datos')
      // Ronda 3 (hallazgo 1): el error de la consulta SÍ se revisa. Si la
      // descarga falla, NO se toca la lista mostrada ni la caché local
      // (antes el resultado nulo se fusionaba como si fuera la lista
      // real: la vista quedaba «vacía» y la caché se sobrescribía con
      // ese vacío, como si los pacientes se hubieran borrado).
      // Crecimiento: si el historial completo aún no baja en esta
      // sesión, la consulta se acota a la VENTANA de los 200 más
      // recientes; si ya bajó completo, se sigue trayendo todo.
      let consulta = supabase
        .from('pacientes')
        .select('id, datos')
        .eq('nutriologo_id', userId)
        .order('id', { ascending: false });
      if (!historialCompletoRef.current) consulta = consulta.limit(LIMITE_VENTANA_HISTORIAL);
      const { data: supabaseData, error: errorDescarga } = await consulta;

      if (errorDescarga) {
        console.error("Error al descargar el historial:", errorDescarga);
        // Modo offline: si en pantalla YA hay una copia válida (la
        // caché de este dispositivo o la última descarga buena), el
        // aviso es «estás viendo tu copia local», no un error de
        // descarga. El error con «Reintentar» (hallazgo 1) queda para
        // cuando no hay NADA que mostrar: sin caché y sin descarga.
        if (historyDataRef.current.length > 0) setHistorialOffline(true);
        else setHistorialError(true);
        return; // la lista y la caché quedan exactamente como estaban
      }

      const sorted = await procesarFilasHistorial(supabaseData);
      const completo = historialCompletoRef.current || (supabaseData?.length || 0) < LIMITE_VENTANA_HISTORIAL;
      aplicarHistorial(sorted, completo);
      cargarAgendasLigeras();
      if (!completo) {
        // Hay más historia que la ventana: se avisa con «Cargar más» y
        // el resto baja en segundo plano sin bloquear la entrada.
        setHayMasHistorial(true);
        setTimeout(() => { cargarHistorialCompleto(true); }, 1200);
      }
    } catch (e) {
      console.error("Error historial:", e);
      // Ronda 3 (hallazgo 1) + modo offline: una excepción en la carga
      // tampoco pisa la lista ni la caché. Con copia en pantalla el
      // aviso es «copia local»; sin nada que mostrar, error con
      // «Reintentar».
      if (historyDataRef.current.length > 0) setHistorialOffline(true);
      else setHistorialError(true);
    } finally {
      if (!silent) setIsLoadingHistory(false);
    }
  };

  // Crecimiento: al abrir el exportador con el historial aún en
  // ventana, la carga completa se dispara en ese momento (el bloqueo
  // de historialListo sigue vigente hasta que TODO esté descargado).
  useEffect(() => {
    if (showExportModal && !historialListo) cargarHistorialCompleto(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showExportModal, historialListo]);

  // Ronda 4 (punto 7): BUSCAR dispara la descarga del historial
  // COMPLETO si la ventana aún no lo trae todo, para que la búsqueda
  // alcance también los registros viejos (y el teléfono). Se dispara
  // una sola vez por búsqueda; el candado se libera al limpiar el texto.
  const busquedaDisparadaRef = useRef(false);
  useEffect(() => {
    const termino = (historySearchTerm || '').trim();
    if (!termino) { busquedaDisparadaRef.current = false; return; }
    if (!showHistoryModal || historialListo || busquedaDisparadaRef.current) return;
    busquedaDisparadaRef.current = true;
    cargarHistorialCompleto(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historySearchTerm, showHistoryModal, historialListo]);

  // --- EXPORTAR REGISTROS DE PACIENTES (BD) ---
  // Descarga local de TODOS los registros de la cuenta en sesión (los que ya
  // trajo fetchHistory, aislados por nutriologo_id). No envía datos a terceros.
  const handleExportarPacientes = async (formato) => {
    if (!historyData || historyData.length === 0) {
      setAlertMessage(t('exportar_sin_registros', 'No tienes registros de pacientes para exportar todavía.'));
      return;
    }
    // Ronda 2 (N4): nada de archivos parciales en silencio — si la
    // primera sincronización del historial sigue en curso, se avisa y
    // no se exporta (lo visible podría ser solo la caché de 30).
    if (!historialListo) {
      setAlertMessage(t('exportar_descargando', 'Tu historial aún se está descargando de la nube: espera unos segundos a que termine la sincronización y vuelve a exportar, para que el archivo salga completo.'));
      return;
    }
    setIsExporting(true);
    const fecha = new Date().toISOString().slice(0, 10);
    let avisoFotos = '';
    // Ronda 8 (punto 3): el paciente de PRÁCTICA NUNCA se exporta.
    const registrosExportables = historyData.filter(r => !esRegistroPractica(r));
    try {
      if (formato === 'xml') {
        // Fase Storage: el XML completo sigue llevando la imagen
        // incrustada — las fotos que hoy son referencia se descargan
        // y se incrustan como data URI; las que no se puedan bajar
        // (sin conexión) se omiten y se avisa, nunca se truena.
        const prep = await prepararRegistrosParaExportar(supabase, registrosExportables);
        if (prep.fotosFaltantes > 0) {
          avisoFotos = t('exportar_aviso_fotos', { defaultValue: ' {{n}} foto(s) no se pudieron incluir por falta de conexión; el resto del archivo va completo.', n: prep.fotosFaltantes });
        }
        const xml = construirXmlPacientes(prep.registros, usuarioEmail);
        descargarArchivo(xml, `pacientes-nutri-health-${fecha}.xml`, 'application/xml;charset=utf-8');
      } else if (formato === 'xml-ligero') {
        const xml = construirXmlPacientes(registrosExportables, usuarioEmail, { incluirFoto: false });
        descargarArchivo(xml, `pacientes-nutri-health-${fecha}-sin-foto.xml`, 'application/xml;charset=utf-8');
      } else {
        const XLSX = await import('xlsx');
        const filas = construirFilasPacientes(registrosExportables);
        const hoja = XLSX.utils.json_to_sheet(filas);
        hoja['!cols'] = Object.keys(filas[0] || {}).map((k) => ({
          wch: Math.min(48, Math.max(13, k.length + 3))
        }));
        const resumen = XLSX.utils.aoa_to_sheet(construirResumenPacientes(registrosExportables));
        resumen['!cols'] = [{ wch: 34 }, { wch: 12 }, { wch: 18 }, { wch: 14 }];
        const libro = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(libro, resumen, 'Resumen');
        XLSX.utils.book_append_sheet(libro, hoja, 'Pacientes');
        XLSX.writeFile(libro, `pacientes-nutri-health-${fecha}.xlsx`);
      }
      setShowExportModal(false);
      // Ronda 14 (punto 5): singular cuidado — «Se exportó 1 registro…».
      setAlertMessage(registrosExportables.length === 1
        ? t('exportar_ok_uno', { defaultValue: 'Se exportó 1 registro de pacientes.{{aviso}}', aviso: avisoFotos })
        : t('exportar_ok', { defaultValue: 'Se exportaron {{n}} registros de pacientes.{{aviso}}', n: registrosExportables.length, aviso: avisoFotos }));
    } catch (e) {
      console.error("Error al exportar pacientes:", e);
      setAlertMessage(t('exportar_error', 'No se pudo generar el archivo de exportación. Inténtalo de nuevo.'));
    } finally {
      setIsExporting(false);
    }
  };

  // --- CARGAR PACIENTE PARA EDICIÓN (CORREGIDO) ---
  const loadPatientForEditing = (p, isNewConsultation = false) => {
    // Modo offline: un registro pendiente de subir aún no tiene dbId;
    // su identidad es su idLocal y guardar seguirá siendo una
    // INSERCIÓN (nunca un UPDATE contra un id que no existe).
    const esPendienteLocal = !isNewConsultation && !!p._pendienteSubida && !!p._localId && !p.dbId;
    // Si es Nueva Cita, obligamos a que el ID sea null para que sea un INSERT
    const dbIdParaCargar = isNewConsultation ? null : (esPendienteLocal ? null : (p.dbId || p.id || null));

    setCurrentRecordId(dbIdParaCargar);
    setPendienteLocalId(esPendienteLocal ? p._localId : null);

    const d = p.datos ? p.datos : p;

    // Identidad, fecha y folio del expediente (arreglos #3 y #6): se
    // conserva el uid que el registro ya traiga; si es un registro anterior
    // sin uid propio, se usa su nombre normalizado (su agrupación histórica)
    // para no partir el expediente. Al editar, la fecha original queda fija.
    const nombreCargado = d.nombre || d.Nombre || d.Name || '';
    setPacienteUidActual(d.pacienteUid || d.paciente_uid || uidDesdeNombre(nombreCargado) || null);
    setFechaConsultaActual(isNewConsultation ? hoyISO() : fechaAISO(d.fechaISO || d.fecha || d.Fecha, d.creadoEn || d.dbCreatedAt || d.created_at));
    setFolioActual(isNewConsultation ? null : (folioDeRegistro({ ...d, dbId: p.dbId }) || null));
    setCreadoEnActual(d.creadoEn || null);
    // Ronda 14 (punto 6): si el registro YA trae datos ISAK capturados
    // (diámetros, brazo flexionado, supraespinal…), el módulo abre
    // ACTIVO en su expediente: no hay que re-activarlo en cada visita.
    const tieneDatosISAK = ['pliegueSupraespinal', 'pliegueAbdominal', 'circBrazoFlex', 'circPantorrilla', 'diamHumero']
      .some(k => parseFloat(d[k]) > 0);

    // Fase Storage: la foto guardada puede ser una referencia de
    // Storage; el formulario muestra su URL firmada temporal y la
    // referencia original queda en fotoOrigenRef, para que al guardar
    // sin tocar la foto se restaure la referencia (nunca la URL).
    // Si el registro ya trae su `_fotoSrc` resuelto (viene del
    // historial), se aprovecha sin pedir otra firma.
    const fotoCruda = d.foto || d.Foto || '';
    const fotoYaResuelta = esFotoStorage(fotoCruda) ? (p._fotoSrc || '') : fotoCruda;
    fotoOrigenRef.current = { guardada: fotoCruda, mostrada: fotoYaResuelta };

    // Datos Generales (arreglo #1: sin valores inventados al cargar; lo que
    // el registro no traiga queda vacío, «sin capturar»)
    setPatient({
      nombre: nombreCargado,
      edad: d.edad ?? d.Edad ?? '',
      genero: d.genero || d.Genero || d.Género || '',
      peso: d.peso ?? d.Peso ?? '',
      talla: d.talla ?? d.Talla ?? '',
      motivoConsulta: d.motivoConsulta || d.Motivo || d['Motivo de Consulta'] || '',
      suplementos: d.suplementos || d.Suplementos || '',
      foto: fotoYaResuelta
    });

    // Referencia sin URL a la mano (p. ej. el registro abierto no vino
    // del historial): se firma ahora y se muestra al llegar, sin pisar
    // una foto que el nutriólogo ya haya cambiado mientras tanto.
    if (esFotoStorage(fotoCruda) && !fotoYaResuelta) {
      resolverFotoSrc(supabase, fotoCruda).then((url) => {
        if (!url) return;
        if (fotoOrigenRef.current?.guardada === fotoCruda) {
          fotoOrigenRef.current = { guardada: fotoCruda, mostrada: url };
        }
        setPatient((prev) => (prev.foto === '' ? { ...prev, foto: url } : prev));
      }).catch(() => { /* sin red: el formulario queda sin la foto visible; el dato guardado no se toca */ });
    }

    // Antropometría
    setAntropo({
      pliegueTri: d.pliegueTri || d.PliegueTri || '',
      pliegueSub: d.pliegueSub || d.PliegueSub || '',
      pliegueSupra: d.pliegueSupra || d.PliegueSupra || '',
      pliegueBici: d.pliegueBici || d.PliegueBici || '',
      pliegueSupraespinal: d.pliegueSupraespinal || '',
      pliegueAbdominal: d.pliegueAbdominal || '',
      pliegueMuslo: d.pliegueMuslo || '',
      plieguePantorrilla: d.plieguePantorrilla || '',
      circBrazo: d.circBrazo || d.CircBrazo || '',
      circBrazoFlex: d.circBrazoFlex || '',
      circCintura: d.circCintura || d.CircCintura || '',
      circCadera: d.circCadera || d.CircCadera || '',
      circPantorrilla: d.circPantorrilla || '',
      diamMuneca: d.diamMuneca || d.DiamMuneca || '',
      diamHumero: d.diamHumero || '',
      diamFemur: d.diamFemur || d.DiamFemur || ''
    });

    // Recuperación Profunda
    try {
      const jsonKey = Object.keys(d).find(k => k.toLowerCase().replace(/[^a-z0-9]/g, '').includes('portionsjson'));
      const jsonContent = jsonKey ? d[jsonKey] : null;

      if (jsonContent) {
        const parsed = typeof jsonContent === 'string' ? JSON.parse(jsonContent) : jsonContent;

        if (parsed.portions) setPortions(parsed.portions);
        if (parsed.energySettings) setEnergySettings(parsed.energySettings);
        if (parsed.macros) setMacros(parsed.macros);
        if (parsed.distribution) setDistribution(parsed.distribution);
        if (parsed.extras) {
          if (isNewConsultation) {
            // Ronda 2 (N2): una consulta NUEVA no hereda el cobro ni la
            // próxima cita de la consulta anterior (eso duplicaba
            // ingresos «Pagado» y resucitaba citas viejas). Se parte de
            // los extras base y solo se conserva lo que es DEL PACIENTE
            // (teléfono, marcas, labs, metas…), nunca finanzas ni agenda.
            const heredados = { ...parsed.extras };
            delete heredados.finance;
            delete heredados.agendaDate;
            delete heredados.agendaTime;
            setExtras({
              countryCode: '+52', phone: '', recall: '', agendaDate: '', agendaTime: '', pesoMeta: '', workoutGoal: '', workoutRoutine: '',
              labs: { glucosa: '', colesterol: '', trigliceridos: '', notas: '' }, labsFeedback: '',
              finance: { monto: '', metodo: 'Efectivo', estado: 'Pagado', notas: '' }, brands: [], activeRecipes: [], showISAK: false, groceryCost: '', groceryCost2: '',
              ...heredados,
              ...(tieneDatosISAK ? { showISAK: true } : {})
            });
          } else {
            setExtras(prev => ({ ...prev, ...parsed.extras, ...(tieneDatosISAK ? { showISAK: true } : {}) }));
          }
        } else if (isNewConsultation) {
          // Sin extras guardados: tampoco se arrastra lo que el formulario
          // anterior tuviera capturado en finanzas o agenda.
          setExtras(prev => ({ ...prev, agendaDate: '', agendaTime: '', finance: { monto: '', metodo: 'Efectivo', estado: 'Pagado', notas: '' }, ...(tieneDatosISAK ? { showISAK: true } : {}) }));
        }

        // Cuestionario Clínico
        const savedHistory = parsed.medicalHistory || parsed.historialMedico || parsed.medical_history;
        if (savedHistory && Array.isArray(savedHistory)) {
          const merged = DEFAULT_MEDICAL_HISTORY.map(defItem => {
            const found = savedHistory.find(s => s.id === defItem.id);
            return found ? { ...defItem, siNo: found.siNo || '', obs: found.obs || '' } : defItem;
          });
          setMedicalHistory(merged);
        } else {
          setMedicalHistory(DEFAULT_MEDICAL_HISTORY);
        }

        if (parsed.antropoCompleto) {
          setAntropo(prev => ({ ...prev, ...parsed.antropoCompleto }));
        }
      }
    } catch (e) {
      console.error("Error desempacando portionsJSON:", e);
    }

    // Textos Libres
    setMenuText(d.menuText || d.MenuA || '');
    setMenuText2(d.menuText2 || d.MenuB || '');
    setMenuOptionsCount((d.menuText2 || d.MenuB) ? 2 : 1);
    setNotesText(d.notesText || d.Notas || '');
    setGroceryListText(d.groceryListText || d.groceryListText2 || '');

    setShowHistoryModal(false);
    setActiveTab('historia');
    pendienteBaselineRef.current = true; // el formulario cargado es la nueva base «sin cambios»
    setAlertMessage(isNewConsultation ? t('consulta_nueva_msg', 'Iniciando nueva consulta: se copiaron los datos del paciente; el cobro y la próxima cita empiezan en blanco.') : t('expediente_cargado', 'Expediente cargado para editar.'));
  };

  // --- ARREGLO #2: QUE NINGUNA CAPTURA SE PIERDA EN SILENCIO ---
  // Se vigila el formulario contra una «foto» base (lo último cargado o
  // guardado). Si hay cambios sin guardar: (a) cargar otro paciente desde el
  // Historial pide confirmación antes de descartar, y (b) se guarda un
  // borrador automático local que sobrevive a una recarga y se ofrece
  // recuperar al volver.
  const capturarFormulario = () => ({
    patient, antropo, portions, distribution, extras, medicalHistory,
    menuText, menuText2, notesText, groceryListText, groceryListText2,
    currentRecordId, pacienteUidActual, fechaConsultaActual, folioActual, creadoEnActual, pendienteLocalId
  });
  const serializarFormulario = () => JSON.stringify(capturarFormulario());

  const aplicarFormulario = (f) => {
    if (!f) return;
    if (f.patient) setPatient(f.patient);
    if (f.antropo) setAntropo(f.antropo);
    if (f.portions) setPortions(f.portions);
    if (f.distribution) setDistribution(f.distribution);
    if (f.extras) setExtras(prev => ({ ...prev, ...f.extras }));
    // Ronda 14 (punto 6): un borrador con datos ISAK también abre el módulo activo.
    if (f.antropo && ['pliegueSupraespinal', 'pliegueAbdominal', 'circBrazoFlex', 'circPantorrilla', 'diamHumero'].some(k => parseFloat(f.antropo[k]) > 0)) {
      setExtras(prev => ({ ...prev, showISAK: true }));
    }
    if (Array.isArray(f.medicalHistory)) setMedicalHistory(f.medicalHistory);
    setMenuText(f.menuText || '');
    setMenuText2(f.menuText2 || '');
    setMenuOptionsCount(f.menuText2 ? 2 : 1);
    setNotesText(f.notesText || '');
    setGroceryListText(f.groceryListText || '');
    setGroceryListText2(f.groceryListText2 || '');
    setCurrentRecordId(f.currentRecordId || null);
    setPendienteLocalId(f.pendienteLocalId || null);
    setPacienteUidActual(f.pacienteUidActual || null);
    setFechaConsultaActual(f.fechaConsultaActual || hoyISO());
    setFolioActual(f.folioActual || null);
    setCreadoEnActual(f.creadoEnActual || null);
    setActiveTab('historia');
  };

  // Al cargar/guardar/reiniciar, la siguiente foto del formulario se vuelve
  // la base «sin cambios» y el borrador deja de hacer falta.
  useEffect(() => {
    if (pendienteBaselineRef.current) {
      pendienteBaselineRef.current = false;
      borradorPendienteRef.current = null;
      setSnapshotHash(serializarFormulario());
      try { localStorage.removeItem(`nutri_borrador_${userId}`); } catch (e) { /* sin almacenamiento */ }
    }
  });

  // Foto inicial (formulario en blanco) al montar.
  useEffect(() => {
    if (snapshotHash === null) setSnapshotHash(serializarFormulario());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hashFormularioActual = serializarFormulario();
  useEffect(() => {
    setFormDirty(snapshotHash !== null && hashFormularioActual !== snapshotHash);
  }, [hashFormularioActual, snapshotHash]);

  // Borrador automático (ronda 2, N9): se guarda AL MOMENTO de cada
  // cambio sin guardar —también si el paciente nuevo aún no tiene
  // nombre— y se vuelve a volcar al ocultar/cerrar la pestaña. Ya no
  // hay ventana de 1 segundo ni capturas «sin nombre» sin respaldo: el
  // banner que promete «tu borrador se guarda solo» ahora es verdad.
  useEffect(() => {
    if (!userId || !formDirty) { borradorPendienteRef.current = null; return; }
    const borrador = { guardadoEn: new Date().toISOString(), formulario: capturarFormulario() };
    borradorPendienteRef.current = borrador;
    try { localStorage.setItem(`nutri_borrador_${userId}`, JSON.stringify(borrador)); } catch (e) { /* sin almacenamiento */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formDirty, hashFormularioActual, userId]);

  // Volcado extra del borrador al ocultar la pestaña o antes de cerrar.
  useEffect(() => {
    if (!userId) return;
    const volcar = () => {
      if (!borradorPendienteRef.current) return;
      try { localStorage.setItem(`nutri_borrador_${userId}`, JSON.stringify(borradorPendienteRef.current)); } catch (e) { /* sin almacenamiento */ }
    };
    const alOcultar = () => { if (document.visibilityState === 'hidden') volcar(); };
    document.addEventListener('visibilitychange', alOcultar);
    window.addEventListener('beforeunload', volcar);
    return () => {
      document.removeEventListener('visibilitychange', alOcultar);
      window.removeEventListener('beforeunload', volcar);
    };
  }, [userId]);

  // Al entrar, ofrecer recuperar el borrador de una sesión interrumpida.
  useEffect(() => {
    if (!userId) return;
    try {
      const raw = localStorage.getItem(`nutri_borrador_${userId}`);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      // Ronda 2 (N9): el borrador también puede ser de un paciente nuevo
      // aún sin nombre; se ofrece recuperar igual (la tarjeta lo rotula
      // «un paciente»).
      if (parsed?.formulario) {
        setBorradorRecuperable(parsed);
      }
    } catch (e) { /* borrador ilegible: se ignora */ }
  }, [userId]);

  const recuperarBorrador = () => {
    if (!borradorRecuperable) return;
    setSnapshotHash(serializarFormulario()); // la base pasa a ser lo que había en pantalla
    aplicarFormulario(borradorRecuperable.formulario);
    setBorradorRecuperable(null);
    setAlertMessage(t('borrador_recuperado', 'Borrador recuperado. Revísalo y toca Guardar para enviarlo a tu nube privada.'));
  };

  const descartarBorrador = () => {
    try { localStorage.removeItem(`nutri_borrador_${userId}`); } catch (e) { /* sin almacenamiento */ }
    setBorradorRecuperable(null);
  };

  // Cargar otro paciente SIN perder lo capturado: si hay cambios sin
  // guardar, primero se pregunta (guardar / descartar / cancelar).
  const ejecutarCargaPaciente = (p, isNew, despues) => {
    loadPatientForEditing(p, isNew);
    if (despues) despues();
  };

  const solicitarCargaPaciente = (p, isNew, despues) => {
    if (formDirty) {
      setPacientePendiente({ p, isNew, despues });
      setShowSwitchConfirm(true);
    } else {
      ejecutarCargaPaciente(p, isNew, despues);
    }
  };

  const confirmarCambioPaciente = async (guardar) => {
    const pendiente = pacientePendiente;
    setShowSwitchConfirm(false);
    setPacientePendiente(null);
    if (!pendiente) return;
    if (guardar) {
      const ok = await handleSave();
      if (!ok) return; // el guardado falló: no se cambia de paciente
    }
    ejecutarCargaPaciente(pendiente.p, pendiente.isNew, pendiente.despues);
  };

  // --- AGENDA POR CITA VIGENTE (ronda 2, N6) ---
  // La agenda se deriva de la cita VIGENTE de cada paciente: de todos
  // sus registros se toma el más reciente y SOLO su próxima cita
  // cuenta. «Citas de hoy» y el Mini Calendario ya no muestran la
  // misma cita dos veces ni citas viejas de consultas anteriores.
  const citasVigentes = (() => {
    // Fuentes combinadas (crecimiento): (a) las agendas LIGERAS de
    // toda la cuenta — así la cita vigente de un paciente antiguo,
    // fuera de la ventana reciente de 200, NO se pierde — y (b) el
    // historial cargado, cuya versión completa manda sobre la ligera
    // del mismo registro (y trae los cambios locales aún sin subir).
    const porRegistro = new Map();
    agendasLigeras.forEach((r) => { if (r.dbId != null) porRegistro.set(Number(r.dbId), r); });
    historyData.forEach((r) => { if (r.dbId != null) porRegistro.set(Number(r.dbId), r); });
    const candidatos = [...porRegistro.values(), ...historyData.filter((r) => r.dbId == null)];
    const porPaciente = new Map();
    candidatos.forEach((h) => {
      const clave = h.pacienteUid || h.paciente_uid || uidDesdeNombre(h.Nombre || h.nombre || h.Name || '');
      if (!clave) return;
      const actual = porPaciente.get(clave);
      // El más reciente manda (esRegistroMasReciente: creadoEn, luego
      // fecha de consulta —con parseRecordDate, ronda 3 #10—, luego
      // dbId; un pendiente de subir manda sobre la fila del servidor).
      if (!actual || esRegistroMasReciente(h, actual)) porPaciente.set(clave, h);
    });
    return Array.from(porPaciente.values())
      .map((registro) => ({ registro, extras: getRecordExtras(registro) }))
      // Ronda 9 (punto 2): el paciente de PRÁCTICA queda fuera de la
      // agenda también — ni «Citas de hoy» ni el Mini Calendario lo
      // muestran como un paciente real (finanzas, cobranza y
      // exportaciones ya lo excluían; la agenda era el hueco).
      .filter((x) => x.extras && x.extras.agendaDate && !esRegistroPractica(x.registro));
  })();

  // Citas del día: visibles para todos los planes.
  const hoyISOValor = hoyISO();
  const citasDeHoy = citasVigentes
    .filter((x) => x.extras.agendaDate === hoyISOValor)
    .sort((a, b) => String(a.extras.agendaTime || '').localeCompare(String(b.extras.agendaTime || '')));

  // Reagendar DE VERDAD (ronda 2, #9): modal rápido de fecha y hora que
  // actualiza la cita en la nube sin obligar a abrir todo el expediente
  // (antes solo cargaba el expediente y aún había que cambiar la fecha
  // a mano y guardar).
  const [reagendarTarget, setReagendarTarget] = useState(null);
  const [reagFecha, setReagFecha] = useState('');
  const [reagHora, setReagHora] = useState('');
  const [isReagendando, setIsReagendando] = useState(false);
  const reagendarPaciente = async (p) => {
    if (p?._soloAgenda && p?.dbId) {
      // Registro LIGERO (fuera de la ventana reciente): antes de
      // reagendar se trae su fila COMPLETA. Guardar desde la versión
      // ligera pisaría el resto de los datos del expediente.
      try {
        const { data, error } = await supabase.from('pacientes').select('id, datos').eq('id', p.dbId).single();
        if (error) throw error;
        const completo = { ...data.datos, dbId: data.id };
        const ex = getRecordExtras(completo) || {};
        setReagendarTarget(completo);
        setReagFecha(ex.agendaDate || hoyISO());
        setReagHora(ex.agendaTime || '');
      } catch (e) {
        console.error('Error al cargar el expediente para reagendar:', e);
        setAlertMessage(t('reag_cargar_error', 'No se pudo cargar el expediente completo para reagendar (revisa tu conexión).'));
      }
      return;
    }
    if (!p?.dbId && !p?._localId) {
      // Registro de solo lectura (Sheets): se conserva la ruta anterior.
      // (Un registro pendiente de subir SÍ tiene _localId: se reagenda
      // sobre su propia entrada de la cola offline, abajo.)
      solicitarCargaPaciente(p, false, () => {
        setIsRightDrawerOpen(true);
        setExpandedTool('agenda');
      });
      return;
    }
    const ex = getRecordExtras(p) || {};
    setReagendarTarget(p);
    setReagFecha(ex.agendaDate || hoyISO());
    setReagHora(ex.agendaTime || '');
  };
  const confirmarReagendar = async () => {
    const p = reagendarTarget;
    if (!p) return;
    if (!reagFecha) { setAlertMessage(t('reag_elige_fecha', 'Elige la nueva fecha de la cita.')); return; }
    setIsReagendando(true);
    // historyData ya trae el `datos` aplanado + dbId: se reconstruye el
    // registro completo actualizando SOLO la agenda dentro de portionsJSON.
    // (`base` se construye ANTES del try: la ruta offline del catch lo usa.)
    // Las marcas de vista (_pendienteSubida/_localId) NO viajan en los
    // datos que se guardan: son solo de esta pantalla. Tampoco
    // `_fotoSrc` (Fase Storage): es la URL firmada de presentación de
    // la foto; la referencia guardada viaja en `base.foto`, intacta.
    const { dbId, _pendienteSubida, _localId, _fotoSrc, ...base } = p;
    let portions = {};
    try { portions = base.portionsJSON ? JSON.parse(base.portionsJSON) : {}; } catch (e) { portions = {}; }
    try {
      portions.extras = { ...(portions.extras || {}), agendaDate: reagFecha, agendaTime: reagHora };
      base.portionsJSON = JSON.stringify(portions);
      if (base.extras) base.extras = { ...base.extras, agendaDate: reagFecha, agendaTime: reagHora };
      if (p._localId && !p.dbId) {
        // Registro que solo vive en este dispositivo: la nueva cita
        // se anota en su propia entrada de la cola offline y subirá
        // junto con el registro cuando vuelva la conexión.
        const entry = regPendientesRef.current.find(x => x.localId === p._localId);
        if (entry) {
          const actualizada = { ...entry, datos: base };
          encolarRegistro(actualizada);
          reflejarPendienteEnLista(actualizada);
        }
        setReagendarTarget(null);
        setAlertMessage(t('msg_reag_offline', { defaultValue: 'Sin conexión: la cita de {{nombre}} quedó reagendada al {{fecha}}{{horaTxt}} en este dispositivo; se subirá con el registro cuando vuelva tu conexión.', nombre: p.Nombre || p.nombre || t('el_paciente', 'el paciente'), fecha: reagFecha, horaTxt: reagHora ? ` ${t('hora_a_las', 'a las')} ${reagHora}` : '' }));
        return;
      }
      const { error } = await supabase.from('pacientes').update({ datos: base }).eq('id', p.dbId);
      if (error) throw error;
      // Ronda 3 (#6): si el registro reagendado es el que está ABIERTO en
      // el formulario, la cita TAMBIÉN se guarda directo en la nube (la
      // ruta de arriba, igual que con cualquier otro paciente) y el
      // formulario se sincroniza con la nueva fecha/hora para que
      // pantalla y nube coincidan. Antes este caso solo movía la fecha
      // en el formulario y había que guardar el expediente a mano (dos
      // pasos disfrazados de uno). El resto de la captura no se toca.
      if (currentRecordId && Number(p.dbId) === Number(currentRecordId)) {
        handleExtrasChange('agendaDate', reagFecha);
        handleExtrasChange('agendaTime', reagHora);
      }
      setReagendarTarget(null);
      setAlertMessage(t('msg_reag_ok', { defaultValue: 'Cita de {{nombre}} movida al {{fecha}}{{horaTxt}}. Ya quedó guardada.', nombre: p.Nombre || p.nombre || t('el_paciente', 'el paciente'), fecha: reagFecha, horaTxt: reagHora ? ` ${t('hora_a_las', 'a las')} ${reagHora}` : '' }));
      fetchHistory(true);
    } catch (e) {
      console.error('Error al reagendar:', e);
      if (p.dbId && esErrorDeRed(e)) {
        // Reagenda sin conexión: se encola como operación «agenda»
        // (un UPDATE por dbId: idempotente, reintentarlo no duplica) y
        // la lista refleja la nueva cita desde ya.
        const entry = { localId: `age_${p.dbId}`, op: 'agenda', dbId: p.dbId, datos: base, nombre: p.Nombre || p.nombre || '', encoladoEn: new Date().toISOString() };
        encolarRegistro(entry);
        reflejarPendienteEnLista(entry);
        if (currentRecordId && Number(p.dbId) === Number(currentRecordId)) {
          handleExtrasChange('agendaDate', reagFecha);
          handleExtrasChange('agendaTime', reagHora);
        }
        setReagendarTarget(null);
        setAlertMessage(t('msg_reag_offline2', { defaultValue: 'Sin conexión: la cita de {{nombre}} quedó reagendada al {{fecha}}{{horaTxt}} en este dispositivo y se subirá sola cuando vuelva tu conexión.', nombre: p.Nombre || p.nombre || t('el_paciente', 'el paciente'), fecha: reagFecha, horaTxt: reagHora ? ` ${t('hora_a_las', 'a las')} ${reagHora}` : '' }));
        return;
      }
      setAlertMessage(t('reag_error', 'No se pudo reagendar la cita (revisa tu conexión). El cambio no se guardó.'));
    } finally {
      setIsReagendando(false);
    }
  };

  // Ronda 5 (punto 3): «MARCAR PAGADO» DESDE LA LISTA DE COBRANZA —
  // cobrar en el momento sin abrir el expediente completo ni guardar
  // todo el registro: se actualiza SOLO el finance dentro de
  // portionsJSON (mismo patrón probado de reagendar: nube, cola
  // offline para registros locales y operación encolada sin conexión).
  const [pagoTarget, setPagoTarget] = useState(null);
  const [pagoFecha, setPagoFecha] = useState('');
  const [pagoMetodo, setPagoMetodo] = useState('Efectivo');
  const [isPagando, setIsPagando] = useState(false);
  const marcarPagado = (registro) => {
    if (!registro?.dbId && !registro?._localId) {
      // Registro de solo lectura (Sheets): no hay fila que actualizar.
      setAlertMessage(t('pago_solo_lectura', 'Este registro es de solo lectura (vino de tu hoja de cálculo): ábrelo para registrar el pago desde su expediente.'));
      return;
    }
    const fin = getRecordFinance(registro) || {};
    setPagoTarget(registro);
    setPagoFecha(hoyISO());
    setPagoMetodo(fin.metodo || 'Efectivo');
  };
  const confirmarPago = async () => {
    const p = pagoTarget;
    if (!p) return;
    if (!pagoFecha) { setAlertMessage(t('pago_elige_fecha', 'Elige la fecha de pago.')); return; }
    setIsPagando(true);
    const { dbId, _pendienteSubida, _localId, _fotoSrc, ...base } = p;
    let portions = {};
    try { portions = base.portionsJSON ? JSON.parse(base.portionsJSON) : {}; } catch (e) { portions = {}; }
    const finPrevio = (portions.extras && portions.extras.finance) || getRecordFinance(p) || {};
    const nuevoFinance = { ...finPrevio, estado: 'Pagado', fechaPago: pagoFecha, metodo: pagoMetodo };
    const nombreP = p.Nombre || p.nombre || t('el_paciente', 'el paciente');
    try {
      portions.extras = { ...(portions.extras || {}), finance: nuevoFinance };
      base.portionsJSON = JSON.stringify(portions);
      if (base.extras) base.extras = { ...base.extras, finance: nuevoFinance };
      if (p._localId && !p.dbId) {
        // Registro que solo vive en este dispositivo: el pago se
        // anota en su propia entrada de la cola offline.
        const entry = regPendientesRef.current.find(x => x.localId === p._localId);
        if (entry) {
          const actualizada = { ...entry, datos: base };
          encolarRegistro(actualizada);
          reflejarPendienteEnLista(actualizada);
        }
        setPagoTarget(null);
        setAlertMessage(t('msg_pago_offline', { defaultValue: 'Sin conexión: el pago de {{nombre}} quedó registrado en este dispositivo con fecha {{fecha}} y se subirá solo cuando vuelva tu conexión.', nombre: nombreP, fecha: pagoFecha }));
        return;
      }
      const { error } = await supabase.from('pacientes').update({ datos: base }).eq('id', p.dbId);
      if (error) throw error;
      // Si el registro cobrado es el que está ABIERTO en el formulario,
      // su finance en pantalla se sincroniza con el pago registrado.
      if (currentRecordId && Number(p.dbId) === Number(currentRecordId)) {
        handleExtrasChange('finance', nuevoFinance);
      }
      setPagoTarget(null);
      setAlertMessage(t('msg_pago_ok', { defaultValue: 'Pago de {{nombre}} registrado con fecha {{fecha}}. Ya quedó guardado.', nombre: nombreP, fecha: pagoFecha }));
      fetchHistory(true);
    } catch (e) {
      console.error('Error al registrar el pago:', e);
      if (p.dbId && esErrorDeRed(e)) {
        // Pago sin conexión: se encola como operación «pago» (un
        // UPDATE por dbId: idempotente) y la lista lo refleja ya.
        const entry = { localId: `pago_${p.dbId}`, op: 'pago', dbId: p.dbId, datos: base, nombre: p.Nombre || p.nombre || '', encoladoEn: new Date().toISOString() };
        encolarRegistro(entry);
        reflejarPendienteEnLista(entry);
        if (currentRecordId && Number(p.dbId) === Number(currentRecordId)) {
          handleExtrasChange('finance', nuevoFinance);
        }
        setPagoTarget(null);
        setAlertMessage(t('msg_pago_offline', { defaultValue: 'Sin conexión: el pago de {{nombre}} quedó registrado en este dispositivo con fecha {{fecha}} y se subirá solo cuando vuelva tu conexión.', nombre: nombreP, fecha: pagoFecha }));
        return;
      }
      setAlertMessage(t('pago_error', 'No se pudo registrar el pago (revisa tu conexión). El cambio no se guardó.'));
    } finally {
      setIsPagando(false);
    }
  };

  const handleDownloadPDF = () => {
    setShowPdfConfirm(true);
  };

  // Ronda 12 (punto 2): «Descargar PDF» genera un PDF DE VERDAD con
  // html2pdf.js importado en el paquete. Antes todo dependía de un
  // `window.html2pdf` que nunca se cargaba, así que los tres botones
  // caían siempre a window.print() (en la app de Android ese llamado
  // puede no hacer nada y el documento nunca llegaba). window.print()
  // queda SOLO como respaldo si la generación lanza error.
  const executePDFDownload = () => {
    setIsGeneratingPDF(true);
    setIsPrinting(true);

    setTimeout(() => {
      const element = document.getElementById('pdf-content');

      const terminar = () => {
        setIsPrinting(false);
        setIsGeneratingPDF(false);
      };
      const respaldoImprimir = () => {
        try { window.print(); } catch (e) { /* sin diálogo de impresión disponible */ }
        terminar();
      };

      if (!element) { respaldoImprimir(); return; }

      const opt = {
        margin: [10, 10, 15, 10],
        filename: `Plan_${patient.nombre ? patient.nombre.trim().replace(/\s+/g, '_') : 'Paciente'}_${folioParaArchivo}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, letterRendering: true },
        pagebreak: { mode: ['css', 'legacy'] },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };

      const img = new Image();
      img.src = WATERMARK_BASE64;

      const finishPdf = (watermarkImgData) => {
        try {
          html2pdf().set(opt).from(element).toPdf().get('pdf').then(function (pdf) {
            const totalPages = pdf.internal.getNumberOfPages();
            for (let i = 1; i <= totalPages; i++) {
              pdf.setPage(i);
              if (watermarkImgData) {
                const pdfWidth = pdf.internal.pageSize.getWidth();
                const pdfHeight = pdf.internal.pageSize.getHeight();
                const imgWidthMM = 140;
                const imgHeightMM = (img.height * imgWidthMM) / img.width;
                const x = (pdfWidth - imgWidthMM) / 2;
                const y = (pdfHeight - imgHeightMM) / 2;
                if (typeof pdf.GState !== "undefined") {
                  pdf.setGState(new pdf.GState({ opacity: 0.15 }));
                }
                pdf.addImage(watermarkImgData, 'PNG', x, y, imgWidthMM, imgHeightMM);
                if (typeof pdf.GState !== "undefined") {
                  pdf.setGState(new pdf.GState({ opacity: 1.0 }));
                }
              }
              pdf.setFontSize(9);
              pdf.setTextColor(150, 150, 150);
              pdf.text(
                `Hoja ${i} de ${totalPages} | Paciente: ${patient.nombre || 'Sin nombre'} (${displayId})`,
                10,
                pdf.internal.pageSize.getHeight() - 5
              );
            }
          }).save().then(() => {
            terminar();
          }).catch((err) => {
            console.error('No se pudo generar el PDF; se ofrece imprimir.', err);
            respaldoImprimir();
          });
        } catch (err) {
          console.error('No se pudo generar el PDF; se ofrece imprimir.', err);
          respaldoImprimir();
        }
      };

      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, img.width, img.height);
        const imgData = canvas.toDataURL('image/png');
        finishPdf(imgData);
      };

      img.onerror = () => {
        console.warn("No se pudo cargar la marca de agua debido a un bloqueo de seguridad. Generando sin ella.");
        finishPdf(null);
      };
    }, 800);
  };

  const confirmNewPatient = () => {
    setCurrentRecordId(null);
    setPendienteLocalId(null);
    setPacienteUidActual(null);
    setFolioActual(null);
    setFechaConsultaActual(hoyISO());
    setCreadoEnActual(null);

    // Arreglo #1: paciente nuevo SIN valores inventados (antes nacía con
    // 25 años / 65 kg / 160 cm y pliegues precargados).
    fotoOrigenRef.current = null; // Fase Storage: sin registro abierto no hay foto guardada que restaurar
    setPatient({ nombre: '', edad: '', genero: '', peso: '', talla: '', motivoConsulta: '', suplementos: '', foto: '' });
    setAntropo({
      pliegueTri: '', pliegueSub: '', pliegueSupra: '', pliegueBici: '',
      pliegueSupraespinal: '', pliegueAbdominal: '', pliegueMuslo: '', plieguePantorrilla: '',
      circBrazo: '', circBrazoFlex: '', circCintura: '', circCadera: '', circPantorrilla: '',
      diamMuneca: '', diamHumero: '', diamFemur: ''
    });

    setEnergySettings({ formula: 'harris', af: 10, eta: 10 });
    setMacros({ protPercent: 20, lipPercent: 25, hcPercent: 55 });
    setPortions(Object.keys(SMAE).reduce((acc, key) => ({ ...acc, [key]: 0 }), {}));
    setDistribution(Object.keys(SMAE).reduce((acc, key) => ({ ...acc, [key]: { des: 0, col1: 0, com: 0, col2: 0, cen: 0 } }), {}));

    setMenuText('');
    setMenuText2('');
    setMenuOptionsCount(1);
    setNotesText('');
    setGroceryListText('');
    setGroceryListText2('');
    setExtras({ countryCode: '+52', phone: '', recall: '', agendaDate: '', workoutGoal: '', workoutRoutine: '', labs: { glucosa: '', colesterol: '', trigliceridos: '', notas: '' }, labsFeedback: '', finance: { monto: '', metodo: 'Efectivo', estado: 'Pagado', notas: '' }, brands: [], activeRecipes: [], showISAK: false, groceryCost: '', groceryCost2: '' });
    setMedicalHistory(DEFAULT_MEDICAL_HISTORY);
    setAiPromptModifier('');
    setAiPortionsPromptModifier('');
    setPortionsError(false);
    setAiDistributionPromptModifier('');
    setDistributionError(false);
    setActiveTab('historia');
    setShowNewConfirm(false);
    pendienteBaselineRef.current = true; // el formulario en blanco es la nueva base
  };

  // Ronda 8 (punto 3): PACIENTE DE PRÁCTICA — un ejemplo completo y
  // ficticio, marcado como PRÁCTICA, para aprender tocando sin riesgo:
  // queda fuera de finanzas y de las exportaciones, y se borra como
  // cualquier registro. Si ya existe uno guardado, se ABRE ese (no se
  // duplica). Los valores son inventados pero coherentes para que la
  // composición corporal calcule de verdad.
  const crearPacientePractica = () => {
    const existente = historyDataRef.current.find(esRegistroPractica);
    if (existente) {
      solicitarCargaPaciente(existente);
      return;
    }
    setShowHistoryModal(false);
    setCurrentRecordId(null);
    setPendienteLocalId(null);
    setPacienteUidActual(null);
    setFolioActual(null);
    setFechaConsultaActual(hoyISO());
    setCreadoEnActual(null);
    fotoOrigenRef.current = null;
    setPatient({
      nombre: t('practica_nombre', 'Paciente de práctica (ejemplo)'),
      edad: 35, genero: 'Femenino', peso: 65, talla: 162,
      motivoConsulta: t('practica_motivo', 'Ejemplo para practicar: puedes tocar todo sin miedo.'),
      suplementos: '', foto: ''
    });
    setAntropo({
      pliegueTri: 18, pliegueSub: 16, pliegueSupra: 14, pliegueBici: 12,
      pliegueSupraespinal: 11, pliegueAbdominal: 20, pliegueMuslo: 19, plieguePantorrilla: 12,
      circBrazo: 28, circBrazoFlex: 29, circCintura: 78, circCadera: 98, circPantorrilla: 36,
      diamMuneca: 5.2, diamHumero: 6.4, diamFemur: 9.1
    });
    setEnergySettings({ formula: 'harris', af: 10, eta: 10 });
    setMacros({ protPercent: 20, lipPercent: 25, hcPercent: 55 });
    setPortions(Object.keys(SMAE).reduce((acc, key) => ({ ...acc, [key]: 0 }), {}));
    setDistribution(Object.keys(SMAE).reduce((acc, key) => ({ ...acc, [key]: { des: 0, col1: 0, com: 0, col2: 0, cen: 0 } }), {}));
    setMenuText('');
    setMenuText2('');
    setMenuOptionsCount(1);
    setNotesText('');
    setGroceryListText('');
    setGroceryListText2('');
    setExtras({ countryCode: '+52', phone: '', recall: '', agendaDate: '', agendaTime: '', pesoMeta: '', workoutGoal: '', workoutRoutine: '', labs: { glucosa: '', colesterol: '', trigliceridos: '', notas: '' }, labsFeedback: '', finance: { monto: '', metodo: 'Efectivo', estado: 'Pagado', notas: '' }, brands: [], activeRecipes: [], showISAK: false, groceryCost: '', groceryCost2: '', esPractica: true });
    setMedicalHistory(DEFAULT_MEDICAL_HISTORY);
    setAiPromptModifier('');
    setAiPortionsPromptModifier('');
    setPortionsError(false);
    setAiDistributionPromptModifier('');
    setDistributionError(false);
    setActiveTab('historia');
    setAlertMessage(t('practica_listo', 'Paciente de práctica listo. Practica sin miedo: no cuenta en finanzas ni en exportaciones.'));
  };

  const handleSaveTemplate = () => {
    if (!newTemplateName.trim()) {
      setAlertMessage(t('plantilla_falta_nombre', 'Por favor escribe un nombre para la plantilla.'));
      return;
    }
    const newTpl = {
      id: Date.now(),
      name: newTemplateName,
      portions,
      distribution,
      macros,
      energySettings
    };
    const updated = [...savedTemplates, newTpl];
    setSavedTemplates(updated);
    guardarBiblioteca('plantillas', 'nutri_templates', updated);
    setNewTemplateName('');
    setAlertMessage(t('plantilla_guardada_bd', { defaultValue: 'Plantilla "{{nombre}}" guardada en tu Base de Datos local.', nombre: newTemplateName }));
  };

  const handleLoadTemplate = (tpl) => {
    setPortions(tpl.portions);
    setDistribution(tpl.distribution);
    setMacros(tpl.macros);
    setEnergySettings(tpl.energySettings);
    setShowTemplatesModal(false);
    setAlertMessage(t('plantilla_cargada', { defaultValue: 'Se ha cargado la plantilla "{{nombre}}" con éxito.', nombre: tpl.name }));
  };

  const handleDeleteTemplate = (id) => {
    const updated = savedTemplates.filter(t => t.id !== id);
    setSavedTemplates(updated);
    guardarBiblioteca('plantillas', 'nutri_templates', updated);
  };

  const saveNewRecipe = () => {
    if (!newRecipeTitle.trim() || !newRecipeContent.trim()) return;
    const newRecipe = { id: Date.now().toString(), title: newRecipeTitle, content: newRecipeContent };
    const updated = [...globalRecipes, newRecipe];
    setGlobalRecipes(updated);
    guardarBiblioteca('recetas', 'nutri_recipes', updated);
    setNewRecipeTitle('');
    setNewRecipeContent('');
    setAlertMessage(t('receta_agregada', { defaultValue: 'Receta "{{nombre}}" añadida a tu catálogo visual.', nombre: newRecipe.title }));
  };

  const deleteRecipe = (id) => {
    const updated = globalRecipes.filter(r => r.id !== id);
    setGlobalRecipes(updated);
    guardarBiblioteca('recetas', 'nutri_recipes', updated);
    if (extras.activeRecipes?.includes(id)) {
      handleExtrasChange('activeRecipes', extras.activeRecipes.filter(rId => rId !== id));
    }
  };

  const handlePatientChange = (e) => {
    const { name, value } = e.target;
    setPatient(prev => ({ ...prev, [name]: value }));

    if (name === 'nombre') {
      if (value.trim().length > 0) {
        const uniquePatientsMap = historyData.reduce((map, p) => {
          const pName = (p.Nombre || p.nombre || p.Name || t('sin_nombre', 'Sin Nombre')).trim();
          if (pName.toLowerCase().includes(value.toLowerCase())) {
            const clave = p.pacienteUid || p.paciente_uid || pName.toLowerCase();
            if (!map.has(clave)) {
              map.set(clave, p);
            }
          }
          return map;
        }, new Map());

        setPatientSuggestions(Array.from(uniquePatientsMap.values()).slice(0, 5));
        setShowPatientSuggestions(true);
      } else {
        setShowPatientSuggestions(false);
      }
    }
  };

  const handleNameFocus = () => {
    if (historyData.length === 0 && !isLoadingHistory) {
      fetchHistory();
    }
    if (patient.nombre.trim().length > 0 && patientSuggestions.length > 0) {
      setShowPatientSuggestions(true);
    }
  };

  const selectPatientSuggestion = (p) => {
    solicitarCargaPaciente(p, true);
    setShowPatientSuggestions(false);
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    // Ronda 2 (N13): se limpia el valor del input al momento — si no,
    // volver a elegir EL MISMO archivo (tras quitar la foto) no dispara
    // onChange y parece que el botón no responde.
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    // Ronda 2 (N13): si la imagen no se puede leer, se avisa (antes el
    // fallo era silencioso).
    reader.onerror = () => setAlertMessage(t('imagen_no_leida', 'No se pudo leer esa imagen. Prueba con otra foto.'));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => setAlertMessage(t('imagen_no_leida', 'No se pudo leer esa imagen. Prueba con otra foto.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const MAX_DIMENSION = FOTO_MAX_DIM;

        if (width > height) {
          if (width > MAX_DIMENSION) {
            height *= MAX_DIMENSION / width;
            width = MAX_DIMENSION;
          }
        } else {
          if (height > MAX_DIMENSION) {
            width *= MAX_DIMENSION / height;
            height = MAX_DIMENSION;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const compressedBase64 = canvas.toDataURL('image/jpeg', FOTO_CALIDAD_JPEG);
        setPatient(prev => ({ ...prev, foto: compressedBase64 }));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    fotoOrigenRef.current = null; // Fase Storage: foto quitada a propósito; nada que restaurar al guardar
    setPatient(prev => ({ ...prev, foto: '' }));
  };

  const handleAntropoChange = (e) => {
    const { name, value } = e.target;
    setAntropo(prev => ({ ...prev, [name]: parseFloat(value) || 0 }));
  };

  const handleEnergyChange = (e) => {
    const { name, value } = e.target;
    setEnergySettings(prev => ({ ...prev, [name]: name === 'formula' ? value : parseFloat(value) || 0 }));
  };

  const handleMacroChange = (e) => {
    const { name, value } = e.target;
    setMacros(prev => ({ ...prev, [name]: parseFloat(value) || 0 }));
  };

  const handlePortionChange = (key, value) => {
    setPortions(prev => ({ ...prev, [key]: parseFloat(value) || 0 }));
  };

  const handleDistributionChange = (key, meal, value) => {
    setDistribution(prev => ({
      ...prev,
      [key]: { ...prev[key], [meal]: parseFloat(value) || 0 }
    }));
  };

  const handleMedicalHistoryChange = (idx, field, value) => {
    const updated = [...medicalHistory];
    updated[idx] = { ...updated[idx], [field]: value }; // <-- Copia profunda correcta
    setMedicalHistory(updated);
  };

  const handleExtrasChange = (field, value, isLab = false) => {
    if (isLab) {
      setExtras(prev => ({ ...prev, labs: { ...prev.labs, [field]: value } }));
    } else {
      setExtras(prev => ({ ...prev, [field]: value }));
    }
  };

  const handleFileUploadOCR = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsScanningOCR(true);
    const reader = new FileReader();

    reader.onload = async (event) => {
      // 1. Extraemos la imagen
      const base64Data = event.target.result.split(',')[1];

      // 2. Tu prompt se queda exactamente igual (es muy bueno)
      const promptText = `Eres un asistente médico experto en lectura de análisis clínicos. 
       Extrae: glucosa, colesterol, trigliceridos, peso. Devuelve un JSON estricto: {"glucosa": n, "colesterol": n, "trigliceridos": n, "peso": n}`;

      try {
        // 3. Usamos la librería oficial, pasándole el texto y la imagen como un arreglo
        const result = await modelIA.generateContent([
          promptText,
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64Data
            }
          }
        ]);

        const response = await result.response;
        const rawText = response.text();

        // 4. Limpiamos y leemos el JSON que devuelve la IA
        const extracted = JSON.parse(rawText.replace(/```json|```/g, "").trim());

        // 5. Mantenemos TU lógica exacta para actualizar los valores
        if (extracted.glucosa) handleExtrasChange('glucosa', extracted.glucosa, true);
        if (extracted.colesterol) handleExtrasChange('colesterol', extracted.colesterol, true);
        if (extracted.trigliceridos) handleExtrasChange('trigliceridos', extracted.trigliceridos, true);
        if (extracted.peso) setPatient(prev => ({ ...prev, peso: extracted.peso }));

        setAlertMessage(t('analisis_ok', '¡Análisis completado con éxito!'));
      } catch (err) {
        console.error("Error OCR IA:", err);
        setAlertMessage(t('analisis_error', 'Error al procesar la imagen. Revisa tu conexión o API Key.'));
      } finally {
        setIsScanningOCR(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // --- LÓGICA IA AVANZADA ---
  // --- LÓGICA IA AVANZADA (RUTINAS) ---
  const handleGenerateWorkoutAI = async (mode) => {
    setIsGeneratingWorkout(true);

    // 1⃣ Definimos las instrucciones del sistema
    const systemPrompt = `Eres un entrenador personal y clínico experto. 
    REGLAS ESTRICTAS: 
    1) Responde ÚNICAMENTE con la rutina solicitada. 
    2) Si te piden días específicos, divide la rutina EXACTAMENTE por esos días. 
    3) Usa un formato limpio con emojis, indicando series, repeticiones y tiempo de descanso. 
    4) Evita ejercicios prohibidos si el nutriólogo los menciona. 
    5) Sé directo, sin introducciones largas.`;

    // 2⃣ Construimos la consulta dependiendo del modo (Rápido o Personalizado)
    let query = "";
    if (mode === 'rapido') {
      const finalGoal = aiSelectedGoal === '(Usar motivo de consulta general)'
        ? (patient.motivoConsulta || 'Mantenimiento y Salud General')
        : aiSelectedGoal;
      query = `Paciente: ${patient.nombre}, edad: ${patient.edad} años, género: ${patient.genero}. Objetivo principal: ${finalGoal}.`;
    } else {
      if (!aiCustomPrompt.trim()) {
        setAlertMessage(t('rutina_falta_instrucciones', 'Por favor, escribe instrucciones específicas para la rutina.'));
        setIsGeneratingWorkout(false);
        return;
      }
      query = `Paciente: ${patient.nombre}, edad: ${patient.edad} años.\nInstrucciones del nutriólogo: "${aiCustomPrompt}".`;
    }

    try {
      // 3⃣ Llamada limpia y nativa al SDK de Gemini
      const result = await modelIA.generateContent({
        contents: [{ role: "user", parts: [{ text: query }] }],
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: { temperature: 0.3 }
      });

      const response = await result.response;
      const aiText = response.text();

      // 4⃣ Guardamos el texto en el editor de la app
      if (aiText) {
        setExtras(prev => ({ ...prev, workoutRoutine: aiText.trim() }));
      }
    } catch (err) {
      console.error("Error IA Rutinas:", err);
      setAlertMessage(t('rutina_error_conexion', 'Hubo un problema de conexión con el generador de rutinas. Intenta de nuevo.'));
    } finally {
      setIsGeneratingWorkout(false);
    }
  };

  // --- LÓGICA DE CARPETAS Y GUARDADO ---
  const handleAddFolder = () => {
    if (Object.keys(workoutLibrary).length >= 8) return setAlertMessage(t('carpetas_max', 'Máximo 8 carpetas permitidas.'));
    let baseName = 'Nueva Carpeta';
    let name = baseName;
    let count = 1;
    while (workoutLibrary[name]) { name = `${baseName} ${count}`; count++; }

    setWorkoutLibrary(prev => {
      const newLib = { ...prev, [name]: [] };
      guardarBiblioteca('rutinas', 'nutri_workout_library_v4', newLib);
      return newLib;
    });
    setEditingFolder(name);
    setEditingFolderName(name);
  };

  const handleSaveFolderName = (oldName) => {
    const trimmedName = editingFolderName.trim().toUpperCase();
    if (!trimmedName || trimmedName === oldName) {
      setEditingFolder(null);
      return;
    }
    if (workoutLibrary[trimmedName] && trimmedName !== oldName) {
      setAlertMessage(t('carpeta_ya_existe', 'Ya existe una carpeta con ese nombre.'));
      return;
    }
    const newLib = {};
    for (let key in workoutLibrary) {
      if (key === oldName) newLib[trimmedName] = workoutLibrary[oldName];
      else newLib[key] = workoutLibrary[key];
    }
    setWorkoutLibrary(newLib);
    guardarBiblioteca('rutinas', 'nutri_workout_library_v4', newLib);
    if (selectedFolder === oldName) setSelectedFolder(trimmedName);
    setEditingFolder(null);
  };

  const handleDeleteFolder = (folderName) => {
    if (Object.keys(workoutLibrary).length <= 1) return setAlertMessage(t('carpeta_minima', 'Debes mantener al menos 1 carpeta.'));
    if (!window.confirm(t('carpeta_eliminar_confirm', { defaultValue: '¿Seguro que deseas eliminar la carpeta "{{nombre}}" y todas sus rutinas?', nombre: folderName }))) return;
    const newLib = { ...workoutLibrary };
    delete newLib[folderName];
    setWorkoutLibrary(newLib);
    guardarBiblioteca('rutinas', 'nutri_workout_library_v4', newLib);
    if (selectedFolder === folderName) setSelectedFolder(Object.keys(newLib)[0]);
  };

  const saveRoutine = () => {
    if (!newRoutineName.trim()) return setAlertMessage(t('plantilla_falta_nombre2', 'Debes asignar un nombre a la plantilla.'));
    if (!extras.workoutRoutine.trim()) return setAlertMessage(t('editor_vacio', 'El editor está vacío. Escribe o genera una rutina primero.'));
    const newLib = { ...workoutLibrary };
    newLib[selectedFolder].push({ id: Date.now(), name: newRoutineName, content: extras.workoutRoutine });
    setWorkoutLibrary(newLib);
    guardarBiblioteca('rutinas', 'nutri_workout_library_v4', newLib);
    setNewRoutineName('');
    setShowSaveForm(false);
    setAlertMessage(t('rutina_guardada_carpeta', { defaultValue: 'Rutina guardada en {{carpeta}}.', carpeta: selectedFolder }));
  };

  const deleteRoutine = (folder, id) => {
    const newLib = { ...workoutLibrary };
    newLib[folder] = newLib[folder].filter(r => r.id !== id);
    setWorkoutLibrary(newLib);
    guardarBiblioteca('rutinas', 'nutri_workout_library_v4', newLib);
  };

  const toggleExpandTemplate = (id) => {
    setExpandedTemplates(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleAnalyzeLabsAI = async () => {
    setIsAnalyzingLabs(true);

    const prompt = `Eres un médico nutriólogo clínico. Analiza ultra-brevemente estos marcadores bioquímicos (${patient.edad} años, ${patient.genero}):
    - Glucosa: ${extras.labs.glucosa || 'No reportada'} mg/dL
    - Colesterol Total: ${extras.labs.colesterol || 'No reportado'} mg/dL
    - Triglicéridos: ${extras.labs.trigliceridos || 'No reportados'} mg/dL
    - Otras notas: ${extras.labs.notas || 'Ninguna'}

    REGLA ESTRICTA DE FORMATO: Devuelve un análisis telegráfico para un espacio muy reducido en un PDF.
    - CERO introducciones de IA.
    - MÁXIMO 3 líneas cortas.
    - Usa este estilo exacto:
      Estado: [Breve análisis]
      Riesgo: [Nivel]
      Acción: [Recomendación clínica muy corta]`;

    try {
      // Usamos el modelIA que configuraste en la línea 1, ya no necesitas poner la URL ni la API Key aquí
      const result = await modelIA.generateContent(prompt);
      const response = await result.response;
      const text = response.text();

      setExtras(prev => ({ ...prev, labsFeedback: text.trim() }));
    } catch (error) {
      console.error("Error IA Laboratorios:", error);
      setAlertMessage(t('labs_error', 'Error al analizar laboratorios con la IA. Revisa tu conexión o API Key.'));
    } finally {
      setIsAnalyzingLabs(false);
    }
  };

  const sendWhatsAppReminder = (name, phone, date, time) => {
    if (!phone || !date) {
      setAlertMessage(t('wa_falta_celular_fecha', 'Por favor, ingresa el celular en la sección de WhatsApp y selecciona una fecha en la Agenda Rápida.'));
      return;
    }

    const msg = `Hola ${name || 'paciente'}, te escribo de Nutri Health para recordarte tu próxima cita el día ${date} a las ${time || 'la hora acordada'}. ¡Te esperamos!`;
    const cleanPhone = phone.replace(/\D/g, '');
    const cleanCode = extras.countryCode.replace(/\D/g, '');
    const url = `https://wa.me/${cleanCode}${cleanPhone}?text=${encodeURIComponent(msg)}`;

    window.open(url, '_blank');
  };

  const handleWhatsApp = () => {
    if (!extras.phone) {
      setAlertMessage(t('wa_falta_telefono', 'Por favor ingresa un número de teléfono en la herramienta de WhatsApp.'));
      return;
    }
    setShowWaConfirm(true);
  };

  const proceedToWhatsApp = (withPdf) => {
    setShowWaConfirm(false);
    handleSave();

    const msg = `Hola ${patient.nombre || 'paciente'}, soy ${professionalName}. Tu plan nutricional está listo y actualizado. Tu meta calórica calculada es de ${energy.get.toFixed(0)} kcal. ¡Quedo a tu disposición para cualquier duda!`;
    const cleanPhone = extras.phone.replace(/\D/g, '');
    const cleanCode = extras.countryCode.replace(/\D/g, '');
    const url = `https://wa.me/${cleanCode}${cleanPhone}?text=${encodeURIComponent(msg)}`;

    if (withPdf) {
      executePDFDownload();
    }

    window.open(url, '_blank');
  };

  const applyRecallToMenu = () => {
    if (!extras.recall) return;
    setAiPromptModifier(`Adapta estrictamente los alimentos del menú sugerido a este estilo de vida/recordatorio de 24h para generar apego: "${extras.recall}". ${aiPromptModifier}`);
    setAlertMessage(t('recordatorio_24h_ok', "El Recordatorio de 24h se ha añadido como instrucción obligatoria para la IA del Menú. Cierra este panel lateral y ve a 'Generar Menú'."));
    setIsRightDrawerOpen(false);
    setActiveTab('menu');
  };

  const toggleTool = (tool) => {
    // Arreglo #9: la Agenda Rápida (reagendar la próxima cita) ya NO es Plus:
    // es una tarea diaria básica y queda abierta para todos los planes.
    if (!hasPlusPlan && tool !== 'agenda') {
      // Ronda 3 (#4): el candado abre el aviso del Plus (qué incluye +
      // botón a la comparativa), no un mensaje seco.
      setShowPlusInfo(true);
      return;
    }
    setExpandedTool(prev => prev === tool ? null : tool);
  };

  const handleGenerateSupplementsAI = async () => {
    setIsGeneratingSupplements(true);

    // 1⃣ PRIMERO: Construimos el prompt con los datos del paciente
    const prompt = `Eres un nutriólogo deportivo y clínico experto. Calcula y sugiere los suplementos o ayudas ergogénicas adecuadas para el siguiente paciente, con PORCIONES Y DOSIS EXACTAS basadas en evidencia científica y aplicadas a su peso corporal actual.

    DATOS DEL PACIENTE:
    - Edad: ${patient.edad} años
    - Género: ${patient.genero}
    - Peso actual: ${patient.peso} kg
    - Motivo de consulta / Objetivos clínicos: ${patient.motivoConsulta || 'Mejora de composición corporal y salud general'}
    - Nivel de Actividad Física (AF): ${energySettings.af}% extra sobre el metabolismo basal.
    ${extras.labsFeedback ? `- Análisis Bioquímico (Laboratorios): ${extras.labsFeedback}` : ''}

    INSTRUCCIONES:
    1. Analiza el motivo de consulta, el nivel de actividad física y los laboratorios (si existen).
    2. Si el paciente requiere suplementación (ej. creatina, proteína de suero, omega 3, vitaminas), calcula la dosis EXACTA. Por ejemplo, para creatina usa la fórmula de 0.05 a 0.1 g/kg de peso al día (para este paciente de ${patient.peso} kg, haz el cálculo exacto).
    3. Especifica el momento de toma sugerido (ej. post-entreno, con alimentos, etc.).
    4. Devuelve ÚNICAMENTE el texto de los suplementos recomendados. Sé conciso y directo, sin saludos ni introducciones. 
    5. Si el paciente es sedentario y no menciona objetivos que requieran suplementación deportiva, sugiere únicamente complementos básicos para la salud general (ej. Omega 3, Vitamina D) o indica "No se recomiendan suplementos específicos actualmente, priorizar alimentación."`;

    try {
      // 2⃣ SEGUNDO: Llamamos a la IA usando el SDK oficial de forma limpia
      const result = await modelIA.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        systemInstruction: { parts: [{ text: "Eres un profesional de la salud escribiendo directamente en el expediente clínico. Responde solo con la posología." }] }
      });

      const response = await result.response;
      const aiText = response.text();

      // 3⃣ TERCERO: Guardamos el resultado en la caja de texto
      setPatient(prev => ({ ...prev, suplementos: aiText.trim() }));
    } catch (error) {
      console.error("Error al generar suplementos:", error);
      setAlertMessage(t('suplementos_error', 'Hubo un error al calcular los suplementos. Intenta nuevamente.'));
    } finally {
      setIsGeneratingSupplements(false);
    }
  };

  const handleGeneratePortionsAI = async () => {
    setIsGeneratingPortions(true);
    setPortionsError(false);

    // 1⃣ PRIMERO: Construimos el texto con las instrucciones
    let prompt = `Eres un experto nutriólogo. Calcula las porciones del Sistema Mexicano de Alimentos Equivalentes (SMAE) para lograr esta meta:
    - Kcal objetivo: ${targets.kcal.toFixed(0)} kcal
    - Proteínas: ${targets.protG.toFixed(1)} g
    - Lípidos: ${targets.lipG.toFixed(1)} g
    - Carbohidratos: ${targets.hcG.toFixed(1)} g

    Devuelve un objeto JSON donde las claves son EXACTAMENTE los IDs mencionados abajo y los valores son la cantidad de porciones (usa números enteros o terminados en .5).
    IDs válidos: verduras, frutas, cereales_sg, cereales_cg, leguminosas, aoa_mbg, aoa_bg, aoa_mg, aoa_ag, leche_des, leche_semi, leche_entera, leche_azucar, aceites_sp, aceites_cp, azucares_sg, azucares_cg, bebidas_alcoholicas, libres_energia.
    
    Asegúrate que al multiplicar las porciones por el aporte de cada grupo, la suma total se acerque lo más posible (95-105%) a los macros objetivo. Prioriza alimentos saludables habituales en ${location}.`;

    if (patient.suplementos?.trim()) {
      prompt += `\n\nSUPLEMENTACIÓN ACTUAL DEL PACIENTE: ${patient.suplementos}. Tómalo en consideración para ajustar las porciones proteicas o calóricas de ser estrictamente necesario, recordando que los equivalentes deben basarse en alimentos.`;
    }

    if (aiPortionsPromptModifier.trim() !== '') {
      prompt += `\n\nRESTRICCIONES / INSTRUCCIONES DEL PACIENTE (Cúmplelas estrictamente): ${aiPortionsPromptModifier}`;
    }

    try {
      // 2⃣ SEGUNDO: Llamamos a la IA usando el SDK oficial, obligándola a devolver JSON
      const result = await modelIA.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        systemInstruction: { parts: [{ text: "Debes responder EXCLUSIVAMENTE con un JSON válido." }] },
        generationConfig: { responseMimeType: "application/json" }
      });

      const response = await result.response;
      const text = response.text();

      // 3⃣ TERCERO: Limpiamos la respuesta y la convertimos en objeto JavaScript
      const cleanText = text.replace(/```json|```/g, "").trim();
      const aiPortions = JSON.parse(cleanText);

      // 4⃣ CUARTO: Actualizamos tu estado de React para que se vea en pantalla
      setPortions(prev => {
        const newPortions = { ...prev };
        Object.keys(SMAE).forEach(key => {
          newPortions[key] = parseFloat(aiPortions[key]) || 0;
        });
        return newPortions;
      });

    } catch (error) {
      console.error("Error IA Porciones:", error);
      setPortionsError(true);
      setAlertMessage(t('porciones_error', 'Hubo un problema al calcular las porciones. Revisa tu conexión o API Key.'));
    } finally {
      setIsGeneratingPortions(false);
    }
  };

  const handleGenerateDistributionAI = async () => {
    const activePortions = Object.entries(portions).filter(([_, val]) => val > 0);
    if (activePortions.length === 0) {
      setAlertMessage(t('porciones_primero_cuadro', "Primero debes calcular o asignar porciones en la pestaña 'Cuadro Dietosintético'."));
      return;
    }

    setIsGeneratingDistribution(true);
    setDistributionError(false);

    // 1⃣ PRIMERO: Se construye el texto del prompt
    const portionsList = activePortions.map(([key, val]) => `- ${key}: ${val} equivalentes`).join('\n');

    let prompt = `Eres un experto nutriólogo clínico. Tienes la siguiente lista de equivalentes totales calculados para un paciente de ${patient.edad} años, género ${patient.genero}:\n\n${portionsList}\n
    Tu tarea es distribuir EXACTAMENTE esas cantidades entre 5 tiempos de comida (des, col1, com, col2, cen). 
    Regla de oro: La suma de (des + col1 + com + col2 + cen) para CADA grupo de alimento DEBE ser matemáticamente idéntica al total solicitado. Ni un gramo más, ni un gramo menos.
    Usa la lógica culinaria y cultural de ${location} (ej. adapta los tiempos de comida y su fuerza calórica a las costumbres locales). Usa valores enteros o fracciones de 0.5.`;

    if (patient.suplementos?.trim()) {
      prompt += `\n\nSUPLEMENTACIÓN ACTUAL DEL PACIENTE: ${patient.suplementos}. Trata de acomodar los equivalentes de forma que tengan lógica si la IA luego le armará comidas usando esos suplementos (ej. si toma proteína, deja espacio en colaciones o post-entreno).`;
    }

    if (aiDistributionPromptModifier.trim() !== '') {
      prompt += `\n\nRESTRICCIONES / INSTRUCCIONES DEL PACIENTE (Cúmplelas estrictamente): ${aiDistributionPromptModifier}`;
    }

    try {
      // 2⃣ SEGUNDO: Se llama a la IA obligando a que responda en JSON perfecto
      const result = await modelIA.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        systemInstruction: { parts: [{ text: "Devuelve EXCLUSIVAMENTE un objeto JSON. Las claves principales deben ser los IDs de los grupos de alimentos y el valor un sub-objeto con las claves fijas: des, col1, com, col2, cen. Ejemplo: {\"verduras\": {\"des\": 1, \"col1\": 0, \"com\": 1.5, \"col2\": 0, \"cen\": 0.5}}" }] },
        generationConfig: { responseMimeType: "application/json" }
      });

      const response = await result.response;
      const cleanText = response.text().replace(/```json|```/g, "").trim();
      const aiDist = JSON.parse(cleanText);

      // 3⃣ TERCERO: Se actualiza la tabla en pantalla
      setDistribution(prev => {
        const newDist = { ...prev };
        activePortions.forEach(([key]) => {
          if (aiDist[key]) {
            newDist[key] = {
              des: parseFloat(aiDist[key].des) || 0,
              col1: parseFloat(aiDist[key].col1) || 0,
              com: parseFloat(aiDist[key].com) || 0,
              col2: parseFloat(aiDist[key].col2) || 0,
              cen: parseFloat(aiDist[key].cen) || 0
            };
          }
        });
        return newDist;
      });
    } catch (error) {
      console.error("Error al generar distribución:", error);
      setDistributionError(true);
      setAlertMessage(t('distribucion_error', 'Hubo un problema al calcular la distribución. Revisa tu conexión o API Key.'));
    } finally {
      setIsGeneratingDistribution(false);
    }
  };

  // --- FUNCIÓN PARA RECOPILAR EL CONTEXTO CLÍNICO PARA LA IA ---
  const buildClinicalContext = () => {
    const historyStr = medicalHistory
      .filter(item => item.siNo === 'SI')
      .map(item => `${item.label}: ${item.obs || 'Sí'}`)
      .join(', ');

    return `
      Edad: ${patient.edad} años
      Género: ${patient.genero}
      Peso actual: ${patient.peso} kg
      Talla: ${patient.talla} cm
      Motivo de consulta principal: ${patient.motivoConsulta || 'Mejorar hábitos y salud general'}
      Antecedentes o patologías (¡CRÍTICO!): ${historyStr || 'Ningún antecedente clínico relevante reportado'}
      Laboratorios/Bioquímicos: ${extras.labsFeedback || 'No cuenta con estudios recientes'}
    `.trim();
  };

  // --- 0. GENERACIÓN DE MACROS INTELIGENTE ---
  const handleGenerateMacrosAI = async () => {
    setIsGeneratingMacros(true);

    const prompt = `Eres un nutriólogo clínico de alto nivel. Calcula la distribución IDEAL de macronutrientes en porcentajes para este paciente, basándote en sus patologías, observaciones clínicas y metas:
      
    ${buildClinicalContext()}
      
    Regla estricta: Los valores deben sumar exactamente 100.
    Responde EXCLUSIVAMENTE con un JSON válido usando estas llaves exactas: {"protPercent": 0, "lipPercent": 0, "hcPercent": 0}`;

    try {
      const result = await modelIA.generateContent(prompt);
      const response = await result.response;
      const cleanText = response.text().replace(/```json|```/g, "").trim();

      const resultJson = JSON.parse(cleanText);
      if (resultJson.protPercent + resultJson.lipPercent + resultJson.hcPercent === 100) {
        setMacros(resultJson);
        setAlertMessage(t('macros_ok', 'Macros ajustados por la IA basándose en el historial, GET y observaciones del paciente.'));
      } else {
        setAlertMessage(t('macros_no_suman', 'La IA generó porcentajes que no suman 100%. Intenta de nuevo.'));
      }
    } catch (error) {
      console.error("Error al sugerir macros:", error);
      setAlertMessage(t('macros_error', 'Hubo un problema al intentar calcular los macros con IA.'));
    } finally {
      setIsGeneratingMacros(false);
    }
  };

  // --- 1. GENERACIÓN DE MENÚ INTELIGENTE ---
  const handleGenerateMenuAI = async () => {
    setIsGeneratingMenu(true);

    // 1⃣ Construimos el resumen de equivalentes
    const buildMealSummary = (mealKey) => {
      return Object.entries(SMAE).map(([k, data]) => {
        const val = distribution[k][mealKey];
        return val > 0 ? `${val} eq de ${data.nombre}` : null;
      }).filter(Boolean).join(', ') || 'Sin porciones asignadas';
    };

    const isDouble = menuOptionsCount === 2;

    // 2⃣ Instrucciones del sistema (Cómo debe actuar la IA)
    const systemPrompt = `Eres un experto nutriólogo clínico. 
    REGLAS ESTRICTAS: 
    1) Contexto local: Usa ingredientes, marcas y terminología habitual en ${location}. 
    2) Tono: Humano, profesional y directo. Prohibido usar introducciones de IA como "Aquí tienes tu plan". 
    3) Formato: Usa guiones y viñetas (•). 
    4) Precisión: Respeta exactamente la distribución de equivalentes del SMAE enviada.
    ${isDouble ? '5) Formato de salida: Escribe la Opción A completa, luego el separador "|||", y finalmente la Opción B.' : ''}`;

    // 3⃣ El texto base con los datos del paciente
    let prompt = `Genera un plan nutricional de ${energy.get.toFixed(0)} kcal para un paciente ${patient.genero} de ${patient.edad} años.\n`;
    prompt += `Distribución requerida:\n- Desayuno: ${buildMealSummary('des')}\n- Colación 1: ${buildMealSummary('col1')}\n- Comida: ${buildMealSummary('com')}\n- Colación 2: ${buildMealSummary('col2')}\n- Cena: ${buildMealSummary('cen')}.\n`;

    if (patient.suplementos) prompt += `\nSuplementación a incluir: ${patient.suplementos}.`;
    if (aiPromptModifier) prompt += `\nRestricciones/Instrucciones adicionales: ${aiPromptModifier}`;

    try {
      // 4⃣ Llamamos a la IA usando el SDK oficial limpio
      const result = await modelIA.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        systemInstruction: { parts: [{ text: systemPrompt }] }
      });

      const response = await result.response;
      const aiText = response.text();

      // 5⃣ Procesamos el texto y lo ponemos en las cajas de la app
      if (aiText) {
        if (isDouble && aiText.includes('|||')) {
          const parts = aiText.split('|||');
          setMenuText(parts[0].trim());
          setMenuText2(parts[1].trim());
        } else {
          setMenuText(aiText.trim());
          setMenuText2('');
        }
      }
    } catch (error) {
      console.error("Error Menu AI:", error);
      setAlertMessage(t('menu_ia_error', 'No se pudo conectar con la IA de menús. Verifica tu conexión e intenta de nuevo.'));
    } finally {
      setIsGeneratingMenu(false);
    }
  };

  // --- 2. EXTRACCIÓN DE LISTA DE COMPRAS INTELIGENTE ---
  // --- 2. EXTRACCIÓN DE LISTA DE COMPRAS INTELIGENTE ---
  const handleGenerateGroceryListAI = async () => {
    if (!menuText && !menuText2) return;
    setIsGeneratingGroceryList(true);

    const isDouble = menuOptionsCount === 2 && menuText2;
    const promptText = `Analiza los siguientes menús y genera una lista de compras consolidada organizada por pasillos del supermercado con emojis. Calcula un costo monetario aproximado para ${location}.\n\nMENÚ A: ${menuText}\n${isDouble ? 'MENÚ B: ' + menuText2 : ''}`;

    const systemInstructionText = isDouble
      ? `Responde exclusivamente en formato JSON con estas llaves: {"listaA": "texto...", "costoA": "monto...", "listaB": "texto...", "costoB": "monto..."}`
      : `Responde exclusivamente en formato JSON con estas llaves: {"lista": "texto...", "costo": "monto..."}`;

    try {
      // Llamada limpia al nuevo SDK de Gemini
      const result = await modelIA.generateContent({
        contents: [{ role: "user", parts: [{ text: promptText }] }],
        systemInstruction: { parts: [{ text: systemInstructionText }] },
        generationConfig: { responseMimeType: "application/json" }
      });

      const response = await result.response;
      const cleanJson = response.text().replace(/```json|```/g, "").trim();
      const resultJson = JSON.parse(cleanJson);

      if (isDouble) {
        setGroceryListText(resultJson.listaA || "");
        setGroceryListText2(resultJson.listaB || "");
        handleExtrasChange('groceryCost', resultJson.costoA || "");
        handleExtrasChange('groceryCost2', resultJson.costoB || "");
      } else {
        setGroceryListText(resultJson.lista || "");
        handleExtrasChange('groceryCost', resultJson.costo || "");
      }
    } catch (err) {
      console.error("Error Grocery AI:", err);
      setAlertMessage(t('lista_error', 'Hubo un error al extraer la lista de compras. Por favor, intenta de nuevo.'));
    } finally {
      setIsGeneratingGroceryList(false);
    }
  };

// --- 3. COMPONENTE DE NAVEGACIÓN Y BOTONES ---
  const NextButton = ({ nextTab, label }) => (
    <div className="mt-4 flex justify-end">
      <button
        onClick={() => {
          setActiveTab(nextTab);
          document.getElementById('main-scroll-area')?.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        className="flex items-center px-5 py-2.5 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-all font-bold shadow-lg shadow-emerald-100 transform active:scale-95"
      >
        {t('siguiente', 'Siguiente:')} {label} <ArrowRight className="w-4 h-4 ml-2" />
      </button>
    </div>
  );

  // ==========================================
  // FUNCIONES DE RENDERIZADO DE LA INTERFAZ
  // ==========================================
  const renderHistoria = () => (
    <div className="space-y-4 animate-in fade-in">
      <h2 className="text-xl font-bold text-gray-800 border-b pb-2">{t('clin_historia', 'Historia Clínica')}</h2>

      {/* Ronda 8 (punto 3): mientras el expediente abierto es el de
          PRÁCTICA, una banda lo recuerda en todo momento. */}
      {esPracticaActual && (
        <div className="bg-amber-100 border-2 border-amber-300 text-amber-900 rounded-xl px-4 py-3 flex items-start gap-2.5">
          <FlaskConical className="w-5 h-5 shrink-0 mt-0.5" />
          {/* Ronda 9 (punto 5): primera línea corta y en negrita que se
              capta de un vistazo; el detalle va enseguida, ya corto. */}
          <div>
            <p className="text-sm font-black leading-snug">{t('practica_banner_titulo', 'Esto es práctica.')}</p>
            <p className="text-xs font-bold leading-relaxed mt-0.5">{t('practica_banner', 'Un ejemplo inventado para aprender tocando. No cuenta en finanzas ni en exportaciones; bórralo cuando quieras.')}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 flex flex-col gap-4">
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <h3 className="text-base font-semibold text-gray-700 mb-3 flex items-center">
              <User className="w-4 h-4 mr-2 text-emerald-600" /> {t('clin_datos_generales', 'Datos Generales')}
            </h3>
            <div className="space-y-3">
              <div className="relative">
                <label className="block text-xs font-medium text-gray-600">{t('clin_nombre', 'Nombre del Paciente')}</label>
                <input
                  type="text" name="nombre" value={patient.nombre} onChange={handlePatientChange} onFocus={handleNameFocus}
                  onBlur={() => setTimeout(() => setShowPatientSuggestions(false), 200)}
                  className="mt-1 w-full px-2 py-1.5 text-sm border rounded-md focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                  placeholder={t('clin_ph_nombre', 'Ej. Ana Pérez...')} autoComplete="off"
                />
                {showPatientSuggestions && (isLoadingHistory || patientSuggestions.length > 0) && (
                  <ul className="absolute z-50 w-full bg-white border border-gray-200 mt-1 rounded-md shadow-xl max-h-60 overflow-y-auto animate-in fade-in zoom-in-95">
                    {patientSuggestions.map((p, idx) => (
                      <li key={idx} onMouseDown={(e) => { e.preventDefault(); selectPatientSuggestion(p); }} className="px-3 py-2 hover:bg-emerald-50 cursor-pointer text-sm border-b border-gray-50 last:border-0 transition-colors">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-gray-800">{p.Nombre || p.nombre}</span>
                          <span className="text-[10px] bg-gray-100 px-1.5 py-0.5 rounded font-bold">{t('clin_ultima', 'Última:')} {p.Fecha || p.fecha}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600">{t('clin_edad', 'Edad (años)')}</label>
                  <input type="number" name="edad" value={patient.edad} onChange={handlePatientChange} placeholder={t('ph_sin_capturar', 'Sin capturar')} className={`mt-1 w-full px-2 py-1.5 text-sm border rounded-md ${campoResaltado === 'edad' ? 'ring-4 ring-amber-400 border-amber-400' : ''}`} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600">{t('clin_genero', 'Género')}</label>
                  <select name="genero" value={patient.genero} onChange={handlePatientChange} className={`mt-1 w-full px-2 py-1.5 text-sm border rounded-md ${campoResaltado === 'genero' ? 'ring-4 ring-amber-400 border-amber-400' : ''}`}>
                    <option value="">{t('ph_sin_capturar', 'Sin capturar')}</option>
                    <option value="Femenino">{t('opt_femenino', 'Femenino')}</option>
                    <option value="Masculino">{t('opt_masculino', 'Masculino')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600">{t('clin_peso_actual', 'Peso Actual (kg)')}</label>
                  <input type="number" name="peso" value={patient.peso} onChange={handlePatientChange} placeholder={t('ph_sin_capturar', 'Sin capturar')} className={`mt-1 w-full px-2 py-1.5 text-sm border rounded-md ${campoResaltado === 'peso' ? 'ring-4 ring-amber-400 border-amber-400' : ''}`} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600">{t('clin_talla', 'Talla (cm)')}</label>
                  <input type="number" name="talla" value={patient.talla} onChange={handlePatientChange} placeholder={t('ph_sin_capturar', 'Sin capturar')} className={`mt-1 w-full px-2 py-1.5 text-sm border rounded-md ${campoResaltado === 'talla' ? 'ring-4 ring-amber-400 border-amber-400' : ''}`} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-blue-600">{t('clin_peso_meta', 'Peso Meta (kg)')}</label>
                  <input
                    type="number" value={extras.pesoMeta || ''} onChange={(e) => handleExtrasChange('pesoMeta', e.target.value)}
                    className="mt-1 w-full px-2 py-1.5 text-sm border-blue-200 border-2 rounded-md focus:ring-blue-500 bg-blue-50/30 font-bold text-blue-700"
                    placeholder={t('ph_objetivo', 'Objetivo')}
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col flex-1">
            <h3 className="text-base font-semibold text-gray-700 mb-3 flex items-center"><Activity className="w-4 h-4 mr-2 text-emerald-600" /> {t('clin_motivo', 'Motivo de Consulta')}</h3>
            <textarea name="motivoConsulta" value={patient.motivoConsulta} onChange={handlePatientChange} className="w-full flex-1 p-2 text-sm border rounded-md focus:ring-emerald-500 resize-none min-h-[80px]" placeholder={t('ph_motivo', 'Antecedentes, indicadores clínicos, metas deportivas...')}></textarea>
          </div>
        </div>

        <div className="lg:col-span-1 bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col">
          <h3 className="text-base font-semibold text-gray-700 mb-1 flex items-center"><Camera className="w-4 h-4 mr-2 text-emerald-600" /> {t('clin_foto', 'Fotografía de Control')}</h3>
          {/* Ronda 4 (punto 3): el tamaño de guardado se dice en pantalla. */}
          <p className="text-[11px] text-gray-500 mb-3">{t('clin_foto_nota', 'La foto se guarda a un máximo de 1080 px, para que puedas ampliarla frente al paciente sin que se vea borrosa.')}</p>
          <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 rounded-xl p-3 bg-gray-50 relative group">
            {patient.foto ? (
              <div className="w-full">
                <div className="relative w-full aspect-square max-w-[180px] mx-auto rounded-xl overflow-hidden shadow-sm border border-gray-200 bg-white">
                  <img src={patient.foto} alt={t('alt_paciente', 'Paciente')} className="w-full h-full object-contain p-1" />
                </div>
                {/* Arreglo #11: Cambiar/Quitar SIEMPRE visibles (antes quitar
                    dependía del hover del mouse: en el celular era imposible
                    corregir una foto equivocada). */}
                <div className="flex gap-2 mt-3 w-full px-1">
                  <button onClick={() => startCamera('environment')} className="flex-1 py-2 bg-emerald-600 text-white rounded-lg text-[11px] font-bold shadow-sm hover:bg-emerald-700">{t('btn_tomar_foto', 'Tomar Foto')}</button>
                  <button onClick={() => document.getElementById('fileInput').click()} className="flex-1 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg text-[11px] font-bold shadow-sm hover:bg-gray-50">{t('ui_cambiar', 'Cambiar')}</button>
                  <button onClick={handleRemovePhoto} className="flex-1 py-2 bg-red-50 border border-red-200 text-red-600 rounded-lg text-[11px] font-bold shadow-sm hover:bg-red-100 flex items-center justify-center gap-1"><Trash2 className="w-3.5 h-3.5" /> {t('ui_quitar', 'Quitar')}</button>
                </div>
              </div>
            ) : (
              <div className="text-center w-full">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-2">
                  <Camera className="w-6 h-6" />
                </div>
                <div className="flex flex-col gap-2 w-full px-1">
                  <button onClick={() => startCamera('environment')} className="flex-1 py-2 bg-emerald-600 text-white rounded-lg text-[11px] font-bold shadow-sm hover:bg-emerald-700">{t('btn_tomar_foto', 'Tomar Foto')}</button>
                  <button onClick={() => document.getElementById('fileInput').click()} className="flex-1 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg text-[11px] font-bold shadow-sm hover:bg-gray-50">{t('btn_cargar_archivo', 'Cargar Archivo')}</button>
                </div>
              </div>
            )}
            <input id="fileInput" type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
          </div>
        </div>

        {/* TABLA DE CUESTIONARIO CLÍNICO PROFESIONAL */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 lg:col-span-3">
          <h3 className="text-base font-semibold text-gray-700 mb-3 flex items-center">
            <FileText className="w-4 h-4 mr-2 text-emerald-600" /> {t('clin_cuestionario', 'Cuestionario Clínico y Antecedentes')}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse min-w-[600px]">
              <thead className="bg-gray-50 text-gray-600 border-b border-gray-200">
                <tr>
                  <th className="p-2.5 font-bold w-1/6">{t('th_categoria', 'Categoría')}</th>
                  <th className="p-2.5 font-bold w-2/6">{t('th_condicion', 'Condición')}</th>
                  <th className="p-2.5 font-bold w-16 text-center">{t('th_si', 'SÍ')}</th>
                  <th className="p-2.5 font-bold w-16 text-center">{t('th_no', 'NO')}</th>
                  <th className="p-2.5 font-bold w-2/6">{t('th_observaciones', 'Observaciones')}</th>
                </tr>
              </thead>
              <tbody>
                {medicalHistory.map((item, idx) => (
                  <tr key={item.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/50 transition-colors">
                    <td className="p-2.5 text-[11px] font-bold text-emerald-700 uppercase tracking-wide bg-emerald-50/30">
                      {idx === 0 || medicalHistory[idx - 1].category !== item.category ? item.category : ''}
                    </td>
                    <td className="p-2.5 text-gray-800 font-medium text-xs sm:text-sm">{item.label}</td>
                    <td className="p-2.5 text-center">
                      <input type="radio" checked={item.siNo === 'SI'} onChange={() => handleMedicalHistoryChange(idx, 'siNo', 'SI')} className="accent-emerald-600 w-4 h-4 cursor-pointer" />
                    </td>
                    <td className="p-2.5 text-center">
                      <input type="radio" checked={item.siNo === 'NO'} onChange={() => handleMedicalHistoryChange(idx, 'siNo', 'NO')} className="accent-red-500 w-4 h-4 cursor-pointer" />
                    </td>
                    <td className="p-2.5">
                      <input
                        type="text" value={item.obs} onChange={(e) => handleMedicalHistoryChange(idx, 'obs', e.target.value)}
                        className="w-full p-1.5 border border-gray-200 rounded focus:ring-emerald-500 text-xs shadow-inner outline-none"
                        placeholder={item.siNo === 'SI' ? t('ph_detalla', 'Detalla aquí...') : t('ph_notas', 'Notas...')}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <NextButton nextTab="antropo" label={t('tab_antropometria', 'Antropometría')} />
    </div>
  );

  const renderAntropometria = () => {
    return (
      <div className="space-y-6 animate-in fade-in">
        <h2 className="text-xl font-bold text-gray-800 border-b pb-2 flex items-center">
          <Activity className="w-5 h-5 mr-2 text-emerald-600" /> {t('antro_titulo', 'Antropometría y Composición')}
        </h2>

        {/* Ronda 5 (punto 11): el Modo Asistido se da a conocer FUERA de
            Ajustes, la primera vez que se abre Antropometría: si está
            apagado se ofrece activarlo aquí mismo; si está encendido se
            explica de dónde salen los botones de guía. Una sola vez. */}
        {sugerenciaAsistido && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 animate-in fade-in">
            <p className="text-xs font-bold text-indigo-900 flex-1 leading-snug">
              {showGuides ? t('asis_txt_on', 'Los botones de guía y los textos de ayuda que ves dentro de las pestañas vienen del Modo Asistido. Si ya no los necesitas, puedes apagarlo en Ajustes.') : t('asis_txt_off', '¿Quieres botones de guía y textos de ayuda dentro de cada pestaña mientras capturas? Activa el Modo Asistido: te acompaña sin cambiar tus datos ni tus cálculos.')}
            </p>
            <div className="flex gap-2 shrink-0">
              {!showGuides && (
                <button onClick={activarModoAsistido} className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-black hover:bg-indigo-700 transition-colors">
                  {t('asis_activar', 'Activar Modo Asistido')}
                </button>
              )}
              <button onClick={descartarSugerenciaAsistido} className="px-4 py-2 bg-white border border-indigo-200 text-indigo-700 rounded-xl text-xs font-black hover:bg-indigo-100 transition-colors">
                {t('asis_entendido', 'Entendido')}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">

            {/* Ronda 14 (punto 6): el módulo ISAK se VE dentro del flujo
                de Antropometría aunque esté apagado: encabezado presente,
                explicación breve de para qué sirve y el botón de activar
                evidente. Antes solo aparecía un botón sin contexto y los
                campos (diámetros, brazo flexionado, supraespinal) parecían
                no existir. No se fuerza: quien no lo activa sigue igual. */}
            <div className={`p-5 rounded-2xl shadow-sm border ${extras.showISAK ? 'bg-purple-50 border-purple-200' : 'bg-white border-purple-200 border-dashed'}`}>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1">
                  <h3 className="text-sm font-black text-purple-800 uppercase tracking-widest">{t('isak_titulo', 'Módulo ISAK — medidas avanzadas')}</h3>
                  <p className="text-xs text-gray-500 font-medium leading-snug mt-1">{t('isak_intro', 'Actívalo para capturar los diámetros óseos (húmero y fémur), el brazo flexionado y el pliegue supraespinal: con esas medidas la app calcula el somatotipo de Heath-Carter de tu paciente. Si no lo activas, esos campos quedan fuera y el resto de la antropometría funciona igual.')}</p>
                </div>
                <button
                  onClick={() => handleExtrasChange('showISAK', !extras.showISAK)}
                  className={`shrink-0 text-[11px] font-black px-4 py-2 rounded-full border transition-all ${extras.showISAK ? 'bg-purple-600 text-white border-purple-600 shadow-md' : 'bg-purple-600 text-white border-purple-600 hover:bg-purple-700 shadow-md'}`}
                >
                  {extras.showISAK ? t('isak_activo', 'MÓDULO ISAK ACTIVO') : t('isak_activar', 'ACTIVAR MÓDULO ISAK')}
                </button>
              </div>
            </div>

            {/* SECCIÓN 1: PLIEGUES */}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
              <h3 className="text-sm font-black text-gray-400 uppercase tracking-widest mb-4">{t('antro_pliegues', 'Medición de Pliegues (mm)')}</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {/* Ronda 5 (punto 4): los campos se AGRUPAN POR EL
                    RESULTADO que alimentan, para que se distinga de un
                    vistazo qué captura produce cada cifra. */}
                <div className="col-span-full bg-emerald-50 border border-emerald-100 text-emerald-800 text-xs font-black rounded-xl px-3 py-2">
                  {t('antro_grupo_siri', 'Estos 4 pliegues calculan tu % de grasa')}
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{t('pliegue_tricipital', 'Tricipital')}</label>
                  <input type="number" name="pliegueTri" value={antropo.pliegueTri || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none transition-all" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{t('pliegue_subescapular', 'Subescapular')}</label>
                  <input type="number" name="pliegueSub" value={antropo.pliegueSub || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none transition-all" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{t('pliegue_suprailiaco', 'Suprailíaco')}</label>
                  <input type="number" name="pliegueSupra" value={antropo.pliegueSupra || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none transition-all" />
                  {/* Ronda 6 (punto 11): suprailíaco y supraespinal se
                      llaman casi igual; cada uno dice para qué se usa. */}
                  <p className="text-[11px] text-gray-400 font-medium leading-snug mt-1">{t('pliegue_supra_uso', 'Este pliegue se usa para tu % de grasa (Siri).')}</p>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{t('pliegue_bicipital', 'Bicipital')}</label>
                  <input type="number" name="pliegueBici" value={antropo.pliegueBici || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none transition-all" />
                </div>
                <div className="col-span-full bg-purple-50 border border-purple-100 text-purple-800 text-xs font-black rounded-xl px-3 py-2 mt-2">
                  {t('antro_grupo_otros', 'Otros pliegues (somatotipo y seguimiento)')}
                </div>
                {/* Arreglo #15: muslo y pantorrilla ya existían en los datos y
                    en el PDF, pero no tenían campo en el formulario. */}
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{t('pliegue_muslo', 'Muslo')}</label>
                  <input type="number" name="pliegueMuslo" value={antropo.pliegueMuslo || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none transition-all" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{t('pliegue_pantorrilla', 'Pantorrilla')}</label>
                  <input type="number" name="plieguePantorrilla" value={antropo.plieguePantorrilla || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none transition-all" />
                </div>
                {extras.showISAK && (
                  <>
                    <div className="animate-in slide-in-from-top-2">
                      <label className="block text-xs font-bold text-purple-700 mb-1">{t('pliegue_supraespinal', 'Supraespinal')}</label>
                      <input type="number" name="pliegueSupraespinal" value={antropo.pliegueSupraespinal || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border border-purple-200 bg-purple-50/50 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none" />
                      <p className="text-[11px] text-purple-400 font-medium leading-snug mt-1">{t('pliegue_supraesp_uso', 'Este pliegue se usa para el somatotipo (endomorfia). Si falta, se aproxima con el suprailíaco.')}</p>
                    </div>
                    <div className="animate-in slide-in-from-top-2">
                      <label className="block text-xs font-bold text-purple-700 mb-1">{t('pliegue_abdominal', 'Abdominal')}</label>
                      <input type="number" name="pliegueAbdominal" value={antropo.pliegueAbdominal || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border border-purple-200 bg-purple-50/50 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none" />
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* SECCIÓN 2: CIRCUNFERENCIAS Y DIÁMETROS */}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-black text-gray-400 uppercase tracking-widest">{t('antro_circ', 'Circunferencias y Diámetros')}</h3>
                <button
                  onClick={() => handleExtrasChange('showISAK', !extras.showISAK)}
                  className={`text-[10px] font-black px-3 py-1 rounded-full border transition-all ${extras.showISAK ? 'bg-purple-600 text-white border-purple-600 shadow-md' : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200'}`}
                >
                  {extras.showISAK ? t('isak_activo', 'MÓDULO ISAK ACTIVO') : t('isak_activar', 'ACTIVAR MÓDULO ISAK')}
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {/* Ronda 5 (punto 4): también aquí los campos se agrupan
                    por el resultado que alimentan. */}
                <div className="col-span-full bg-gray-50 border border-gray-200 text-gray-700 text-xs font-black rounded-xl px-3 py-2">
                  {t('antro_grupo_seguimiento', 'Seguimiento general')}
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{t('circ_cintura', 'Cintura (cm)')}</label>
                  <input type="number" name="circCintura" value={antropo.circCintura || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none" />
                </div>
                {/* Arreglo #15: la circunferencia de cadera ya se guardaba y
                    salía en el PDF, pero no tenía campo en el formulario. */}
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{t('circ_cadera', 'Cadera (cm)')}</label>
                  <input type="number" name="circCadera" value={antropo.circCadera || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{t('diam_muneca', 'D. Muñeca')}</label>
                  <input type="number" name="diamMuneca" value={antropo.diamMuneca || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none" />
                </div>
                <div className="col-span-full bg-purple-50 border border-purple-100 text-purple-800 text-xs font-black rounded-xl px-3 py-2 mt-2">
                  {t('antro_grupo_somato', 'Estos perímetros y diámetros calculan el somatotipo')}
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{t('circ_brazo', 'Brazo Relaj.')}</label>
                  <input type="number" name="circBrazo" value={antropo.circBrazo || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">{t('diam_femur', 'D. Fémur')}</label>
                  <input type="number" name="diamFemur" value={antropo.diamFemur || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none" />
                </div>
                {extras.showISAK && (
                  <>
                    <div className="animate-in slide-in-from-top-2">
                      <label className="block text-xs font-bold text-purple-700 mb-1">{t('circ_brazo_flex', 'Brazo Flex.')}</label>
                      <input type="number" name="circBrazoFlex" value={antropo.circBrazoFlex || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border border-purple-200 bg-purple-50/50 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none" />
                    </div>
                    <div className="animate-in slide-in-from-top-2">
                      <label className="block text-xs font-bold text-purple-700 mb-1">{t('circ_pantorrilla', 'C. Pantorrilla')}</label>
                      <input type="number" name="circPantorrilla" value={antropo.circPantorrilla || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border border-purple-200 bg-purple-50/50 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none" />
                    </div>
                    <div className="animate-in slide-in-from-top-2">
                      <label className="block text-xs font-bold text-purple-700 mb-1">{t('diam_humero', 'D. Húmero')}</label>
                      <input type="number" name="diamHumero" value={antropo.diamHumero || ''} onChange={handleAntropoChange} className="mt-1 w-full px-3 py-2 border border-purple-200 bg-purple-50/50 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none" />
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* PANEL DERECHO: RESULTADOS */}
          <div className="space-y-4">
            <div className="bg-emerald-600 p-5 rounded-3xl shadow-lg text-white">
              <h3 className="text-xs font-black uppercase tracking-widest mb-4 opacity-80 text-center">{t('res_siri', 'Resultados Siri')}</h3>
              <div className="space-y-4">
                <div className="bg-white/10 p-3 rounded-2xl backdrop-blur-sm border border-white/10 flex justify-between items-center">
                  <span className="text-xs font-bold uppercase">{t('res_grasa', 'Grasa Corporal')}</span>
                  <span className="text-xl font-black">{!bodyComp.valida ? '—' : `${bodyComp.siriFat.toFixed(1)}%`}</span>
                </div>
                {/* Ronda 6 (punto 8): la densidad corporal también se
                    muestra como número (g/cm³), junto al % de grasa: es
                    el valor que produce Siri y el profesional lo
                    registra en su nota sin recalcularlo fuera. */}
                <div className="bg-white/10 p-3 rounded-2xl backdrop-blur-sm border border-white/10 flex justify-between items-center">
                  <span className="text-xs font-bold uppercase">{t('res_densidad', 'Densidad Corporal')}</span>
                  <span className="text-xl font-black">{!bodyComp.valida ? '—' : `${bodyComp.densidad.toFixed(4)}`}<small className="text-[11px] font-bold opacity-80 ml-1">g/cm³</small></span>
                </div>
                <div className="bg-white/10 p-3 rounded-2xl backdrop-blur-sm border border-white/10 flex justify-between items-center">
                  <span className="text-xs font-bold uppercase">{t('res_masa_magra', 'Masa Magra')}</span>
                  <span className="text-xl font-black">{!bodyComp.valida ? '—' : `${bodyComp.leanMass.toFixed(1)}kg`}</span>
                </div>
                {bodyComp.faltaEdad ? (
                  /* Ronda 15 (punto 2): cuando el ÚNICO insumo que falta
                     es la edad, el aviso lo dice en voz alta y por su
                     nombre — la composición no se calcula con una banda
                     supuesta; se captura la edad y aparece el resultado. */
                  <p className="text-xs font-bold text-amber-100 bg-amber-500/25 border border-amber-200/40 rounded-xl px-3 py-2 text-center leading-snug">{t('res_falta_edad', 'Falta la edad: sin ella NO se calcula la composición corporal, porque Durnin-Womersley usa los coeficientes de tu grupo de edad y no se asume ninguno. Captura la edad en Historia Clínica para ver estos resultados.')}</p>
                ) : (!bodyComp.valida || faltanDatosBase) && (
                  <p className="text-xs font-bold text-emerald-50/90 text-center leading-snug">{t('res_faltan', 'Captura peso y los 4 pliegues de Siri en esta pestaña (y edad, talla y género en Historia Clínica) para ver los resultados. Sin género no se calcula: no se asume ninguno.')}</p>
                )}
                {/* Ronda 5 (puntos 1 y 13): la nota ya no declara una
                    simplificación — describe el método real: la densidad
                    usa la tabla de Durnin-Womersley POR GRUPO DE EDAD.
                    Y va a 12 px: es información clínica, no letra legal. */}
                <p className="text-xs text-emerald-50/80 text-center leading-snug border-t border-white/15 pt-2">
                  {t('nota_durnin', 'Nota: la densidad corporal se calcula con Durnin-Womersley usando los coeficientes de tu grupo de edad (menores de 17, 17–19, 20–29, 30–39, 40–49 o 50 años y más) y la ecuación de Siri para el % de grasa.')}
                </p>
              </div>
            </div>

            {/* CARD DE SOMATOTIPO (Solo si ISAK está activo) */}
            {extras.showISAK && (
              <div className="bg-purple-600 p-5 rounded-3xl shadow-lg text-white animate-in zoom-in-95">
                <h3 className="text-xs font-black uppercase tracking-widest mb-4 opacity-80 text-center">{t('somatotipo', 'Somatotipo')}</h3>
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-white/10 p-2 rounded-xl text-center">
                    <span className="block text-[11px] font-bold uppercase mb-1">Endo</span>
                    <span className="text-lg font-black">{somatotypeData.endomorphy.toFixed(1)}</span>
                  </div>
                  <div className="bg-white/10 p-2 rounded-xl text-center">
                    <span className="block text-[11px] font-bold uppercase mb-1">Meso</span>
                    <span className="text-lg font-black">{somatotypeData.mesomorphy.toFixed(1)}</span>
                  </div>
                  <div className="bg-white/10 p-2 rounded-xl text-center">
                    <span className="block text-[11px] font-bold uppercase mb-1">Ecto</span>
                    <span className="text-lg font-black">{somatotypeData.ectomorphy.toFixed(1)}</span>
                  </div>
                </div>
                {/* Ronda 5 (punto 9): la somatocarta — el punto del
                    paciente en el triángulo de Heath-Carter, no solo
                    los tres números. */}
                <p className="text-[11px] font-black uppercase tracking-widest text-purple-100/80 text-center mt-3">{t('somato_carta', 'Somatocarta')}</p>
                <SomatoCarta endo={somatotypeData.endomorphy} meso={somatotypeData.mesomorphy} ecto={somatotypeData.ectomorphy} />
                {/* Ronda 4 (punto 5): el método se declara en pantalla, con
                    el mismo estilo de nota que la de Durnin-Womersley. */}
                <p className="text-xs text-purple-100/85 text-center leading-snug border-t border-white/15 pt-2 mt-3">
                  {t('nota_somatotipo', 'Nota: la mesomorfia usa los perímetros de brazo y pantorrilla corregidos por sus pliegues (Heath-Carter). La endomorfia usa el pliegue supraespinal cuando está capturado; si falta, usa el suprailíaco como aproximación.')}
                </p>
              </div>
            )}

            <div className="pt-4">
              <NextButton nextTab="get" label={t('tab_energia', 'Cálculo de Energía')} />
            </div>
          </div>
        </div>
      </div>
    );
  };

  {/* RENDER GET CORREGIDO */ }
  const renderGET = () => (
    <div className="space-y-4 animate-in fade-in">
      <h2 className="text-xl font-bold text-gray-800 border-b pb-2">{t('get_titulo', 'Cálculo de Gasto Energético (GET)')}</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        {/* PANEL IZQUIERDO: CONFIGURACIÓN */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <h3 className="text-base font-semibold text-gray-700 mb-4">{t('get_ajustes', 'Ajustes de Ecuación')}</h3>
          <div className="space-y-4">

            {/* SELECTOR DE FÓRMULA (RECUPERADO) */}
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-2 uppercase tracking-wider">{t('get_formula', 'Fórmula Predictiva')}</label>
              <div className="flex space-x-6 text-sm">
                <label className="flex items-center space-x-2 cursor-pointer group">
                  <input
                    type="radio"
                    name="formula"
                    value="harris"
                    checked={energySettings.formula === 'harris'}
                    onChange={handleEnergyChange}
                    className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 border-gray-300"
                  />
                  <span className={`font-medium ${energySettings.formula === 'harris' ? 'text-emerald-700' : 'text-gray-500'}`}>Harris-Benedict</span>
                </label>
                <label className="flex items-center space-x-2 cursor-pointer group">
                  <input
                    type="radio"
                    name="formula"
                    value="mifflin"
                    checked={energySettings.formula === 'mifflin'}
                    onChange={handleEnergyChange}
                    className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 border-gray-300"
                  />
                  <span className={`font-medium ${energySettings.formula === 'mifflin' ? 'text-emerald-700' : 'text-gray-500'}`}>Mifflin-St Jeor</span>
                </label>
              </div>
            </div>

            {/* FACTOR DE ACTIVIDAD */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider">{t('get_factor_af', 'Factor de Actividad Física (AF %)')}</label>
                <span className="font-black text-emerald-600 text-sm">{energySettings.af || 0}%</span>
              </div>
              <input
                type="range"
                name="af"
                min="0"
                max="100"
                value={energySettings.af || 0}
                onChange={handleEnergyChange}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              {/* Ronda 3 (#8): guía en lenguaje de consulta — el % no se
                  adivina: cada nivel de actividad trae su valor sugerido
                  y un toque lo aplica. La fórmula NO cambia (GET = GEB +
                  AF% + ETA% con los valores que el profesional elija). */}
              <p className="text-xs text-gray-500 font-medium leading-snug mt-1.5">
                {t('get_guia_af', '¿Cómo es la vida de tu paciente? Toca su nivel y se aplica el % sugerido (es el extra sobre el metabolismo basal):')}
              </p>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {GUIA_NIVEL_AF.map(nivel => (
                  <button
                    key={nivel.nivel}
                    type="button"
                    title={t(nivel.claveD, nivel.desc)}
                    onClick={() => handleEnergyChange({ target: { name: 'af', value: String(nivel.valor) } })}
                    className={`px-2.5 py-1.5 rounded-full text-xs font-bold border transition-all ${Number(energySettings.af) === nivel.valor ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-emerald-50 hover:border-emerald-300'}`}
                  >
                    {t(nivel.claveN, nivel.nivel)} · {nivel.valor}%
                  </button>
                ))}
              </div>
              {/* Ronda 12 (punto 9): la guía va como LISTA nivel por
                  nivel (nombre · % · descripción en su propio
                  renglón), no como un párrafo corrido ni escondida
                  en el title de los chips, que en el celular no se
                  puede ver. */}
              <ul className="mt-1.5 space-y-1">
                {GUIA_NIVEL_AF.map(n => (
                  <li key={n.nivel} className="text-xs text-gray-500 font-medium leading-snug">
                    <span className="font-bold text-gray-600">{t(n.claveN, n.nivel)} · {n.valor}%:</span> {t(n.claveD, n.desc)}
                  </li>
                ))}
              </ul>
            </div>

            {/* ETA */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider">{t('get_eta', 'Efecto Termogénico (ETA %)')}</label>
                <span className="font-black text-emerald-600 text-sm">{energySettings.eta || 0}%</span>
              </div>
              <input
                type="range"
                name="eta"
                min="0"
                max="20"
                value={energySettings.eta || 0}
                onChange={handleEnergyChange}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <p className="text-xs text-gray-500 font-medium leading-snug mt-1.5">
                {t('get_guia_eta', 'Es la energía que se gasta al digerir los alimentos. El valor habitual es 10%; sube cuando la dieta es alta en proteína:')}
              </p>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {GUIA_NIVEL_ETA.map(nivel => (
                  <button
                    key={nivel.nivel}
                    type="button"
                    title={t(nivel.claveD, nivel.desc)}
                    onClick={() => handleEnergyChange({ target: { name: 'eta', value: String(nivel.valor) } })}
                    className={`px-2.5 py-1.5 rounded-full text-xs font-bold border transition-all ${Number(energySettings.eta) === nivel.valor ? 'bg-orange-500 text-white border-orange-500 shadow-sm' : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-orange-50 hover:border-orange-300'}`}
                  >
                    {t(nivel.claveN, nivel.nivel)} · {nivel.valor}%
                  </button>
                ))}
              </div>
              {/* Ronda 6 (punto 2): el ETA trae la MISMA guía completa
                  que el AF: cada nivel con su descripción visible bajo
                  los botones, no solo el nombre y el %.
                  Ronda 12 (punto 9): como LISTA nivel por nivel, ya
                  no como párrafo corrido. */}
              <ul className="mt-1.5 space-y-1">
                {GUIA_NIVEL_ETA.map(n => (
                  <li key={n.nivel} className="text-xs text-gray-500 font-medium leading-snug">
                    <span className="font-bold text-gray-600">{t(n.claveN, n.nivel)} · {n.valor}%:</span> {t(n.claveD, n.desc)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* PANEL DERECHO: RESUMEN CALÓRICO (Estilo Captura) */}
        <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-xl flex flex-col justify-center relative overflow-hidden border border-slate-800">
          <div className="absolute top-0 right-0 p-4 opacity-5">
            <Calculator className="w-32 h-32" />
          </div>

          <h3 className="text-sm font-bold text-slate-400 mb-6 uppercase tracking-widest relative z-10 border-b border-slate-800 pb-2">{t('get_resumen', 'Resumen Calórico Objetivo')}</h3>

          <div className="space-y-4 relative z-10">
            <div className="flex justify-between items-center border-b border-slate-800 pb-2">
              <span className="text-slate-400 font-medium">{t('get_geb', 'Metabolismo Basal (GEB)')}</span>
              <span className="font-black text-lg">{energy.geb.toFixed(0)} <small className="text-[10px] text-slate-500">kcal</small></span>
            </div>

            <div className="flex justify-between items-center border-b border-slate-800 pb-2">
              <span className="text-slate-400 font-medium">{t('get_actividad', 'Actividad')} (+{energySettings.af}%)</span>
              <span className="font-bold text-blue-400">+{energy.afKcal.toFixed(0)} <small className="text-[10px] opacity-70">kcal</small></span>
            </div>

            <div className="flex justify-between items-center border-b border-slate-800 pb-2">
              <span className="text-slate-400 font-medium">ETA (+{energySettings.eta}%)</span>
              <span className="font-bold text-orange-400">+{energy.etaKcal.toFixed(0)} <small className="text-[10px] opacity-70">kcal</small></span>
            </div>

            <div className="flex justify-between items-end pt-4">
              <div>
                <span className="text-emerald-400 font-black text-xs uppercase tracking-tighter block">{t('get_meta', 'Meta Diaria')}</span>
                <span className="text-emerald-400 font-black text-4xl leading-none">
                  {energy.get.toFixed(0)}
                </span>
              </div>
              <span className="text-emerald-400/50 font-bold text-xl pb-1 ml-1">kcal</span>
            </div>

            {/* Ronda 5 (punto 5): el modelo se NOMBRA en su pantalla,
                para que nadie lo confunda con el factorial clásico. */}
            <p className="text-[11px] text-slate-400 font-bold leading-snug border-t border-slate-800 pt-3">
              {t('get_modelo', 'Modelo de esta app: GET = GEB + AF % + ETA % — los porcentajes se suman sobre el GEB; no es el método factorial clásico (GEB × factor).')}
            </p>
          </div>
        </div>

      </div>
      <NextButton nextTab="cuadro" label={t('tab_cuadro', 'Cuadro Dietosintético')} />
    </div>
  );

  const renderCuadroDietosintetico = () => {
    const sumPercents = macros.protPercent + macros.lipPercent + macros.hcPercent;

    return (
      <div className="space-y-4 animate-in fade-in">
        <h2 className="text-xl font-bold text-gray-800 border-b pb-2">{t('cd_titulo', 'Cuadro Dietosintético y Equivalentes')}</h2>

        {/* 1. ASISTENTE DE CUADRE (SOLO VISIBLE SI SHOWGUIDES ES TRUE) */}
        {showGuides && (
          <div className="bg-gradient-to-br from-indigo-50 to-blue-50 p-3 rounded-xl border border-indigo-100 shadow-sm flex flex-col md:flex-row items-center gap-3">
            <div className="hidden md:flex w-10 h-10 bg-indigo-100 rounded-full items-center justify-center shrink-0">
              <Calculator className="w-5 h-5 text-indigo-700" />
            </div>
            <div className="flex-1 w-full">
              <label className="text-xs font-bold text-indigo-800 mb-1 block">
                {t('cd_asistente', 'Asistente de Cuadre Automático')}
              </label>
              <input
                type="text"
                value={aiPortionsPromptModifier}
                onChange={(e) => setAiPortionsPromptModifier(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !isGeneratingPortions && enLinea && handleGeneratePortionsAI()}
                placeholder={t('cd_ph', 'Ej. Paciente vegetariano estricto, sin lácteos...')}
                className="w-full px-2 py-1.5 border border-indigo-200 rounded-md focus:ring-2 focus:ring-indigo-500 text-sm shadow-inner"
              />
            </div>
            <button
              onClick={handleGeneratePortionsAI}
              disabled={isGeneratingPortions || !enLinea}
              className={`w-full md:w-auto flex items-center justify-center px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 shadow-sm transition-all text-sm font-bold mt-2 md:mt-0${!enLinea ? ' opacity-50 cursor-not-allowed' : ''}`}
            >
              {isGeneratingPortions ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}
              {t('cd_cuadrar', 'Cuadrar')}
            </button>
          </div>
        )}

        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 gap-3 border-b border-gray-100 pb-3">
            <div className="flex items-center">
              <h3 className="text-base font-semibold text-gray-700 mr-3">{t('cd_distribucion', 'Distribución de Macros')}</h3>
              <span className={`px-2 py-0.5 rounded-md text-xs font-bold ${sumPercents === 100 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                {t('cd_total', { defaultValue: 'Total: {{total}}%', total: sumPercents })}
              </span>
            </div>

            {/* 2. BOTONES DE IA Y PRESETS (SOLO VISIBLE SI SHOWGUIDES ES TRUE) */}
            {showGuides && (
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  onClick={handleGenerateMacrosAI}
                  disabled={isGeneratingMacros || !enLinea}
                  className={`px-3 py-1.5 text-xs font-black bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:from-emerald-600 hover:to-teal-700 rounded-lg transition-colors shadow-sm active:scale-95 flex items-center disabled:opacity-70${!enLinea ? ' opacity-50 cursor-not-allowed' : ''}`}
                  title={t('cd_titulo_ia', 'Calcula los macros ideales usando la Historia Clínica, Observaciones y GET')}
                >
                  {isGeneratingMacros ? <Loader2 className="w-3 h-3 mr-1.5 animate-spin" /> : <Sparkles className="w-3 h-3 mr-1.5" />}
                  {isGeneratingMacros ? t('cd_analizando', 'Analizando perfil...') : t('cd_sugerir', 'Sugerir con IA')}
                </button>

                <div className="h-5 w-px bg-gray-200 hidden md:block mx-1"></div>

                <button onClick={() => setMacros({ protPercent: 20, lipPercent: 25, hcPercent: 55 })} className="px-2 py-1 text-[10px] font-bold bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200 rounded-lg transition-colors shadow-sm active:scale-95">20/25/55</button>
                <button onClick={() => setMacros({ protPercent: 25, lipPercent: 35, hcPercent: 40 })} className="px-2 py-1 text-[10px] font-bold bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200 rounded-lg transition-colors shadow-sm active:scale-95">Low-Carb</button>
              </div>
            )}
          </div>

          {/* INPUTS DE MACROS (Siempre visibles para trabajo manual) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-blue-50 p-3 rounded-xl border border-blue-100">
              <label className="block text-xs font-bold text-blue-800 mb-1.5">{t('macro_proteinas', 'Proteínas')}</label>
              <div className="flex items-center space-x-1">
                <input type="number" name="protPercent" value={macros.protPercent} onChange={handleMacroChange} className="w-16 px-2 py-1 text-center text-sm font-black border border-gray-300 rounded focus:ring-2 focus:ring-blue-500" />
                <span className="text-xs font-bold text-blue-700">%</span>
              </div>
              <div className="mt-2 text-[11px] text-blue-800 font-bold bg-blue-100/50 inline-block px-2 py-0.5 rounded-md">{targets.protG.toFixed(1)}g</div>
            </div>

            <div className="bg-amber-50 p-3 rounded-xl border border-amber-100">
              <label className="block text-xs font-bold text-amber-800 mb-1.5">{t('macro_lipidos', 'Lípidos')}</label>
              <div className="flex items-center space-x-1">
                <input type="number" name="lipPercent" value={macros.lipPercent} onChange={handleMacroChange} className="w-16 px-2 py-1 text-center text-sm font-black border border-gray-300 rounded focus:ring-2 focus:ring-amber-500" />
                <span className="text-xs font-bold text-amber-700">%</span>
              </div>
              <div className="mt-2 text-[11px] text-amber-800 font-bold bg-amber-100/50 inline-block px-2 py-0.5 rounded-md">{targets.lipG.toFixed(1)}g</div>
            </div>

            <div className="bg-purple-50 p-3 rounded-xl border border-purple-100">
              <label className="block text-xs font-bold text-purple-800 mb-1.5">{t('macro_carbohidratos', 'Carbohidratos')}</label>
              <div className="flex items-center space-x-1">
                <input type="number" name="hcPercent" value={macros.hcPercent} onChange={handleMacroChange} className="w-16 px-2 py-1 text-center text-sm font-black border border-gray-300 rounded focus:ring-2 focus:ring-purple-500" />
                <span className="text-xs font-bold text-purple-700">%</span>
              </div>
              <div className="mt-2 text-[11px] text-purple-800 font-bold bg-purple-100/50 inline-block px-2 py-0.5 rounded-md">{targets.hcG.toFixed(1)}g</div>
            </div>
          </div>
        </div>

        {/* TABLA DE EQUIVALENTES (Siempre visible) */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-gray-700 uppercase bg-gray-50 border-b">
                <tr>
                  <th className="px-2 py-2">{t('th_grupo_alimento', 'Grupo de Alimento')}</th>
                  <th className="px-2 py-2 w-20 text-center">{t('th_porciones', 'Porciones')}</th>
                  <th className="px-2 py-2 text-right">Kcal</th>
                  <th className="px-2 py-2 text-right">Prot</th>
                  <th className="px-2 py-2 text-right">Lip</th>
                  <th className="px-2 py-2 text-right">HC</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(SMAE).map(([key, data]) => (
                  <tr key={key} className="border-b hover:bg-gray-50">
                    <td className="px-2 py-1 font-medium text-gray-800">{data.nombre}</td>
                    <td className="px-2 py-1">
                      <input type="number" min="0" step="0.5" value={portions[key] || ''} onChange={(e) => handlePortionChange(key, e.target.value)} className="w-full p-1 border text-center rounded" />
                    </td>
                    <td className="px-2 py-1 text-right text-gray-500">{((portions[key] || 0) * data.energia).toFixed(0)}</td>
                    <td className="px-2 py-1 text-right">{((portions[key] || 0) * data.prot).toFixed(1)}</td>
                    <td className="px-2 py-1 text-right">{((portions[key] || 0) * data.lip).toFixed(1)}</td>
                    <td className="px-2 py-1 text-right">{((portions[key] || 0) * data.hc).toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <NextButton nextTab="distribucion" label={t('tab_distribucion', 'Distribución de Menú')} />
      </div>
    );
  };

  const renderDistribucion = () => {
    return (
      <div className="space-y-4 animate-in fade-in">
        <h2 className="text-xl font-bold text-gray-800 border-b pb-2">{t('dist_titulo', 'Distribución de Equivalentes por Tiempo de Comida')}</h2>

        {/* ASISTENTE DE ACOMODO (SOLO VISIBLE SI SHOWGUIDES ES TRUE) */}
        {showGuides && (
          <div className="bg-gradient-to-br from-amber-50 to-orange-50 p-3 rounded-xl border border-amber-100 shadow-sm flex flex-col md:flex-row items-center gap-3">
            <div className="hidden md:flex w-10 h-10 bg-amber-100 rounded-full items-center justify-center shrink-0">
              <Utensils className="w-5 h-5 text-amber-700" />
            </div>
            <div className="flex-1 w-full">
              <label className="text-xs font-bold text-amber-800 mb-1 block">
                {t('dist_asistente', 'Asistente de Acomodo de Menú')}
              </label>
              <input
                type="text"
                value={aiDistributionPromptModifier}
                onChange={(e) => setAiDistributionPromptModifier(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !isGeneratingDistribution && enLinea && handleGenerateDistributionAI()}
                placeholder={t('dist_ph', 'Ej. Cena muy ligera, pan en la mañana...')}
                className="w-full px-2 py-1.5 border border-amber-200 rounded-md focus:ring-2 focus:ring-amber-500 text-sm shadow-inner"
              />
            </div>
            <button
              onClick={handleGenerateDistributionAI}
              disabled={isGeneratingDistribution || !enLinea}
              className={`w-full md:w-auto flex items-center justify-center px-4 py-2 bg-amber-600 text-white rounded-md hover:bg-amber-700 shadow-sm transition-all text-sm font-bold mt-2 md:mt-0${!enLinea ? ' opacity-50 cursor-not-allowed' : ''}`}
            >
              {isGeneratingDistribution ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}
              {t('dist_distribuir', 'Distribuir')}
            </button>
          </div>
        )}

        {/* TABLA DE DISTRIBUCIÓN (Siempre visible para llenado manual) */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-gray-700 uppercase bg-gray-50 border-b">
                <tr>
                  <th className="px-2 py-1.5">{t('th_grupo', 'Grupo')}</th>
                  <th className="px-2 py-1.5 text-center bg-gray-100">{t('th_total', 'Total')}</th>
                  <th className="px-1 py-1.5 text-center">{t('th_desayuno', 'Desayuno')}</th>
                  <th className="px-1 py-1.5 text-center">Col 1</th>
                  <th className="px-1 py-1.5 text-center">{t('th_comida', 'Comida')}</th>
                  <th className="px-1 py-1.5 text-center">Col 2</th>
                  <th className="px-1 py-1.5 text-center">{t('th_cena', 'Cena')}</th>
                  <th className="px-2 py-1.5 text-center bg-gray-100">{t('th_resto', 'Resto')}</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(SMAE).map(([key, data]) => {
                  const targetPortion = portions[key] || 0;
                  if (targetPortion === 0) return null;

                  const sumDist = (distribution[key].des || 0) + (distribution[key].col1 || 0) +
                    (distribution[key].com || 0) + (distribution[key].col2 || 0) +
                    (distribution[key].cen || 0);
                  const remaining = targetPortion - sumDist;

                  return (
                    <tr key={key} className="border-b hover:bg-gray-50">
                      <td className="px-2 py-1 font-medium text-gray-800">{data.nombre}</td>
                      <td className="px-2 py-1 text-center font-bold bg-gray-50">{targetPortion}</td>
                      <td className="px-1 py-0.5">
                        <input type="number" min="0" step="0.5" value={distribution[key].des || ''} onChange={(e) => handleDistributionChange(key, 'des', e.target.value)} className="w-12 p-0.5 border text-center mx-auto block rounded focus:ring-emerald-500" />
                      </td>
                      <td className="px-1 py-0.5">
                        <input type="number" min="0" step="0.5" value={distribution[key].col1 || ''} onChange={(e) => handleDistributionChange(key, 'col1', e.target.value)} className="w-12 p-0.5 border text-center mx-auto block rounded focus:ring-emerald-500" />
                      </td>
                      <td className="px-1 py-0.5">
                        <input type="number" min="0" step="0.5" value={distribution[key].com || ''} onChange={(e) => handleDistributionChange(key, 'com', e.target.value)} className="w-12 p-0.5 border text-center mx-auto block rounded focus:ring-emerald-500" />
                      </td>
                      <td className="px-1 py-0.5">
                        <input type="number" min="0" step="0.5" value={distribution[key].col2 || ''} onChange={(e) => handleDistributionChange(key, 'col2', e.target.value)} className="w-12 p-0.5 border text-center mx-auto block rounded focus:ring-emerald-500" />
                      </td>
                      <td className="px-1 py-0.5">
                        <input type="number" min="0" step="0.5" value={distribution[key].cen || ''} onChange={(e) => handleDistributionChange(key, 'cen', e.target.value)} className="w-12 p-0.5 border text-center mx-auto block rounded focus:ring-emerald-500" />
                      </td>
                      <td className={`px-2 py-1 text-center font-bold bg-gray-50 ${remaining === 0 ? 'text-emerald-600' : remaining < 0 ? 'text-red-500' : 'text-amber-500'}`}>
                        {remaining !== 0 ? (remaining > 0 ? t('dist_falta', { defaultValue: 'Falta {{n}}', n: remaining }) : t('dist_sobra', { defaultValue: 'Sobra {{n}}', n: Math.abs(remaining) })) : 'OK'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        <NextButton nextTab="menu" label={t('tab_menu', 'Menú y Notas')} />
      </div>
    );
  };

  const renderMenuYNotas = () => {
    return (
      <div className="space-y-4 animate-in fade-in">
        <div className="border-b pb-2">
          <h2 className="text-xl font-bold text-gray-800">{t('menu_titulo', 'Menú Sugerido y Notas')}</h2>
        </div>

        {/* 1. CALCULADORA DE SUPLEMENTOS */}
        {showGuides && (
          <div className="bg-blue-50 p-4 rounded-xl shadow-sm border border-blue-200 flex flex-col">
            <div className="flex flex-col md:flex-row md:justify-between md:items-center mb-3 gap-3">
              <div>
                <h3 className="text-base font-bold text-blue-800 flex items-center">
                  <Zap className="w-4 h-4 mr-2 text-blue-600" fill="currentColor" /> {t('menu_suple', 'Calculadora de Suplementos')}
                </h3>
                <div className="flex items-center mt-1 space-x-2">
                  <span className="text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-bold border border-blue-200">
                    {patient.peso ? t('menu_peso_base', { defaultValue: 'Peso Base: {{peso}} kg', peso: patient.peso }) : t('menu_peso_sin', 'Peso sin capturar')}
                  </span>
                </div>
              </div>
              <button
                onClick={handleGenerateSupplementsAI}
                disabled={isGeneratingSupplements || !enLinea}
                className={`flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 disabled:bg-blue-300 transition-colors shadow-sm w-full md:w-auto shrink-0${!enLinea ? ' opacity-50 cursor-not-allowed' : ''}`}
              >
                {isGeneratingSupplements ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}
                {t('menu_calcular_dosis', 'Calcular Dosis (IA)')}
              </button>
            </div>
            <textarea
              name="suplementos"
              value={patient.suplementos || ''}
              onChange={handlePatientChange}
              className="w-full flex-1 p-2 text-sm border border-blue-200 rounded-md focus:ring-blue-500 focus:border-blue-500 resize-none min-h-[60px] bg-white shadow-inner font-medium text-gray-800"
              placeholder={t('ph_suplementos', 'Sugerencias de suplementación...')}
            ></textarea>
          </div>
        )}

        {/* 2. PANEL DE CONTROL DE LA IA */}
        {showGuides && (
          <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-100 flex flex-col shadow-sm gap-3">
            <div className="flex flex-col md:flex-row items-start md:items-center gap-3 w-full">
              <div className="hidden md:flex w-10 h-10 bg-emerald-200 rounded-full items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-emerald-700" />
              </div>

              <div className="flex-1 w-full flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-bold text-emerald-800">{t('menu_opciones', '¿Opciones?')}</label>
                    <div className="flex gap-2">
                      <button onClick={() => setMenuOptionsCount(1)} className={`px-3 py-1 rounded-md text-xs font-bold transition-colors border ${menuOptionsCount === 1 ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-white text-emerald-700 border-emerald-200'}`}>{t('menu_opcion1', '1 Opción')}</button>
                      <button onClick={() => setMenuOptionsCount(2)} className={`px-3 py-1 rounded-md text-xs font-bold transition-colors border ${menuOptionsCount === 2 ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-white text-emerald-700 border-emerald-200'}`}>{t('menu_opcion2', '2 Opciones')}</button>
                    </div>
                  </div>
                </div>

                {/* BOTONES DE ETIQUETAS RÁPIDAS (PUNTO A) */}
                <div className="flex flex-wrap gap-1.5 mt-1">
                  <button
                    onClick={() => {
                      const ctx = buildClinicalContext();
                      setAiPromptModifier(prev => prev ? `${prev}\n\n${ctx}` : ctx);
                    }}
                    className="px-2 py-1 bg-indigo-100 border border-indigo-300 text-indigo-800 hover:bg-indigo-200 rounded-md text-[10px] font-black shadow-sm flex items-center gap-1"
                  >
                    <UserCircle2 className="w-3 h-3" /> {t('menu_importar', 'Importar Perfil')}
                  </button>

                  {QUICK_PROMPTS.map((qp, idx) => {
                    const QpIcon = qp.icon;
                    return (
                      <button
                        key={idx}
                        onClick={() => addQuickPrompt(qp.text)}
                        className="px-2 py-1 bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-100 rounded-md text-[10px] font-bold shadow-sm inline-flex items-center gap-1"
                      >
                        <QpIcon className="w-3 h-3" /> {t(qp.claveL, qp.label)}
                      </button>
                    );
                  })}
                </div>

                <textarea
                  value={aiPromptModifier}
                  onChange={(e) => setAiPromptModifier(e.target.value)}
                  placeholder={t('ph_instrucciones_ia', 'Instrucciones para la IA...')}
                  className="w-full px-3 py-2 border border-emerald-200 rounded-md text-sm shadow-inner min-h-[80px] resize-none"
                />
              </div>

              <button
                onClick={handleGenerateMenuAI}
                disabled={isGeneratingMenu || !enLinea}
                className={`w-full md:w-auto md:h-full flex flex-col items-center justify-center gap-0.5 px-4 py-3 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-xl text-sm font-bold disabled:opacity-70 self-stretch${!enLinea ? ' opacity-50 cursor-not-allowed' : ''}`}
              >
                <span className="flex items-center">
                  {isGeneratingMenu ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Sparkles className="w-5 h-5 mr-2" />}
                  {isGeneratingMenu ? t('menu_generando', 'Generando...') : t('menu_generar', 'Generar Menú')}
                </span>
                {/* Ronda 6 (punto 10) + Ronda 8 (punto 8): la IA avisa
                    ANTES del toque que necesita internet, y el aviso
                    reacciona a la conexión real (componente AvisoInternet). */}
                <AvisoInternet />
              </button>
            </div>
          </div>
        )}

        {/* 3. LAYOUT DE MENÚS (PUNTO B) */}
        <div className={`grid gap-3 sm:gap-4 ${menuOptionsCount === 2 || menuText2 ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
          <div className="bg-white p-4 rounded-xl shadow-sm border border-emerald-100 flex flex-col min-h-[250px] lg:h-[300px]">
            <div className="flex justify-between items-center mb-2 border-b border-emerald-100 pb-2">
              <h3 className="text-base font-bold text-emerald-800 flex items-center">
                <Utensils className="w-4 h-4 mr-2" /> {menuOptionsCount === 2 ? t('menu_opcion_a', 'Opción A') : t('menu_plan', 'Plan Detallado')}
              </h3>
              {showGuides && (
                <button
                  onClick={() => { setLibType('menus'); setActiveLibFolder('KETO'); setShowLibModal(true); }}
                  className="px-2 py-1 bg-emerald-50 text-emerald-700 rounded-md text-[10px] font-black border border-emerald-200 shadow-sm"
                >
                  <FolderOpen className="w-3 h-3 mr-1" /> {t('menu_mis_menus', 'Mis Menús')}
                </button>
              )}
            </div>
            <textarea
              value={menuText}
              onChange={(e) => setMenuText(e.target.value)}
              className="w-full flex-1 p-2 border border-emerald-200 rounded-md text-sm font-medium text-gray-900 leading-relaxed shadow-inner resize-none"
            ></textarea>
          </div>

          {(menuOptionsCount === 2 || menuText2) && (
            <div className="bg-white p-4 rounded-xl shadow-sm border border-teal-100 flex flex-col min-h-[250px] lg:h-[300px]">
              <h3 className="text-base font-bold text-teal-800 mb-2 flex items-center">
                <Utensils className="w-4 h-4 mr-2" /> {t('menu_opcion_b', 'Opción B')}
              </h3>
              <textarea
                value={menuText2}
                onChange={(e) => setMenuText2(e.target.value)}
                className="w-full flex-1 p-2 border border-teal-200 rounded-md text-sm font-medium text-gray-900 leading-relaxed shadow-inner resize-none"
              ></textarea>
            </div>
          )}
        </div>

        {/* 4. RECOMENDACIONES GENERALES */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-blue-100 flex flex-col min-h-[100px] lg:h-[150px]">
          <div className="flex justify-between items-center mb-2 border-b border-blue-100 pb-2">
            <h3 className="text-base font-bold text-blue-800 flex items-center">
              <FileText className="w-4 h-4 mr-2" /> {t('menu_recomendaciones', 'Recomendaciones Generales')}
            </h3>
            {showGuides && (
              <button
                onClick={() => { setLibType('notas'); setActiveLibFolder('DIGESTIÓN'); setShowLibModal(true); }}
                className="px-2 py-1 bg-blue-50 text-blue-700 rounded-md text-[10px] font-black border border-blue-200 shadow-sm"
              >
                <BookOpen className="w-3 h-3 mr-1" /> {t('menu_mis_notas', 'Mis Notas')}
              </button>
            )}
          </div>
          <textarea
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            className="w-full flex-1 p-2 border border-blue-200 rounded-md text-sm font-medium text-gray-900 leading-relaxed shadow-inner resize-none"
            placeholder={t('ph_recomendaciones', 'Ej. Tomar 2 litros de agua al día...')}
          ></textarea>
        </div>

        {/* 5. LISTA DE COMPRAS */}
        <div className="bg-orange-50/50 p-4 rounded-xl border border-orange-100 flex flex-col gap-3 shadow-sm">
          <div className="flex justify-between items-center mb-1">
            <h3 className="text-base font-bold text-orange-800 flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 mr-2" /> {t('menu_lista', 'Lista de Compras')}
            </h3>
            {showGuides && (
              <button
                onClick={() => {
                  if (!hasPlusPlan) { setShowPlusInfo(true); return; }
                  handleGenerateGroceryListAI();
                }}
                disabled={isGeneratingGroceryList || (!menuText && !menuText2)}
                className="flex items-center px-3 py-1.5 rounded-md text-xs font-bold bg-orange-100 text-orange-800 hover:bg-orange-200 border border-orange-200"
              >
                {isGeneratingGroceryList ? <Loader2 className="w-3 h-3 mr-1.5 animate-spin" /> : <Sparkles className="w-3 h-3 mr-1.5" />}
                {t('menu_extraer', 'Extraer del Menú')}
              </button>
            )}
          </div>
          <div className={`grid gap-3 sm:gap-4 ${(menuOptionsCount === 2 && menuText2) ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
            <div className="bg-white p-4 rounded-xl shadow-sm border border-orange-200 flex flex-col min-h-[150px]">
              <textarea
                value={groceryListText}
                onChange={(e) => setGroceryListText(e.target.value)}
                className="w-full flex-1 p-2 border border-orange-100 rounded-md text-sm font-medium text-gray-900 shadow-inner resize-none"
                placeholder={t('ph_ingredientes', 'Ingredientes...')}
              ></textarea>
            </div>
            {(menuOptionsCount === 2 && menuText2) && (
              <div className="bg-white p-4 rounded-xl shadow-sm border border-orange-200 flex flex-col min-h-[150px]">
                <textarea
                  value={groceryListText2}
                  onChange={(e) => setGroceryListText2(e.target.value)}
                  className="w-full flex-1 p-2 border border-orange-100 rounded-md text-sm font-medium text-gray-900 shadow-inner resize-none"
                  placeholder={t('ph_ingredientes_b', 'Ingredientes Opción B...')}
                ></textarea>
              </div>
            )}
          </div>
        </div>

        {/* 6. BOTONES FINALES (GUARDAR/PDF) */}
        <div className="mt-4 flex flex-col md:flex-row justify-end space-y-2 md:space-y-0 md:space-x-3 border-t pt-4">
          <button onClick={() => setShowExportModal(true)} className="flex items-center justify-center px-4 py-2 bg-gray-100 text-gray-800 rounded-lg text-sm font-bold border border-gray-300 shadow-sm"><Download className="w-4 h-4 mr-2" /> {t('btn_exportar', 'Exportar registros')}</button>
          <button onClick={handleDownloadPDF} disabled={isGeneratingPDF} className="flex items-center justify-center px-4 py-2 bg-emerald-100 text-emerald-800 rounded-lg text-sm font-bold border border-emerald-300 shadow-sm">{isGeneratingPDF ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />} {t('btn_descargar_pdf', 'Descargar PDF')}</button>
          {/* Ronda 8 (punto 2): UN SOLO guardado evidente — este botón,
              el del menú lateral y el del aviso de cambios comparten
              nombre («Guardar Paciente») y color (emerald): son la misma
              acción y ahora también se ven y se llaman igual. */}
          <button onClick={handleSave} disabled={isSaving} className="flex items-center justify-center px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-bold shadow-sm">{isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />} {t('btn_guardar_paciente', 'Guardar Paciente')}</button>
        </div>
      </div>
    );
  };

  // ==========================================
  // PANTALLAS PRINCIPALES (PDF, LOGIN, APP)
  // ==========================================

  if (isPrinting) {
    const tallaM = parseFloat(patient.talla) / 100;
    const pesoNum = parseFloat(patient.peso);
    // Arreglo #1: sin peso/talla capturados el IMC se muestra «—», no NaN.
    const imc = (pesoNum > 0 && tallaM > 0) ? (pesoNum / (tallaM * tallaM)).toFixed(1) : '—';
    // Ronda 17 (punto 1): la clasificación sale de `clasificacionImc`,
    // que elige la referencia según la edad: cortes de adulto desde los
    // 20 años e IMC-para-la-edad OMS 2007 (puntuación z) de 5 a 19.
    // Sin la edad —o sin el sexo en un menor— no se clasifica: antes el
    // documento rotulaba «Bajo Peso» con los cortes de adulto a un
    // adolescente de 16 años con IMC 18.4, que por su referencia es
    // normal (z ≈ −0.9).
    const imcInfo = clasificacionImc(imc, patient.edad, patient.genero);
    const imcClass = imcInfo.categoria === 'bajo'
      ? (imcInfo.tipo === 'oms2007' ? t('pdf_imc_delgadez', 'Delgadez') : t('pdf_imc_bajo', 'Bajo Peso'))
      : imcInfo.categoria === 'normal' ? t('pdf_imc_normal', 'Normal')
      : imcInfo.categoria === 'sobrepeso' ? t('pdf_imc_sobrepeso', 'Sobrepeso')
      : imcInfo.categoria === 'obesidad' ? t('pdf_imc_obesidad', 'Obesidad')
      : (imcInfo.motivo === 'sin_edad' || imcInfo.motivo === 'sin_imc')
        ? t('pdf_sin_capturar', 'Sin capturar')
        : t('pdf_imc_sin_clasificar', 'Sin clasificación');

    // Ronda 3 (hallazgo 2): la etiqueta «ATLÉTICO (ALTA MASA MAGRA)» exige
    // DOS condiciones a la vez: mesomorfia ≥ 5.0 Y % de grasa bajo para
    // su género. Antes bastaba la mesomorfia sola (o la grasa ≤ 15 sin
    // mesomorfia) y un paciente sedentario con IMC 29.0 y 25.9 % de
    // grasa recibía el sello de atlético en su plan impreso. La app no
    // tiene una clasificación propia de % de grasa, así que se usan
    // cortes atléticos conservadores: hombres ≤ 15 % y mujeres ≤ 22 %.
    // Si la composición corporal no es válida («sin capturar», que ya
    // exige género, peso y los 4 pliegues), la etiqueta NUNCA aparece.
    // La aritmética (Siri, somatotipo, IMC) no cambia: solo se endurece
    // cuándo se imprime la etiqueta.
    const limiteGrasaAtletico = patient.genero === 'Masculino' ? 15 : patient.genero === 'Femenino' ? 22 : null;
    // Ronda 17 (punto 1): la banda 25–30 de esta etiqueta es la de
    // adulto; solo se aplica cuando la clasificación del IMC también
    // es la de adulto (en un menor manda su puntuación z).
    const esAtletico = parseFloat(imc) >= 25 && parseFloat(imc) < 30
      && imcInfo.tipo === 'adulto'
      && !!(bodyComp?.valida)
      && limiteGrasaAtletico !== null
      && parseFloat(bodyComp.siriFat) <= limiteGrasaAtletico
      && parseFloat(somatotypeData?.mesomorphy) >= 5.0;

    // Ronda 12 (punto 3): el somatotipo SOLO se imprime como medido si
    // están capturados sus insumos ISAK (diámetro de húmero,
    // circunferencia de pantorrilla y pliegue supraespinal). Sin ellos
    // el cálculo rellena con ceros y la mesomorfia sale recortada al
    // mínimo (0.1) como si fuera un resultado: el documento ahora dice
    // «Sin capturar», igual que la grasa de Siri, y la sección no se
    // titula «Indicadores ISAK» cuando el ISAK no se usó. Es el espejo
    // de la bandera `bodyComp.valida`.
    // Ronda 12 (punto 3) + recorrido real de la ronda 13: la puerta pide
    // TODOS los insumos que la fórmula de Heath-Carter realmente usa
    // (diámetros de húmero y fémur, circunferencias de brazo relajado y
    // pantorrilla, y los pliegues supraespinal y de pantorrilla). Sin
    // cualquiera de ellos, algún componente sale de un cero —la
    // mesomorfia caía a su piso 0.1 sin la circunferencia de brazo— y el
    // documento lo presentaría como medido: por eso la tarjeta dice
    // «Sin capturar» hasta que el juego está completo.
    const somatoValido = parseFloat(antropo?.diamHumero) > 0
      && parseFloat(antropo?.diamFemur) > 0
      && parseFloat(antropo?.circBrazo) > 0
      && parseFloat(antropo?.circPantorrilla) > 0
      && parseFloat(antropo?.pliegueSupraespinal) > 0
      && parseFloat(antropo?.plieguePantorrilla) > 0;

    // Lógica de validación de contenido (Elasticidad)
    const tieneCita = extras.agendaDate && extras.agendaDate.trim() !== "";
    const tieneSuplementos = patient.suplementos && patient.suplementos.trim() !== "";
    const tieneAlertas = medicalHistory.filter(i => i.siNo === 'SI').length > 0;
    const tieneMenuA = menuText && menuText.trim().length > 0;
    const tieneMenuB = menuText2 && menuText2.trim().length > 0;
    const tieneNotas = notesText && notesText.trim().length > 0;
    const tieneSuper = groceryListText && groceryListText.trim().length > 0;
    const tieneRutina = extras.workoutRoutine && extras.workoutRoutine.trim().length > 0;
    const tieneLabs = extras.labsFeedback || extras.labs?.glucosa || extras.labs?.colesterol || extras.labs?.trigliceridos;

    return (
      <div id="pdf-content" className="p-10 max-w-5xl mx-auto bg-white text-black font-sans relative border-[12px] border-emerald-50">
        <div className="relative z-10 space-y-6">

          {/* CABECERA */}
          <div className="flex items-center justify-between border-b-4 border-emerald-600 pb-6">
            <div>
              <h1 className="text-3xl font-black text-emerald-800 tracking-tighter uppercase">{professionalName}</h1>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.3em] mt-1">{t('pdf_asesoria', 'Asesoría Nutricional y Deportiva Especializada')}</p>
            </div>
            <div className="text-right">
              <p className="font-black text-2xl text-slate-800 uppercase tracking-tight">{patient.nombre || t('pdf_expediente', 'Expediente')}</p>
              <p className="text-[10px] text-slate-500 font-bold uppercase">{t('pdf_consulta', 'Consulta:')} {formatoFechaLegible(fechaConsultaActual)}</p>
              {tieneCita && (
                <p className="text-[10px] text-purple-600 font-black mt-1 uppercase bg-purple-50 px-2 py-0.5 rounded-lg inline-block">
                  {t('pdf_proxima_cita', 'PRÓXIMA CITA:')} {extras.agendaDate} {extras.agendaTime ? `@ ${extras.agendaTime}` : ''}
                </p>
              )}
            </div>
          </div>

          {/* 1. DATOS GENERALES Y CLÍNICOS */}
          <section className="break-inside-avoid h-auto">
            <h2 className="text-[11px] font-black text-white bg-slate-800 px-3 py-1 inline-block uppercase tracking-widest mb-3">{t('pdf_s1_titulo', '1. Datos Generales y Antecedentes')}</h2>
            <div className="grid grid-cols-5 gap-4 mb-4">
              <div className="border-l-2 border-emerald-500 pl-2">
                <span className="text-[9px] font-bold text-gray-400 uppercase block">{t('pdf_edad', 'Edad')}</span>
                <span className="text-xs font-black">{patient.edad === '' || patient.edad === null ? '—' : `${patient.edad} ${t('pdf_anios', 'años')}`}</span>
              </div>
              <div className="border-l-2 border-emerald-500 pl-2">
                <span className="text-[9px] font-bold text-gray-400 uppercase block">{t('pdf_genero', 'Género')}</span>
                {/* Ronda 8 (punto 5): el género es un valor de catálogo
                    cerrado guardado en español («Masculino»/«Femenino»):
                    al imprimir se traduce al idioma del documento SIN
                    tocar el dato guardado. */}
                <span className="text-xs font-black">{patient.genero === 'Masculino' ? t('opt_masculino', 'Masculino') : patient.genero === 'Femenino' ? t('opt_femenino', 'Femenino') : (patient.genero || '—')}</span>
              </div>
              <div className="border-l-2 border-emerald-500 pl-2">
                <span className="text-[9px] font-bold text-gray-400 uppercase block">{t('pdf_peso', 'Peso')}</span>
                <span className="text-xs font-black">{patient.peso === '' || patient.peso === null ? '—' : `${patient.peso} kg`}</span>
              </div>
              <div className="border-l-2 border-emerald-500 pl-2">
                <span className="text-[9px] font-bold text-gray-400 uppercase block">{t('pdf_talla', 'Talla')}</span>
                <span className="text-xs font-black">{patient.talla === '' || patient.talla === null ? '—' : `${patient.talla} cm`}</span>
              </div>
              <div className="border-l-2 border-blue-500 pl-2">
                <span className="text-[9px] font-bold text-blue-400 uppercase block">{t('pdf_peso_meta', 'Peso Meta')}</span>
                <span className="text-xs font-black text-blue-700">{extras.pesoMeta || '--'} kg</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {patient.motivoConsulta && (
                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 h-auto font-medium">
                  <p className="font-bold text-emerald-800 mb-1 uppercase text-[9px]">{t('pdf_notas_clinicas', 'Notas Clínicas:')}</p>
                  <p className="text-[11px] text-gray-700 leading-relaxed italic">"{patient.motivoConsulta}"</p>
                </div>
              )}
              {tieneSuplementos && (
                <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100 h-auto">
                  <p className="font-bold text-blue-800 mb-1 uppercase text-[9px] flex items-center"><Zap size={12} className="mr-1" /> {t('pdf_suplementacion', 'Plan de Suplementación:')}</p>
                  <div className="text-[11px] text-gray-700 whitespace-pre-wrap leading-relaxed font-medium">{patient.suplementos}</div>
                </div>
              )}
            </div>
          </section>

          {/* 2. COMPOSICIÓN E ISAK */}
          <section className="break-inside-avoid h-auto">
            <h2 className="text-[11px] font-black text-white bg-slate-800 px-3 py-1 inline-block uppercase tracking-widest mb-3">{somatoValido ? t('pdf_s2_titulo', '2. Composición e Indicadores ISAK') : t('pdf_s2_titulo_sin_isak', '2. Composición Corporal')}</h2>
            <div className="grid grid-cols-3 gap-4 h-auto">
              <div className="bg-emerald-600 p-4 rounded-3xl text-white flex flex-col justify-center items-center shadow-md">
                <span className="text-[11px] font-bold opacity-80 uppercase block">{t('pdf_grasa', 'Grasa Corporal')}</span>
                <p className="text-4xl font-black">{bodyComp?.valida ? `${bodyComp.siriFat.toFixed(1)}%` : t('pdf_sin_capturar', 'Sin capturar')}</p>
                <p className="text-[9px] mt-1 font-bold bg-white/20 px-2 py-0.5 rounded-full uppercase">{t('pdf_masa_magra', 'Masa Magra:')} {bodyComp?.valida ? `${bodyComp.leanMass.toFixed(1)}kg` : t('pdf_sin_capturar_min', 'sin capturar')}</p>
                {/* Ronda 8 (punto 6): la densidad corporal ya se veía en
                    pantalla; ahora también sale en el documento, junto
                    al % de grasa del que se deriva (Siri). */}
                <p className="text-[9px] mt-1 font-bold bg-white/20 px-2 py-0.5 rounded-full uppercase">{t('pdf_densidad', 'Densidad corporal:')} {bodyComp?.valida ? `${bodyComp.densidad.toFixed(4)} g/cm³` : t('pdf_sin_capturar_min', 'sin capturar')}</p>
              </div>
              <div className="bg-slate-100 p-4 rounded-3xl border border-slate-200 flex flex-col justify-center items-center">
                <span className="text-[11px] font-bold text-slate-400 uppercase block">{t('pdf_imc_estado', 'IMC (Estado)')}</span>
                <p className="text-xl font-black text-slate-800">{imc} <small className="text-[10px]">kg/m²</small></p>

                {/* REEMPLAZO BLINDADO: Filtro inteligente para atletas */}
                <p className="text-[10px] font-bold text-emerald-600 uppercase mt-1 text-center">
                  {esAtletico
                    ? t('pdf_atletico', 'ATLÉTICO (ALTA MASA MAGRA)')
                    : imcClass}
                </p>
                {/* Ronda 17 (punto 1): bajo el rótulo de un menor va su
                    referencia y su puntuación z; si no se pudo clasificar
                    por falta de sexo o por tener menos de 5 años, la nota
                    dice por qué no hay rótulo en vez de prestarle el de
                    adulto. */}
                {imcInfo.tipo === 'oms2007' && (
                  <p className="text-[9px] font-bold text-slate-500 uppercase mt-0.5 text-center">{t('pdf_imc_ref_oms', 'IMC-para-la-edad · OMS 2007')} · z = {imcInfo.z.toFixed(1)}</p>
                )}
                {(imcInfo.motivo === 'sin_sexo' || imcInfo.motivo === 'menor_de_5') && (
                  <p className="text-[9px] font-bold text-slate-500 uppercase mt-0.5 text-center">{t('pdf_imc_nota_menor', 'En menores el IMC se interpreta por IMC-para-la-edad (OMS 2007)')}</p>
                )}

              </div>
              <div className="bg-purple-600 p-4 rounded-3xl text-white flex flex-col justify-center items-center shadow-md">
                <span className="text-[11px] font-bold opacity-80 uppercase block">{t('pdf_somatotipo', 'Somatotipo')}</span>
                {somatoValido ? (
                  <div className="flex space-x-3 text-center">
                    <div><p className="text-[10px] font-bold">ENDO</p><p className="text-lg font-black">{somatotypeData?.endomorphy?.toFixed(1) || 0}</p></div>
                    <div><p className="text-[10px] font-bold">MESO</p><p className="text-lg font-black">{somatotypeData?.mesomorphy?.toFixed(1) || 0}</p></div>
                    <div><p className="text-[10px] font-bold">ECTO</p><p className="text-lg font-black">{somatotypeData?.ectomorphy?.toFixed(1) || 0}</p></div>
                  </div>
                ) : (
                  <p className="text-lg font-black">{t('pdf_sin_capturar', 'Sin capturar')}</p>
                )}
              </div>
            </div>

            {/* TABLA DETALLADA DE MEDIDAS (NUEVO) */}
            <div className="mt-4 bg-slate-50 rounded-2xl border border-slate-200 p-4">
              <h3 className="text-[10px] font-black text-slate-700 uppercase tracking-widest border-b border-slate-200 pb-1 mb-2">{t('pdf_medidas_titulo', 'Registro de Medidas Antropométricas')}</h3>
              <div className="grid grid-cols-3 gap-4 text-[10px]">
                {/* Pliegues */}
                <div>
                  <p className="font-bold text-emerald-700 mb-1">{t('pdf_pliegues', 'PLIEGUES (mm)')}</p>
                  <ul className="text-slate-600 space-y-0.5">
                    {antropo?.pliegueTri ? <li>{t('pdf_tricipital', 'Tricipital')}: <b>{antropo.pliegueTri}</b></li> : null}
                    {antropo?.pliegueSub ? <li>{t('pdf_subescapular', 'Subescapular')}: <b>{antropo.pliegueSub}</b></li> : null}
                    {antropo?.pliegueSupra ? <li>{t('pdf_suprailíaco', 'Suprailíaco')}: <b>{antropo.pliegueSupra}</b></li> : null}
                    {antropo?.pliegueBici ? <li>{t('pdf_bicipital', 'Bicipital')}: <b>{antropo.pliegueBici}</b></li> : null}
                    {antropo?.pliegueSupraespinal ? <li>{t('pdf_supraespinal', 'Supraespinal')}: <b>{antropo.pliegueSupraespinal}</b></li> : null}
                    {antropo?.pliegueAbdominal ? <li>{t('pdf_abdominal', 'Abdominal')}: <b>{antropo.pliegueAbdominal}</b></li> : null}
                    {antropo?.pliegueMuslo ? <li>{t('pdf_muslo', 'Muslo')}: <b>{antropo.pliegueMuslo}</b></li> : null}
                    {antropo?.plieguePantorrilla ? <li>{t('pdf_pantorrilla', 'Pantorrilla')}: <b>{antropo.plieguePantorrilla}</b></li> : null}
                  </ul>
                </div>
                {/* Circunferencias */}
                <div>
                  <p className="font-bold text-blue-700 mb-1">{t('pdf_circunferencias', 'CIRCUNFERENCIAS (cm)')}</p>
                  <ul className="text-slate-600 space-y-0.5">
                    {antropo?.circCintura ? <li>{t('pdf_cintura', 'Cintura')}: <b>{antropo.circCintura}</b></li> : null}
                    {antropo?.circCadera ? <li>{t('pdf_cadera', 'Cadera')}: <b>{antropo.circCadera}</b></li> : null}
                    {antropo?.circBrazo ? <li>{t('pdf_brazo_relajado', 'Brazo Relajado')}: <b>{antropo.circBrazo}</b></li> : null}
                    {antropo?.circBrazoFlex ? <li>{t('pdf_brazo_flex', 'Brazo Flexionado')}: <b>{antropo.circBrazoFlex}</b></li> : null}
                    {antropo?.circPantorrilla ? <li>{t('pdf_pantorrilla', 'Pantorrilla')}: <b>{antropo.circPantorrilla}</b></li> : null}
                  </ul>
                </div>
                {/* Diámetros */}
                <div>
                  <p className="font-bold text-purple-700 mb-1">{t('pdf_diametros', 'DIÁMETROS (cm)')}</p>
                  <ul className="text-slate-600 space-y-0.5">
                    {antropo?.diamMuneca ? <li>{t('pdf_muneca', 'Muñeca')}: <b>{antropo.diamMuneca}</b></li> : null}
                    {antropo?.diamHumero ? <li>{t('pdf_humero', 'Húmero')}: <b>{antropo.diamHumero}</b></li> : null}
                    {antropo?.diamFemur ? <li>{t('pdf_femur', 'Fémur')}: <b>{antropo.diamFemur}</b></li> : null}
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* 3. ALIMENTACIÓN (Elasticidad Total) */}
          {(tieneMenuA || tieneMenuB || tieneNotas) && (
            <section className="h-auto">
              <h2 className="text-[11px] font-black text-white bg-slate-800 px-3 py-1 inline-block uppercase tracking-widest mb-3">{t('pdf_s3_titulo', '3. Guía de Alimentación Diaria')}</h2>
              <div className="space-y-4">
                {tieneMenuA && (
                  <div className="p-6 bg-white border-2 border-emerald-100 rounded-[2.5rem] shadow-sm relative h-auto">
                    <div className="absolute top-0 right-10 p-2 bg-emerald-500 text-white font-black text-[9px] rounded-b-xl uppercase tracking-widest">{t('pdf_opcion_principal', 'Opción Principal')}</div>
                    <div className="text-[12px] leading-relaxed text-slate-800 whitespace-pre-wrap font-medium">{menuText}</div>
                  </div>
                )}
                {tieneMenuB && (
                  <div className="p-6 bg-white border-2 border-teal-100 rounded-[2.5rem] shadow-sm relative h-auto">
                    <div className="absolute top-0 right-10 p-2 bg-teal-500 text-white font-black text-[9px] rounded-b-xl uppercase tracking-widest">{t('pdf_opcion_sugerida', 'Opción Sugerida')}</div>
                    <div className="text-[12px] leading-relaxed text-slate-800 whitespace-pre-wrap font-medium">{menuText2}</div>
                  </div>
                )}
                {tieneNotas && (
                  <div className="p-4 bg-amber-50 rounded-2xl border border-amber-100 h-auto">
                    <p className="text-[9px] font-black text-amber-700 mb-1 uppercase tracking-widest">{t('pdf_notas_especiales', 'Notas Especiales:')}</p>
                    <div className="text-[11px] text-gray-700 whitespace-pre-wrap font-medium italic">{notesText}</div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 4. PLUS: LABORATORIOS Y COMPRAS */}
          {(tieneLabs || tieneSuper) && (
            <section className="h-auto break-inside-avoid">
              <h2 className="text-[11px] font-black text-white bg-slate-800 px-3 py-1 inline-block uppercase tracking-widest mb-3">{t('pdf_s4_titulo', '4. Laboratorios y Complementos')}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tieneLabs && (
                  <div className="p-4 bg-red-50 border border-red-100 rounded-3xl">
                    <p className="font-black text-red-700 mb-2 uppercase text-[9px] flex items-center"><TestTube size={14} className="mr-2" /> {t('pdf_marcadores', 'Marcadores en Sangre')}</p>
                    <div className="grid grid-cols-3 gap-2 mb-3">
                      <div className="bg-white p-2 rounded-xl text-center border border-red-50 shadow-sm"><p className="text-[8px] font-bold text-gray-400 uppercase">{t('pdf_glucosa', 'Glucosa')}</p><p className="text-xs font-black text-red-600">{extras.labs?.glucosa || '--'} <small className="text-[7px]">mg/dL</small></p></div>
                      <div className="bg-white p-2 rounded-xl text-center border border-red-50 shadow-sm"><p className="text-[8px] font-bold text-gray-400 uppercase">{t('pdf_colesterol', 'Colest.')}</p><p className="text-xs font-black text-red-600">{extras.labs?.colesterol || '--'} <small className="text-[7px]">mg/dL</small></p></div>
                      <div className="bg-white p-2 rounded-xl text-center border border-red-50 shadow-sm"><p className="text-[8px] font-bold text-gray-400 uppercase">{t('pdf_trigliceridos', 'Triglic.')}</p><p className="text-xs font-black text-red-600">{extras.labs?.trigliceridos || '--'} <small className="text-[7px]">mg/dL</small></p></div>
                    </div>
                    {extras.labsFeedback && <p className="text-[10px] text-gray-800 font-bold bg-white/50 p-2 rounded-xl italic leading-tight">{extras.labsFeedback}</p>}
                  </div>
                )}
                {tieneSuper && (
                  <div className="bg-slate-50 p-5 rounded-3xl border border-slate-200 h-auto">
                    <p className="font-black text-slate-800 mb-3 uppercase text-[9px] border-b pb-1">{t('pdf_lista_super', 'Lista de Súper Inteligente:')}</p>
                    <div className="text-[10px] text-slate-600 whitespace-pre-wrap leading-tight font-medium">{groceryListText}</div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 5. ENTRENAMIENTO */}
          {tieneRutina && (
            <section className="h-auto">
              <h2 className="text-[11px] font-black text-white bg-slate-800 px-3 py-1 inline-block uppercase tracking-widest mb-3">{t('pdf_s5_titulo', '5. Programación de Entrenamiento')}</h2>
              <div className="p-6 bg-slate-900 text-white rounded-[2rem] border border-slate-800 shadow-xl h-auto">
                <p className="font-black text-emerald-400 mb-3 uppercase text-[9px] flex items-center tracking-widest"><Dumbbell size={14} className="mr-2" /> {t('pdf_plan_sugerido', 'Plan Sugerido:')}</p>
                <div className="text-[11px] leading-relaxed text-slate-300 whitespace-pre-wrap font-mono font-medium">{extras.workoutRoutine}</div>
              </div>
            </section>
          )}

          {/* FIRMA Y PIE DE PÁGINA */}
          <div className="pt-10 text-center border-t border-dashed border-gray-300 break-inside-avoid">
            <div className="flex justify-between items-end">
              <div className="text-left">
                <p className="text-[11px] font-black text-slate-800 uppercase tracking-widest">{professionalName}</p>
                <p className="text-[9px] text-gray-400 font-bold uppercase tracking-tighter">{t('pdf_nutriologo', 'Nutriólogo Clínico')} • {location}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-black text-emerald-600 tracking-tighter">NUTRI HEALTH V2.0 PRO</p>
                <p className="text-[8px] text-gray-300 font-bold uppercase">{t('pdf_expediente_cert', 'Expediente Clínico Certificado')}</p>
              </div>
            </div>
          </div>

        </div>
      </div>
    );
  }

  // Pantalla de bloqueo con NIP: la sesión de Supabase sigue viva, así que al
  // desbloquear se vuelve directo a la app sin pedir correo y contraseña.
  // (Antes aquí había un login interno con un contrato distinto al de
  // LoginNutriHealth: su onComplete reventaba y el botón CONTINUAR no hacía
  // nada hasta recargar la página. Ese era el fallo de reingreso reportado.)
  if (isLocked) {
    return (
      <PantallaBloqueo
        email={usuarioEmail}
        userId={userId}
        onUnlock={() => setIsLocked(false)}
        onUsePassword={() => cerrarSesionReal('login')}
        onSignOut={handleCerrarSesion}
      />
    );
  }

  return (
    <MuroDePago accesoReal={accesoPermitido} correoUsuario={usuarioEmail} infoAcceso={infoAcceso} onReverificar={() => verificarAcceso(usuarioEmail)}>
      <div className={`flex bg-gray-50 font-sans text-gray-900 overflow-hidden ${isFullscreen ? 'fixed inset-0 z-[99999] w-screen h-screen m-0 p-0' : 'h-screen w-full relative'}`}>

        {/* MODAL: CREAR NIP DE BLOQUEO (solo la primera vez en este dispositivo) */}
        {showNipSetup && (
          <div className="fixed inset-0 bg-black/50 z-[10000] flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl animate-in zoom-in-95">
              <div className="text-center mb-4">
                <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-3 text-emerald-600">
                  <Lock className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-gray-900">{t('nip_crea_titulo', 'Crea tu NIP de bloqueo')}</h3>
                <p className="text-xs text-gray-500 mt-2 leading-relaxed">
                  {t('nip_crea_texto', 'Es la primera vez que bloqueas en este dispositivo. Crea un NIP de 4 dígitos: con él desbloquearás la pantalla sin escribir tu correo y contraseña. Se guarda protegido (con hash), nunca en texto plano.')}
                </p>
              </div>
              <form onSubmit={handleCrearNipYBloquear} className="space-y-3">
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={4}
                  placeholder={t('nip_ph', 'NIP de 4 dígitos')}
                  className="w-full p-3 rounded-xl border-2 border-gray-100 bg-gray-50 text-center text-xl tracking-[0.5em] font-black"
                  value={nipNuevo}
                  onChange={e => setNipNuevo(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  autoFocus
                />
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={4}
                  placeholder={t('nip_ph_confirma', 'Confirma tu NIP')}
                  className="w-full p-3 rounded-xl border-2 border-gray-100 bg-gray-50 text-center text-xl tracking-[0.5em] font-black"
                  value={nipConfirmacion}
                  onChange={e => setNipConfirmacion(e.target.value.replace(/\D/g, '').slice(0, 4))}
                />
                {nipSetupError && <p className="text-red-500 text-[10px] font-bold text-center uppercase">{nipSetupError}</p>}
                <button type="submit" className="w-full py-3 bg-emerald-600 text-white font-black rounded-xl hover:bg-emerald-700 transition-all">
                  {t('nip_crear_bloquear', 'CREAR NIP Y BLOQUEAR')}
                </button>
                <button type="button" onClick={() => setShowNipSetup(false)} className="w-full py-2 text-xs font-bold text-gray-400 hover:text-gray-600 transition-colors">
                  {t('ui_cancelar', 'Cancelar')}
                </button>
              </form>
            </div>
          </div>
        )}

        {alertMessage && (
          <div className="fixed inset-0 bg-black/50 z-[999999] flex items-center justify-center p-4">
            <div className="bg-white rounded-xl p-6 max-w-md w-full shadow-2xl animate-in zoom-in-95">
              <div className="flex items-center text-amber-600 mb-4">
                <ShieldQuestion className="w-6 h-6 mr-2" />
                <h3 className="text-lg font-bold text-gray-900">{t('ui_aviso', 'Aviso')}</h3>
              </div>
              <p className="text-gray-700 mb-6 font-medium leading-relaxed">{alertMessage}</p>
              <div className="flex justify-end">
                <button
                  onClick={() => setAlertMessage('')}
                  className="px-5 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-bold transition-colors"
                >
                  {t('ui_entendido', 'Entendido')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SIDEBAR */}
        {/* Ronda 14 (punto 1): la sidebar ENTERA se desplaza como UNA sola
            columna (patrón probado en Nexa): sin cajones internos con tope
            de altura que escondan acciones. «Bloquear» y «Cerrar sesión»
            quedan siempre alcanzables con el scroll único del menú. */}
        <aside className={`bg-emerald-800 text-white w-64 flex flex-col overflow-y-auto transition-transform duration-300 ease-in-out z-20 absolute lg:relative lg:translate-x-0 h-full ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="p-4 text-center border-b border-emerald-700/50 shrink-0">
            <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center mx-auto mb-2 text-emerald-800">
              <Activity className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-bold tracking-wider">NUTRI <span className="text-emerald-300">HEALTH</span></h1>
            <p className="text-emerald-200 text-[10px] mt-1">{t('marca_expediente', 'Expediente Clínico')}</p>
          </div>

          <nav className="px-3 py-4 space-y-1 shrink-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => { setActiveTab(item.id); setIsMobileMenuOpen(false); }}
                  className={`w-full flex items-center px-3 py-2 rounded-lg transition-colors text-sm ${isActive ? 'bg-emerald-700 text-white font-medium shadow-inner' : 'text-emerald-100 hover:bg-emerald-700/50 hover:text-white'}`}
                >
                  <Icon className="w-4 h-4 mr-3" />
                  <span>{t(`nav_${item.id}`, item.label)}</span>
                  {isActive && <ChevronRight className="w-3 h-3 ml-auto" />}
                </button>
              )
            })}
          </nav>

          <div className="p-3 border-t border-emerald-700/50 space-y-2 shrink-0 mt-auto sticky bottom-0 bg-emerald-800 shadow-[0_-8px_16px_-8px_rgba(0,0,0,0.45)]">
            {/* Ronda 15 (punto 3): el pie se rebalancea en dos zonas.
                ZONA DE DIARIO, siempre visible: Guardar Paciente y
                Nuevo Paciente arriba, y Bloquear / Cerrar sesión al
                final. ZONA SECUNDARIA «Más opciones»: un botón siempre
                visible y rotulado que despliega idioma, tema, Ayuda,
                Exportar, PDF, Recetario y Biblioteca — plegada por
                omisión para que lo secundario no compita con lo
                principal. Nada vuelve a esconderse tras un scroll
                interno sin señal: desplegar es un toque deliberado en
                un control etiquetado y la barra sigue siendo UNA sola
                columna (lo ganado en la ronda 14 se conserva).
                Ronda 16 (punto 7): el pie va FIJO al fondo visible de
                la barra (mt-auto + sticky bottom-0, con su propio
                fondo y sombra superior): en pantallas bajas «Bloquear»
                y «Cerrar sesión» quedan SIEMPRE a la vista sin tener
                que desplazar la barra entera, y la navegación se
                desplaza por debajo del pie. La estructura de dos
                zonas no cambia y no nace ningún cajón interno: la
                barra sigue siendo una sola columna con un solo
                desplazamiento. */}
            <button onClick={handleSave} disabled={isSaving} className="w-full flex items-center justify-center px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-400 rounded-lg transition-colors text-sm font-medium">
              {isSaving ? <Loader2 className="w-3 h-3 mr-2 animate-spin" /> : <Save className="w-3 h-3 mr-2" />} {isSaving ? t('ui_guardando', 'Guardando...') : t('btn_guardar_paciente', 'Guardar Paciente')}
            </button>
            <button onClick={() => setShowNewConfirm(true)} className="w-full flex items-center justify-center px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 rounded-lg transition-colors text-sm font-medium">
              <PlusCircle className="w-3 h-3 mr-2" /> {t('ui_nuevo_paciente', 'Nuevo Paciente')}
            </button>
            <button type="button" onClick={() => setShowMasOpciones(v => !v)} aria-expanded={showMasOpciones} className="w-full flex items-center justify-center px-3 py-1.5 bg-emerald-900/40 hover:bg-emerald-900/70 border border-emerald-600/40 rounded-lg transition-colors text-[11px] font-bold text-emerald-100">
              {t('ui_mas_opciones', 'Más opciones')} {showMasOpciones ? <ChevronUp className="w-3.5 h-3.5 ml-1.5" /> : <ChevronDown className="w-3.5 h-3.5 ml-1.5" />}
            </button>
            {showMasOpciones && (
            <div className="space-y-2 animate-in slide-in-from-top-1">
            {/* Ronda 6 (punto 12): acceso rápido a idioma y tema SIN ir
                a Ajustes — los mismos controles de la configuración,
                en el pie del menú lateral. */}
            <div className="flex items-center gap-2">
              <div className="flex flex-1 bg-emerald-900/60 p-1 rounded-lg border border-emerald-600/40" role="group" aria-label={t('aj_idioma', 'Idioma')}>
                <button type="button" onClick={() => { setIdioma('es'); subirAjustesNube({ ...ajustesActuales(), idioma: 'es' }); }} className={`flex-1 py-1 rounded-md text-[11px] font-black transition-all ${idioma === 'es' ? 'bg-white text-emerald-800 shadow' : 'text-emerald-200'}`}>ES</button>
                <button type="button" onClick={() => { setIdioma('en'); subirAjustesNube({ ...ajustesActuales(), idioma: 'en' }); }} className={`flex-1 py-1 rounded-md text-[11px] font-black transition-all ${idioma === 'en' ? 'bg-white text-emerald-800 shadow' : 'text-emerald-200'}`}>EN</button>
              </div>
              <div className="flex flex-1 bg-emerald-900/60 p-1 rounded-lg border border-emerald-600/40" role="group" aria-label={t('aj_tema', 'Tema')}>
                <button type="button" onClick={() => { setTemaOscuro(false); subirAjustesNube({ ...ajustesActuales(), temaOscuro: false }); }} className={`flex-1 py-1 rounded-md text-[11px] font-black transition-all ${!temaOscuro ? 'bg-white text-emerald-800 shadow' : 'text-emerald-200'}`}>{t('aj_tema_claro', 'Claro')}</button>
                <button type="button" onClick={() => { setTemaOscuro(true); subirAjustesNube({ ...ajustesActuales(), temaOscuro: true }); }} className={`flex-1 py-1 rounded-md text-[11px] font-black transition-all flex items-center justify-center gap-1 ${temaOscuro ? 'bg-slate-800 text-white shadow' : 'text-emerald-200'}`}><Moon className="w-3 h-3" /> {t('aj_tema_oscuro', 'Oscuro')}</button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button onClick={() => { setShowHelpModal(true); setHelpView('selection'); setIsMobileMenuOpen(false); }} title={t('titulo_ayuda_guias', 'Ayuda y Guías')} className="flex flex-col items-center justify-center p-2 bg-emerald-800 hover:bg-emerald-700 border border-emerald-600/50 rounded-lg transition-colors text-[10px] font-medium text-emerald-100">
                <ShieldQuestion className="w-4 h-4 mb-1 text-emerald-300" fill="rgba(16, 185, 129, 0.2)" /> {t('ui_ayuda', 'Ayuda')}
              </button>
              <button onClick={() => { setShowExportModal(true); setIsMobileMenuOpen(false); }} title={t('titulo_exportar_registros', 'Exportar registros de pacientes')} className="flex flex-col items-center justify-center p-2 bg-teal-800 hover:bg-teal-700 border border-teal-600/50 rounded-lg transition-colors text-[10px] font-medium text-teal-100">
                <Database className="w-4 h-4 mb-1 text-teal-300" /> {t('ui_exportar', 'Exportar')}
              </button>
              <button onClick={handleDownloadPDF} disabled={isGeneratingPDF} title={t('btn_descargar_pdf', 'Descargar PDF')} className="flex flex-col items-center justify-center p-2 bg-emerald-100 text-emerald-800 hover:bg-emerald-200 disabled:bg-emerald-50 rounded-lg transition-colors text-[10px] font-bold">
                {isGeneratingPDF ? <Loader2 className="w-4 h-4 mb-1 animate-spin" /> : <Download className="w-4 h-4 mb-1" />} PDF
              </button>
            </div>

            {/* Ronda 4 (punto 12): «Mi Recetario» y la Biblioteca tienen
                entrada propia en el menú principal; ya no viven solo
                dentro del cajón de un paciente abierto. */}
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => { if (!hasPlusPlan) { setShowPlusInfo(true); } else { setExpandedTool('recipes'); setIsRightDrawerOpen(true); } setIsMobileMenuOpen(false); }}
                className="flex items-center justify-center px-2 py-1.5 bg-rose-700/80 hover:bg-rose-600 rounded-lg transition-colors text-[11px] font-bold"
                title={t('titulo_mi_recetario', 'Mi Recetario')}
              >
                <Bookmark className="w-3 h-3 mr-1.5" /> {t('btn_recetario', 'Recetario')}
              </button>
              <button
                onClick={() => { setLibType('menus'); setShowLibModal(true); setIsMobileMenuOpen(false); }}
                className="flex items-center justify-center px-2 py-1.5 bg-emerald-700 hover:bg-emerald-600 rounded-lg transition-colors text-[11px] font-bold"
                title={t('titulo_biblioteca', 'Biblioteca de menús y notas')}
              >
                <BookOpen className="w-3 h-3 mr-1.5" /> {t('btn_biblioteca', 'Biblioteca')}
              </button>
              {/* Integración con Google Forms: su pantalla propia (la
                  conexión de la cuenta vive DENTRO de esa pantalla, no
                  a la vista en el menú: regla de «Mi cuenta»). */}
              <button
                onClick={() => { setActiveTab('formularios'); setIsMobileMenuOpen(false); }}
                className="flex items-center justify-center px-2 py-1.5 bg-indigo-700 hover:bg-indigo-600 rounded-lg transition-colors text-[11px] font-bold"
                title={t('gf_titulo', 'Formularios de Google')}
              >
                <ClipboardList className="w-3 h-3 mr-1.5" /> {t('gf_btn', 'Formularios')}
              </button>
            </div>
            </div>
            )}

            <button onClick={handleBloquear} className="w-full flex items-center justify-center px-3 py-1.5 mt-2 bg-amber-50 text-amber-700 hover:bg-amber-100 rounded-lg transition-colors text-[11px] font-bold border border-amber-100">
              <Lock className="w-3 h-3 mr-1.5" /> {t('ui_bloquear', 'Bloquear')}
            </button>
            <button onClick={handleCerrarSesion} className="w-full flex items-center justify-center px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg transition-colors text-[11px] font-bold border border-red-100">
              <LogOut className="w-3 h-3 mr-1.5" /> {t('ui_cerrar_sesion', 'Cerrar sesión')}
            </button>
          </div>
        </aside>

        {isMobileMenuOpen && (
          <div className="fixed inset-0 bg-black/50 z-10 lg:hidden" onClick={() => setIsMobileMenuOpen(false)}></div>
        )}

        {showSaveMessage && (
          <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-50 bg-emerald-100 border border-emerald-400 text-emerald-800 px-6 py-4 rounded-xl shadow-lg flex items-center animate-in fade-in slide-in-from-top-5 max-w-[calc(100vw-2rem)]">
            <CheckCircle className="w-6 h-6 mr-3 text-emerald-600" />
            <span className="font-medium text-lg">{t('toast_guardado', '¡Guardado exitosamente!')}</span>
          </div>
        )}

        {showFullscreenWarning && (
          <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-[99999] bg-blue-100 border border-blue-400 text-blue-800 px-4 py-3 rounded-xl shadow-lg flex items-center animate-in fade-in slide-in-from-top-5 max-w-[min(24rem,calc(100vw-2rem))]">
            <Maximize className="w-6 h-6 mr-3 text-blue-600 shrink-0" />
            <span className="font-medium text-xs">
              <strong>{t('fs_titulo', 'La expansión automática no fue posible.')}</strong><br />
              {t('fs_texto', 'Tu navegador no permitió expandir la pantalla por sí solo. Si la quieres a pantalla completa, actívala desde las opciones de tu navegador.')}
            </span>
          </div>
        )}

        {/* MODAL REAGENDAR CITA (ronda 2, #9): cambio rápido de fecha y
            hora que actualiza la cita en la nube en un solo toque. */}
        {reagendarTarget && (
          <div className="fixed inset-0 bg-black/50 z-[75] flex items-center justify-center animate-in fade-in px-4">
            <div className="bg-white rounded-xl p-5 max-w-sm w-full shadow-xl">
              <h3 className="text-lg font-bold text-gray-800 mb-1">{t('reag_titulo', 'Reagendar cita')}</h3>
              <p className="text-sm text-gray-600 mb-4">
                {t('reag_paciente', 'Paciente:')} <strong>{reagendarTarget.Nombre || reagendarTarget.nombre || t('alt_paciente', 'Paciente')}</strong> · {formatExpedienteId(folioDeRegistro(reagendarTarget))}
              </p>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 mb-1">{t('reag_fecha', 'Nueva fecha')}</label>
                  <input type="date" value={reagFecha} onChange={(e) => setReagFecha(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 mb-1">{t('reag_hora', 'Nueva hora')}</label>
                  <input type="time" value={reagHora} onChange={(e) => setReagHora(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-lg text-sm" />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <button onClick={confirmarReagendar} disabled={isReagendando} className="w-full px-4 py-2.5 bg-purple-600 text-white rounded-lg text-sm font-bold disabled:opacity-60">
                  {isReagendando ? t('reag_guardando', 'Guardando…') : t('reag_guardar', 'Guardar nueva cita')}
                </button>
                <button onClick={() => setReagendarTarget(null)} className="w-full px-4 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-bold">{t('ui_cancelar', 'Cancelar')}</button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL REGISTRAR PAGO (ronda 5, punto 3): cobro directo desde
            la lista de cobranza pendiente, con método y fecha de pago,
            sin abrir el expediente completo. */}
        {pagoTarget && (
          <div className="fixed inset-0 bg-black/50 z-[75] flex items-center justify-center animate-in fade-in px-4">
            <div className="bg-white rounded-xl p-5 max-w-sm w-full shadow-xl">
              <h3 className="text-lg font-bold text-gray-800 mb-1 flex items-center">
                <DollarSign className="w-5 h-5 mr-2 text-green-600" /> {t('pago_titulo', 'Registrar pago')}
              </h3>
              <p className="text-sm text-gray-600 mb-4">
                {t('reag_paciente', 'Paciente:')} <strong>{pagoTarget.Nombre || pagoTarget.nombre || t('alt_paciente', 'Paciente')}</strong> · ${(parseFloat(getRecordFinance(pagoTarget)?.monto) || 0).toFixed(2)} MXN
              </p>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 mb-1">{t('fin_metodo', 'Método')}</label>
                  <select value={pagoMetodo} onChange={(e) => setPagoMetodo(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-lg text-sm">
                    <option value="Efectivo">{t('fin_efectivo', 'Efectivo')}</option>
                    <option value="Transferencia">{t('fin_transferencia', 'Transferencia')}</option>
                    <option value="Tarjeta">{t('fin_tarjeta', 'Tarjeta')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 mb-1">{t('fin_fecha_pago', 'Fecha de pago')}</label>
                  <input type="date" value={pagoFecha} onChange={(e) => setPagoFecha(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-lg text-sm" />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <button onClick={confirmarPago} disabled={isPagando} className="w-full px-4 py-2.5 bg-green-600 text-white rounded-lg text-sm font-bold disabled:opacity-60">
                  {isPagando ? t('reag_guardando', 'Guardando…') : t('pago_confirmar', 'Confirmar pago')}
                </button>
                <button onClick={() => setPagoTarget(null)} className="w-full px-4 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-bold">{t('ui_cancelar', 'Cancelar')}</button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL FINANZAS Y COBRANZA */}
        {showFinanceModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center animate-in fade-in px-4 py-4">
            <div className="bg-white rounded-xl p-5 max-w-sm w-full shadow-xl max-h-[92vh] overflow-y-auto">
              <div className="flex justify-between items-center mb-3 border-b pb-2">
                <h3 className="text-lg font-bold text-gray-800 flex items-center">
                  <DollarSign className="w-5 h-5 mr-2 text-green-600" /> {t('fin_titulo', 'Finanzas y Cobranza')}
                </h3>
                <button onClick={() => setShowFinanceModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-gray-600 mb-4">{t('fin_registra', { defaultValue: 'Registra el pago de esta consulta para {{nombre}}.', nombre: patient.nombre || t('fin_paciente_actual', 'el paciente actual') })}</p>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">{t('fin_monto', 'Monto (MXN)')}</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <span className="text-gray-500 sm:text-sm">$</span>
                    </div>
                    <input
                      type="number"
                      value={extras.finance?.monto || ''}
                      onChange={(e) => handleExtrasChange('finance', { ...extras.finance, monto: e.target.value })}
                      className="w-full pl-7 p-2 border border-gray-300 rounded-lg focus:ring-green-500 text-sm shadow-inner"
                      placeholder="Ej. 600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">{t('fin_metodo', 'Método')}</label>
                    <select
                      value={extras.finance?.metodo || 'Efectivo'}
                      onChange={(e) => handleExtrasChange('finance', { ...extras.finance, metodo: e.target.value })}
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-green-500 text-xs shadow-inner"
                    >
                      <option value="Efectivo">{t('fin_efectivo', 'Efectivo')}</option>
                      <option value="Transferencia">{t('fin_transferencia', 'Transferencia')}</option>
                      <option value="Tarjeta">{t('fin_tarjeta', 'Tarjeta')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">{t('fin_estado', 'Estado')}</label>
                    <select
                      value={extras.finance?.estado || 'Pagado'}
                      onChange={(e) => {
                        const nuevoEstado = e.target.value;
                        // Ronda 5 (punto 2): al pasar a «Pagado», la
                        // fecha de pago nace en HOY (editable abajo).
                        const fin = { ...extras.finance, estado: nuevoEstado };
                        if (nuevoEstado === 'Pagado' && !fin.fechaPago) fin.fechaPago = hoyISO();
                        handleExtrasChange('finance', fin);
                      }}
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-green-500 text-xs shadow-inner"
                    >
                      <option value="Pagado">{t('fin_pagado', 'Pagado')}</option>
                      <option value="Pendiente">{t('fin_pendiente', 'Pendiente')}</option>
                    </select>
                  </div>
                </div>

                {/* Ronda 5 (punto 2): FECHA DE PAGO — el ingreso se
                    atribuye al mes de esta fecha, no al de la consulta.
                    La regla de respaldo (registros viejos sin fecha de
                    pago → fecha de la consulta) se declara aquí mismo. */}
                {(extras.finance?.estado || 'Pagado') === 'Pagado' && (
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">{t('fin_fecha_pago', 'Fecha de pago')}</label>
                    <input
                      type="date"
                      value={extras.finance?.fechaPago || hoyISO()}
                      onChange={(e) => handleExtrasChange('finance', { ...extras.finance, fechaPago: e.target.value })}
                      className="w-full p-2 border border-gray-300 rounded-lg focus:ring-green-500 text-sm shadow-inner"
                    />
                    <p className="text-[11px] text-gray-500 mt-1 leading-snug">{t('fin_fecha_pago_nota', 'El ingreso se cuenta en el mes de esta fecha. En registros anteriores sin fecha de pago se usa la fecha de la consulta.')}</p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">{t('fin_notas', 'Notas / Concepto')}</label>
                  <textarea
                    value={extras.finance?.notas || ''}
                    onChange={(e) => handleExtrasChange('finance', { ...extras.finance, notas: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-green-500 text-xs shadow-inner resize-none h-16"
                    placeholder={t('fin_ph', 'Ej. Pago correspondiente al mes de marzo...')}
                  />
                </div>
              </div>

              <div className="pt-4 border-t mt-4">
                {/* Ronda 2 (N3): este botón GUARDA DE VERDAD — persiste el
                    cobro junto con todo el expediente (antes solo cerraba
                    el modal y el cobro se perdía si no se guardaba el
                    paciente desde otro botón). */}
                <p className="text-[11px] text-gray-500 mb-2">{t('fin_nota', 'Al tocar «Guardar cobro» se guarda el cobro junto con todo el expediente del paciente, en ese momento.')}</p>
                <button
                  onClick={async () => { const ok = await handleSave(); if (ok) setShowFinanceModal(false); }}
                  disabled={isSaving}
                  className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-60 text-sm font-bold flex justify-center items-center shadow-sm transition-colors"
                >
                  {isSaving ? t('reag_guardando', 'Guardando…') : t('ui_guardar_cobro', 'Guardar cobro')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL VALIDACIÓN DE GUARDADO (ronda 2, N1): guardar con datos
            base faltantes exige confirmación explícita; la composición
            sin insumos se guarda como «sin capturar», nunca fabricada. */}
        {showSaveValidation && (
          <div className="fixed inset-0 bg-black/50 z-[80] flex items-center justify-center animate-in fade-in px-4">
            <div className="bg-white rounded-xl p-5 max-w-sm w-full shadow-xl">
              <h3 className="text-lg font-bold text-gray-800 mb-2">{t('val_titulo', 'Faltan datos base')}</h3>
              <p className="text-sm text-gray-600 mb-3">
                {t('val_falta', 'A esta consulta le falta:')} <strong>{[
                  (patient.peso === '' || patient.peso === null || patient.peso === undefined) ? t('val_peso', 'peso') : null,
                  (patient.talla === '' || patient.talla === null || patient.talla === undefined) ? t('val_talla', 'talla') : null,
                  (patient.edad === '' || patient.edad === null || patient.edad === undefined) ? t('val_edad', 'edad') : null,
                  !patient.genero ? t('val_genero', 'género') : null
                ].filter(Boolean).join(', ')}</strong>.
              </p>
              <p className="text-sm text-gray-600 mb-4">
                {t('val_sin1', 'Sin esos datos no se puede calcular la energía')}{!bodyComp.valida ? t('val_sin2', ' ni la composición corporal: ambos quedarán como «sin capturar» en el expediente') : ''}{t('val_sin3', '. Puedes completar los datos o guardar de todos modos.')}
              </p>
              <div className="flex flex-col gap-2">
                <button onClick={irAlCampoFaltante} className="w-full px-4 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-bold">{t('val_completar', 'Completar los datos')}</button>
                <button onClick={async () => { setShowSaveValidation(false); await handleSave(true); }} className="w-full px-4 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-bold">{t('val_guardar_igual', 'Guardar de todos modos')}</button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL BASE DE DATOS DE PLANTILLAS */}
        {showTemplatesModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center animate-in fade-in px-4">
            <div className="bg-white rounded-xl p-5 max-w-lg w-full shadow-xl max-h-[80vh] flex flex-col">
              <div className="flex justify-between items-center mb-3 border-b pb-2 shrink-0">
                <h3 className="text-lg font-bold text-gray-800 flex items-center"><Database className="w-5 h-5 mr-2 text-indigo-600" /> {t('tpl_titulo', 'Base de Datos de Plantillas')}</h3>
                <button onClick={() => setShowTemplatesModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors"><X className="w-5 h-5" /></button>
              </div>

              <div className="mb-4 bg-indigo-50 p-3 rounded-lg border border-indigo-100 shrink-0">
                <label className="block text-xs font-bold text-indigo-800 mb-1">{t('tpl_guardar_cuadro', 'Guardar cuadro y distribución actual')}</label>
                <div className="flex space-x-2">
                  <input
                    type="text"
                    value={newTemplateName}
                    onChange={e => setNewTemplateName(e.target.value)}
                    placeholder={t('tpl_ph', 'Ej. Dieta 1500 kcal Baja en Carbos')}
                    className="flex-1 p-2 border border-indigo-200 rounded text-sm focus:ring-indigo-500 focus:border-indigo-500"
                  />
                  <button
                    onClick={handleSaveTemplate}
                    className="px-3 py-2 bg-indigo-600 text-white rounded text-sm font-bold hover:bg-indigo-700 transition-colors shadow-sm"
                  >
                    {t('ui_guardar', 'Guardar')}
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto pr-1">
                <h4 className="text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">{t('tpl_tus', 'Tus Plantillas Guardadas')}</h4>
                {savedTemplates.length === 0 ? (
                  <div className="text-center py-6 text-gray-400 border border-dashed border-gray-200 rounded-lg">{t('tpl_vacio', 'No tienes plantillas guardadas en este dispositivo.')}</div>
                ) : (
                  <div className="space-y-2">
                    {savedTemplates.map(tpl => (
                      <div key={tpl.id} className="flex justify-between items-center p-3 bg-white border border-gray-200 rounded-lg shadow-sm hover:border-indigo-300 transition-colors">
                        <div className="flex-1 min-w-0 pr-2">
                          <p className="text-sm font-bold text-gray-800 truncate">{tpl.name}</p>
                          <p className="text-[10px] text-gray-500">{tpl.macros.protPercent}% Prot | {tpl.macros.lipPercent}% Lip | {tpl.macros.hcPercent}% HC</p>
                        </div>
                        <div className="flex space-x-1 shrink-0">
                          <button onClick={() => handleLoadTemplate(tpl)} className="px-2 py-1 bg-indigo-100 text-indigo-700 rounded text-xs font-bold hover:bg-indigo-200 transition-colors shadow-sm">{t('tpl_cargar', 'Cargar')}</button>
                          <button onClick={() => handleDeleteTemplate(tpl.id)} className="px-2 py-1 bg-red-50 text-red-600 rounded text-xs hover:bg-red-100 transition-colors"><Trash2 className="w-3 h-3" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t flex justify-end shrink-0">
                <button onClick={() => setShowTemplatesModal(false)} className="px-4 py-1.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium text-sm transition-colors">
                  {t('ui_cerrar', 'Cerrar')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL DE CONFIGURACIÓN */}
        {showSettingsModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center animate-in fade-in px-4">
            <div className="bg-white rounded-xl p-5 max-w-lg w-full shadow-xl max-h-[92vh] overflow-y-auto">
              <div className="flex justify-between items-center mb-3 border-b pb-2">
                <h3 className="text-lg font-bold text-gray-800 flex items-center"><Settings className="w-5 h-5 mr-2 text-emerald-600" /> {t('aj_titulo', 'Configuración del Sistema')}</h3>
                <button onClick={() => setShowSettingsModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <p className="text-xs text-gray-600 mb-4">{t('aj_intro', 'Personaliza tu entorno: tu nombre para los PDF, tu ubicación, tu tema y tu idioma. Tus ajustes se guardan en tu cuenta (y en este dispositivo), así te siguen cuando cambias de celular o computadora.')}</p>

              <div className="space-y-4 mb-4 max-h-[60vh] overflow-y-auto pr-2">

                {/* INTERRUPTOR GLOBAL DE GUÍAS (MODO EXPERTO) */}
                <div className="bg-emerald-50/50 p-4 rounded-xl border border-emerald-100 flex justify-between items-center mb-2">
                  <div>
                    <h4 className="text-sm font-bold text-emerald-800">{t('aj_modo', 'Modo Asistido (Botones de Guía)')}</h4>
                    {/* Ronda 4 (punto 11): el interruptor dice QUÉ aparece
                        y qué desaparece, sin adivinar. */}
                    <p className="text-[10px] text-gray-600 mt-0.5">{t('aj_modo_desc', 'Activado: dentro de cada pestaña ves los botones de guía, los textos de ayuda y los asistentes (IA y plantillas). Desactivado: todo eso desaparece y queda solo el formulario, limpio. Tus datos y tus cálculos no cambian.')}</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={showGuides}
                      onChange={() => {
                        const newValue = !showGuides;
                        setShowGuides(newValue);
                        localStorage.setItem('nutri_show_guides', newValue);
                        subirAjustesNube({ ...ajustesActuales(), showGuides: newValue });
                      }}
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-emerald-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                {/* TEMA E IDIOMA (ronda 4, punto 9): se aplican al momento
                    y quedan guardados en la cuenta. */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">{t('aj_tema', 'Tema')}</label>
                    <div className="flex bg-gray-100 p-1 rounded-lg shadow-inner">
                      <button type="button" onClick={() => { setTemaOscuro(false); subirAjustesNube({ ...ajustesActuales(), temaOscuro: false }); }} className={`flex-1 py-1.5 rounded-md text-[11px] font-black transition-all ${!temaOscuro ? 'bg-white text-emerald-700 shadow' : 'text-gray-500'}`}>{t('aj_tema_claro', 'Claro')}</button>
                      <button type="button" onClick={() => { setTemaOscuro(true); subirAjustesNube({ ...ajustesActuales(), temaOscuro: true }); }} className={`flex-1 py-1.5 rounded-md text-[11px] font-black transition-all flex items-center justify-center gap-1 ${temaOscuro ? 'bg-slate-800 text-white shadow' : 'text-gray-500'}`}><Moon className="w-3 h-3" /> {t('aj_tema_oscuro', 'Oscuro')}</button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">{t('aj_idioma', 'Idioma')}</label>
                    <select value={idioma} onChange={(e) => { setIdioma(e.target.value); subirAjustesNube({ ...ajustesActuales(), idioma: e.target.value }); }} className="w-full p-2 border border-gray-300 rounded-lg focus:ring-emerald-500 text-sm shadow-inner bg-white">
                      <option value="es">Español</option>
                      <option value="en">English</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">{t('aj_nombre', 'Nombre del Profesional (Para el PDF)')}</label>
                  <input type="text" value={tempProfessionalName} onChange={(e) => setTempProfessionalName(e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg focus:ring-emerald-500 text-sm shadow-inner uppercase" placeholder="Ej.  EL NUTRIOLOGO" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center">
                    <MapPin className="w-3 h-3 mr-1 text-emerald-600" />
                    {t('aj_ubicacion', 'Ubicación (Contexto IA para ingredientes y moneda)')}
                  </label>
                  <input
                    type="text"
                    list="locations-list"
                    value={tempLocation}
                    onChange={(e) => setTempLocation(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-lg focus:ring-emerald-500 text-sm shadow-inner"
                    placeholder={t('aj_ph_ubicacion', 'Ej. Zapopan, Jalisco, México')}
                  />
                  <datalist id="locations-list">
                    <option value="Guadalajara, Jalisco, México" />
                    <option value="Ciudad de México, CDMX, México" />
                    <option value="Monterrey, Nuevo León, México" />
                    <option value="Tijuana, Baja California, México" />
                    <option value="Querétaro, Querétaro, México" />
                    <option value="Mérida, Yucatán, México" />
                    <option value="Bogotá, Colombia" />
                    <option value="Buenos Aires, Argentina" />
                    <option value="Santiago, Chile" />
                    <option value="Lima, Perú" />
                    <option value="Madrid, España" />
                  </datalist>
                  <p className="text-[10px] text-gray-500 mt-1">{t('aj_ubicacion_nota', 'Puedes escribir la ciudad, estado o país libremente, o seleccionar de la lista.')}</p>
                </div>
                {/* Ronda 4 (punto 10): la sección «Avanzado» con los
                    enlaces heredados de Google Sheets/Apps Script SALIÓ
                    de Ajustes: era superficie de una etapa anterior y
                    sembraba dudas sobre dónde viven los datos (viven en
                    la cuenta). El único enlace que queda es el del
                    formulario de pre-consulta, que sí usa el cliente. */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">{t('aj_url', 'URL Formulario Pre-Consulta (Ej. Google Forms)')}</label>
                  <input type="text" value={tempOnboardingUrl} onChange={(e) => setTempOnboardingUrl(e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg focus:ring-emerald-500 text-sm shadow-inner" placeholder="https://forms.gle/..." />
                  <p className="text-[10px] text-gray-500 mt-1">{t('aj_url_nota', 'Es el formulario que le compartes a tu paciente antes de su primera consulta. Opcional.')}</p>
                </div>
              </div>

              <div className="flex space-x-2 justify-end pt-3 border-t">
                <button onClick={() => setShowSettingsModal(false)} className="px-3 py-1.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium">{t('aj_cancelar', 'Cancelar')}</button>
                <button onClick={saveSettings} className="px-4 py-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-sm font-medium flex items-center"><Save className="w-4 h-4 mr-2" /> {t('aj_guardar', 'Guardar')}</button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: HERRAMIENTA DEL PLAN PLUS (ronda 3, #4) — el candado ya
            no responde un «Requiere Plan Plus.» seco: dice qué desbloquea
            el Plus y lleva directo a la comparativa de planes. */}
        {showPlusInfo && (
          <div className="fixed inset-0 bg-black/50 z-[90] flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
              <div className="p-5 border-b border-gray-100 flex justify-between items-start shrink-0">
                <div>
                  <h3 className="font-black text-lg text-gray-800 flex items-center gap-2">
                    <Lock className="w-5 h-5 text-amber-500" /> {t('plus_titulo', 'Herramienta del Plan Plus')}
                  </h3>
                  <p className="text-xs text-gray-500 font-medium mt-1">
                    {t('plus_texto', 'Esta herramienta es exclusiva del Plan Plus. Esto es lo que desbloqueas con el Plus:')}
                  </p>
                </div>
                <button onClick={() => setShowPlusInfo(false)} className="p-2 hover:bg-gray-100 rounded-full shrink-0"><X className="w-5 h-5 text-gray-400" /></button>
              </div>
              <div className="p-5 overflow-y-auto">
                <ul className="space-y-1.5 mb-5">
                  {INCLUYE_PLUS_MURO.filter(item => item !== 'incp_todo').map(item => (
                    <li key={item} className="flex items-start gap-1.5 text-xs font-medium text-gray-600"><Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" /> {t(item)}</li>
                  ))}
                </ul>
                <button
                  onClick={() => { setShowPlusInfo(false); setShowPlanesModal(true); }}
                  className="w-full text-center bg-emerald-600 text-white py-2.5 rounded-xl font-black text-sm hover:bg-emerald-700 transition shadow"
                >
                  {t('plus_ver_comparativa', 'Ver comparativa de planes')}
                </button>
                <button
                  onClick={() => setShowPlusInfo(false)}
                  className="w-full text-center py-2.5 mt-1 text-xs font-bold text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {t('plus_ahora_no', 'Ahora no')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: PLANES (arreglo #5) — comparativa clara sin salir de la app */}
        {showPlanesModal && (
          <div className="fixed inset-0 bg-black/50 z-[85] flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
              <div className="p-5 border-b border-gray-100 flex justify-between items-center shrink-0">
                <div>
                  <h3 className="font-black text-lg text-gray-800">{t('planes_titulo', 'Planes de Nutri Health')}</h3>
                  <p className="text-xs text-gray-500 font-medium">
                    {infoAcceso?.tipo === 'trial'
                      ? t('planes_trial', { defaultValue: 'Estás en tu prueba gratuita: te quedan {{dias}} días. Tu prueba incluye el plan Estándar; las herramientas Plus se activan al contratar el plan Plus. Elige tu plan cuando quieras; al pagar, tu acceso se activa solo.', dias: diasTrialRestantes })
                      : t('planes_elige', 'Elige el plan que le queda a tu consulta. Al pagar, tu acceso se activa solo, sin refrescar.')}
                  </p>
                </div>
                <button onClick={() => setShowPlanesModal(false)} className="p-2 hover:bg-gray-100 rounded-full shrink-0"><X className="w-5 h-5 text-gray-400" /></button>
              </div>
              <div className="p-5 overflow-y-auto">
                {esContextoPlay ? (
                  <p className="text-gray-600 text-sm font-medium leading-relaxed bg-gray-50 border border-gray-200 rounded-2xl p-4">{t('aviso_play', 'En la aplicación las suscripciones estarán disponibles muy pronto. Gracias por tu paciencia.')}</p>
                ) : (
                  <ComparativaPlanes correoUsuario={usuarioEmail} esContextoPlay={esContextoPlay} />
                )}
              </div>
            </div>
          </div>
        )}

        {/* MODAL EXPORTAR REGISTROS DE PACIENTES (BD) */}
        {showExportModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center animate-in fade-in px-4">
            <div className="bg-white rounded-xl p-5 max-w-sm w-full shadow-xl">
              <h3 className="text-lg font-bold text-gray-800 mb-2 flex items-center">
                <Database className="w-5 h-5 mr-2 text-teal-600" /> Exportar registros
              </h3>
              {historialListo ? (
                <>
                  <p className="text-sm text-gray-600 mb-5">
                    {t('exp_intro_1', 'Se descargarán')} <strong>{t('exp_intro_2', 'todos los registros de pacientes de tu cuenta')}</strong> {t('exp_intro_3', { defaultValue: '({{n}} {{registro}}). El archivo se genera en tu dispositivo; no se envía a ningún servicio externo. Elige el formato:', n: historyData.filter(r => !esRegistroPractica(r)).length, registro: historyData.filter(r => !esRegistroPractica(r)).length === 1 ? t('exp_registro', 'registro') : t('exp_registros', 'registros') })}
                  </p>
                  {regSync.pendientes > 0 && (
                    // Modo offline: los registros aún sin subir SÍ vienen
                    // en el archivo (ya están en la lista, con su folio
                    // provisional); el aviso lo dice sin rodeos.
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 mb-5 -mt-3">
                      {t('exp_pendientes', { defaultValue: '{{n}} {{registroTxt}} solo en este dispositivo (aún sin subir a tu nube): sí vienen incluidos en el archivo, con su folio provisional.', n: regSync.pendientes, registroTxt: regSync.pendientes === 1 ? t('exp_reg_guardado', 'registro está guardado') : t('exp_regs_guardados', 'registros están guardados') })}
                    </p>
                  )}
                </>
              ) : historialOffline ? (
                // Modo offline sin descarga completa en esta sesión: la
                // exportación sigue bloqueada (N4) pero el motivo que se
                // dice es el verdadero: no hay conexión, no «descargando».
                <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 mb-5 flex items-start gap-2">
                  <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{t('exp_offline', 'Estás sin conexión y tu historial completo aún no se descarga en esta sesión: la exportación se habilita cuando vuelva tu conexión y la sincronización termine, para que el archivo no salga incompleto.')}</span>
                </p>
              ) : historialError ? (
                // Ronda 3 (hallazgo 1): si la descarga FALLÓ (no es que
                // siga en curso), el modal lo dice tal cual y la
                // exportación sigue bloqueada hasta que Reintentar la
                // complete, para que el archivo no salga incompleto.
                <p className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl p-3 mb-5 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{t('exp_error', 'No se pudo descargar tu historial. Revisa tu conexión y toca «Reintentar» en el Historial: la exportación se habilita cuando la descarga se complete, para que el archivo no salga incompleto.')}</span>
                </p>
              ) : (
                <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 mb-5 flex items-start gap-2">
                  {/* Ronda 5 (punto 7): progreso VISIBLE «X de Y» con el
                      total real de la cuenta; sin total (sin conexión),
                      el texto general de espera de siempre. */}
                  <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin" />
                  <span>{(totalRegistrosNube && totalRegistrosNube > historyData.length)
                    ? t('exp_progreso', { defaultValue: 'Descargando tu historial: {{x}} de {{y}} {{registro}}… La exportación se habilita cuando la descarga termine, para que el archivo no salga incompleto.', x: historyData.length, y: totalRegistrosNube, registro: totalRegistrosNube === 1 ? t('exp_registro', 'registro') : t('exp_registros', 'registros') })
                    : t('exp_descargando', { defaultValue: 'Tu historial todavía se está descargando de la nube (por ahora se ven {{n}} {{registro}} de la caché de este dispositivo). La exportación se habilita cuando la sincronización termine, para que el archivo no salga incompleto.', n: historyData.length, registro: historyData.length === 1 ? t('exp_registro', 'registro') : t('exp_registros', 'registros') })}</span>
                </p>
              )}
              <div className="flex flex-col space-y-2">
                <button
                  onClick={() => handleExportarPacientes('xlsx')}
                  disabled={isExporting || historyData.length === 0 || !historialListo}
                  className="w-full px-3 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:bg-emerald-300 text-sm font-bold flex items-center justify-center shadow-sm transition-colors"
                >
                  {isExporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileSpreadsheet className="w-4 h-4 mr-2" />} {t('exp_xlsx', 'Hoja de cálculo')}
                </button>
                <button
                  onClick={() => handleExportarPacientes('xml')}
                  disabled={isExporting || historyData.length === 0 || !historialListo}
                  className="w-full px-3 py-3 bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:bg-teal-300 text-sm font-bold flex items-center justify-center shadow-sm transition-colors"
                >
                  {isExporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileCode className="w-4 h-4 mr-2" />} {t('exp_xml', 'Archivo XML completo (con fotos)')}
                </button>
                <button
                  onClick={() => handleExportarPacientes('xml-ligero')}
                  disabled={isExporting || historyData.length === 0 || !historialListo}
                  className="w-full px-3 py-3 bg-teal-100 text-teal-900 rounded-lg hover:bg-teal-200 disabled:bg-teal-50 text-sm font-bold flex items-center justify-center shadow-sm transition-colors border border-teal-300"
                >
                  {isExporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileCode className="w-4 h-4 mr-2" />} {t('exp_xml_ligero', 'Archivo XML ligero (sin fotos)')}
                </button>
                {historyData.length === 0 && (
                  <p className="text-xs text-gray-400 text-center">{t('exp_vacio', 'Todavía no tienes registros para exportar.')}</p>
                )}
                <button onClick={() => setShowExportModal(false)} className="w-full px-3 py-2 text-gray-500 hover:text-gray-700 text-sm font-medium transition-colors mt-1">
                  {t('ui_cancelar', 'Cancelar')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL DE HISTORIAL: EXPEDIENTE ÚNICO E HISTORIAL CRONOLÓGICO */}
        {showHistoryModal && (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center animate-in fade-in px-2 sm:px-4 backdrop-blur-sm">
            <div className="bg-white rounded-3xl p-4 max-w-5xl w-full shadow-2xl max-h-[95vh] flex flex-col border border-gray-100">

              {/* CABECERA: Título y botón de actualización */}
              <div className="flex justify-between items-center mb-3 border-b pb-3 shrink-0">
                <h3 className="text-xl font-black text-gray-800 flex items-center">
                  <div className="w-10 h-10 bg-emerald-100 rounded-2xl flex items-center justify-center mr-3">
                    <UserSearch className="w-6 h-6 text-emerald-600" />
                  </div>
                  <div>
                    {t('hist_titulo', 'Historial de Pacientes')}
                    <span className="block text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-0.5">{t('hist_sub', 'Expediente Clínico Digital')}</span>
                  </div>
                  <button
                    onClick={() => fetchHistory(false)}
                    className="ml-5 px-3 py-1.5 bg-emerald-50 text-emerald-600 rounded-xl text-[10px] font-black hover:bg-emerald-100 flex items-center border border-emerald-100 transition-all"
                  >
                    {isLoadingHistory ? <Loader2 className="w-3 h-3 mr-2 animate-spin" /> : <RefreshCw className="w-3 h-3 mr-2" />}
                    {t('hist_actualizar', 'ACTUALIZAR')}
                  </button>
                  {/* Ronda 8 (punto 3): entrada al PACIENTE DE PRÁCTICA —
                      si ya existe uno guardado, el botón lo ABRE. */}
                  <button
                    onClick={crearPacientePractica}
                    className="ml-2 px-3 py-1.5 bg-amber-50 text-amber-700 rounded-xl text-[10px] font-black hover:bg-amber-100 flex items-center border border-amber-200 transition-all"
                  >
                    <FlaskConical className="w-3 h-3 mr-2" />
                    {historyData.some(esRegistroPractica) ? t('practica_abrir', 'ABRIR PRÁCTICA') : t('practica_btn', 'PACIENTE DE PRÁCTICA')}
                  </button>
                </h3>
                <button onClick={() => setShowHistoryModal(false)} className="text-gray-400 hover:text-red-500 transition-colors p-2">
                  <X className="w-6 h-6" />
                </button>
              </div>

              {/* DASHBOARD: Estadísticas rápidas del nutriólogo */}
              <BusinessDashboard historyData={historyData} historialParcial={!historialListo} />

              {/* COBRANZA PENDIENTE (ronda 4, punto 2): quién debe y
                  cuánto, reunido en un solo lugar. Tocar un renglón
                  abre ese expediente. */}
              {(() => {
                const pendientesCobro = cobrosPendientesDe(historyData);
                if (pendientesCobro.length === 0) return null;
                const totalPorCobrar = pendientesCobro.reduce((acc, x) => acc + (parseFloat(x.finance.monto) || 0), 0);
                return (
                  <div className="mb-4 bg-orange-50 border border-orange-200 rounded-2xl p-3 shrink-0">
                    <button
                      onClick={() => { setCobranzaAbierta(v => !v); if (!historialListo) cargarHistorialCompleto(true); }}
                      className="w-full flex items-center justify-between gap-2"
                    >
                      <span className="text-[10px] font-black uppercase tracking-widest text-orange-700 flex items-center text-left">
                        <Wallet className="w-3.5 h-3.5 mr-1.5 shrink-0" /> {t('cob_titulo', { defaultValue: 'Cobranza pendiente · {{n}} {{cobro}} · ${{total}} MXN por cobrar', n: pendientesCobro.length, cobro: pendientesCobro.length === 1 ? t('cob_cobro', 'cobro') : t('cob_cobros', 'cobros'), total: totalPorCobrar.toFixed(2) })}
                      </span>
                      {cobranzaAbierta ? <ChevronUp className="w-4 h-4 text-orange-500 shrink-0" /> : <ChevronDown className="w-4 h-4 text-orange-500 shrink-0" />}
                    </button>
                    {!historialListo && (
                      <p className="text-[10px] text-orange-600 font-bold mt-1">{t('cob_completa', 'Se completa cuando termine de descargarse todo tu historial.')}</p>
                    )}
                    {cobranzaAbierta && (
                      <div className="flex flex-col gap-1.5 mt-2">
                        {pendientesCobro.map((x, i) => (
                          <div
                            key={i}
                            className="flex items-center gap-2 bg-white rounded-xl px-3 py-2 border border-orange-100 hover:border-orange-300 transition-colors"
                          >
                            <button
                              onClick={() => { setShowHistoryModal(false); solicitarCargaPaciente(x.registro, false); }}
                              className="flex-1 flex items-center justify-between gap-2 text-left min-w-0"
                            >
                              <span className="text-xs font-bold text-gray-700">
                                {x.registro.nombre || x.registro.Nombre || t('alt_paciente', 'Paciente')}
                                <span className="text-gray-400 font-medium"> · {formatoFechaLegible(x.registro.fechaISO || x.registro.fecha || x.registro.Fecha, x.registro.creadoEn || x.registro.dbCreatedAt || x.registro.created_at)}</span>
                                {x.finance.notas ? <span className="block text-[10px] text-gray-400 font-medium">{x.finance.notas}</span> : null}
                              </span>
                              <span className="text-xs font-black text-orange-600 shrink-0">${(parseFloat(x.finance.monto) || 0).toFixed(2)}</span>
                            </button>
                            {/* Ronda 5 (punto 3): cobrar AQUÍ, sin abrir
                                el expediente: abre la confirmación de
                                pago con método y fecha de pago. */}
                            <button
                              onClick={() => marcarPagado(x.registro)}
                              className="px-3 py-1.5 bg-green-600 text-white rounded-lg text-[11px] font-black hover:bg-green-700 transition-colors shrink-0"
                            >
                              {t('cob_marcar_pagado', 'Marcar pagado')}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Modo offline: la descarga falló PERO hay copia válida
                  en pantalla (caché de este dispositivo o la última
                  descarga buena): el aviso es «copia local», no error. */}
              {historialOffline && !historialError && (
                <div className="mb-4 bg-amber-50 border border-amber-200 rounded-2xl p-3 shrink-0 flex flex-col sm:flex-row sm:items-center gap-3">
                  <p className="text-xs font-bold text-amber-800 flex-1 flex items-start gap-2">
                    <WifiOff className="w-4 h-4 shrink-0" />
                    <span>{t('aviso_copia_local', 'Sin conexión: estás viendo tu copia local de este dispositivo. Los registros que guardes se subirán solos cuando vuelva tu conexión.')}</span>
                  </p>
                  <button
                    onClick={() => fetchHistory(false)}
                    disabled={isLoadingHistory}
                    className="px-4 py-2 bg-amber-500 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-amber-600 disabled:opacity-60 flex items-center justify-center gap-2 shrink-0"
                  >
                    {isLoadingHistory ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} {t('ui_reintentar', 'Reintentar')}
                  </button>
                </div>
              )}

              {/* Ronda 3 (hallazgo 1): aviso persistente cuando la última
                  descarga del historial falló. La lista NO se vació: lo
                  que se ve es la última copia buena (nube o caché de
                  este dispositivo) y los datos siguen en la cuenta. */}
              {historialError && (
                <div className="mb-4 bg-red-50 border border-red-200 rounded-2xl p-3 shrink-0 flex flex-col sm:flex-row sm:items-center gap-3">
                  <p className="text-xs font-bold text-red-800 flex-1 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{t('aviso_error_hist', 'No se pudo descargar tu historial. Revisa tu conexión. Lo que ves es tu última copia guardada; tus pacientes siguen seguros en tu cuenta.')}</span>
                  </p>
                  <button
                    onClick={() => fetchHistory(false)}
                    disabled={isLoadingHistory}
                    className="px-4 py-2 bg-red-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-red-700 disabled:opacity-60 flex items-center justify-center gap-2 shrink-0"
                  >
                    {isLoadingHistory ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} {t('ui_reintentar', 'Reintentar')}
                  </button>
                </div>
              )}

              {/* Crecimiento: ventana reciente — mientras el historial
                  completo no baja, se avisa y se puede forzar la carga. */}
              {hayMasHistorial && (
                <div className="mb-4 bg-sky-50 border border-sky-200 rounded-2xl p-3 shrink-0 flex flex-col sm:flex-row sm:items-center gap-3">
                  <p className="text-xs font-bold text-sky-800 flex-1">
                    {t('hist_ventana', { defaultValue: 'Estás viendo tus {{n}} registros más recientes. El resto de tu historial se está cargando en segundo plano.', n: LIMITE_VENTANA_HISTORIAL })}
                  </p>
                  <button
                    onClick={() => cargarHistorialCompleto(false)}
                    disabled={isLoadingHistory}
                    className="px-4 py-2 bg-sky-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-sky-700 disabled:opacity-60 flex items-center justify-center gap-2 shrink-0"
                  >
                    {isLoadingHistory ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} {t('hist_cargar_todo', 'Cargar todo el historial')}
                  </button>
                </div>
              )}

              {/* CITAS DE HOY (arreglo #9): visibles para todos los planes */}
              {citasDeHoy.length > 0 && (
                <div className="mb-4 bg-purple-50 border border-purple-100 rounded-2xl p-3 shrink-0">
                  <p className="text-[10px] font-black uppercase tracking-widest text-purple-700 mb-2 flex items-center">
                    <CalendarDays className="w-3.5 h-3.5 mr-1.5" /> {t('hist_citas_hoy', 'Citas de hoy ·')} {formatoFechaLegible(hoyISOValor)}
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {citasDeHoy.map((c, i) => (
                      <div key={i} className="flex items-center justify-between bg-white rounded-xl px-3 py-2 border border-purple-100">
                        <span className="text-xs font-bold text-gray-700">
                          {c.registro.nombre || c.registro.Nombre || 'Paciente'}
                          <span className="text-purple-600 font-black ml-2">{c.extras.agendaTime || t('hist_sin_hora', 'Sin hora')}</span>
                        </span>
                        <button
                          onClick={() => reagendarPaciente(c.registro)}
                          className="px-3 py-1.5 bg-purple-600 text-white rounded-lg text-[10px] font-black uppercase hover:bg-purple-700 transition-colors"
                        >
                          {t('reagendar_btn', 'Reagendar')}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* BARRA DE HERRAMIENTAS: Buscador y Filtros de Vista */}
              <div className="flex flex-col md:flex-row gap-3 mb-4 shrink-0">
                <div className="relative flex-1">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Search className="w-4 h-4 text-emerald-500" />
                  </div>
                  <input
                    type="text"
                    value={historySearchTerm}
                    onChange={(e) => setHistorySearchTerm(e.target.value)}
                    placeholder={t('ph_buscar_hist', 'Buscar por nombre, fecha, folio o teléfono...')}
                    className="w-full pl-11 pr-4 py-2.5 border-2 border-gray-100 rounded-2xl focus:border-emerald-500 focus:ring-0 text-sm shadow-sm transition-all font-medium"
                  />
                </div>

                <div className="flex bg-gray-100 p-1.5 rounded-2xl w-full md:w-auto shrink-0 shadow-inner">
                  <button
                    onClick={() => setHistoryViewMode('pacientes')}
                    className={`flex-1 md:px-6 py-2 text-[10px] font-black rounded-xl transition-all flex items-center justify-center uppercase tracking-widest ${historyViewMode === 'pacientes' ? 'bg-white text-emerald-700 shadow-md' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    <User className="w-3.5 h-3.5 mr-2" /> {t('hist_por_paciente', 'Por paciente')}
                  </button>
                  <button
                    onClick={() => setHistoryViewMode('historial')}
                    className={`flex-1 md:px-6 py-2 text-[10px] font-black rounded-xl transition-all flex items-center justify-center uppercase tracking-widest ${historyViewMode === 'historial' ? 'bg-white text-emerald-700 shadow-md' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    <CalendarDays className="w-3.5 h-3.5 mr-2" /> {t('hist_todos', 'Todos los registros')}
                  </button>
                </div>
              </div>

              {/* Ronda 4 (punto 7): mientras la búsqueda alcanza el
                  historial completo (aún descargándose), se avisa. */}
              {(historySearchTerm || '').trim() !== '' && !historialListo && (
                <p className="mb-3 text-[11px] font-bold text-sky-700 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2 shrink-0 flex items-start gap-2">
                  <Search className="w-3.5 h-3.5 shrink-0 mt-px" />
                  <span>{t('hist_buscando', 'Buscando en todo tu historial… el resto de tus registros se está descargando y los resultados se completan solos.')}</span>
                </p>
              )}

              {/* LISTADO DE PACIENTES */}
              <div className="flex-1 overflow-y-auto bg-gray-50/50 border-2 border-gray-100 rounded-3xl p-3 sm:p-4">
                {isLoadingHistory ? (
                  <div className="flex flex-col items-center justify-center h-64 text-gray-400">
                    <Loader2 className="w-10 h-10 animate-spin mb-4 text-emerald-500" />
                    <p className="text-xs font-black uppercase tracking-widest">{t('hist_sincronizando', 'Sincronizando nube privada...')}</p>
                  </div>
                ) : historyData.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(() => {
                      let itemsFinales = [];
                      if (historyViewMode === 'pacientes') {
                        // Expediente único por uid (arreglo #6): los registros
                        // con uid propio se agrupan por uid; los anteriores
                        // sin uid siguen agrupados por nombre normalizado.
                        const mapUnicos = new Map();
                        historyData.forEach(p => {
                          const clave = p.pacienteUid || p.paciente_uid || (p.nombre || p.Nombre || t('sin_nombre', 'Sin Nombre')).trim().toLowerCase();
                          if (!mapUnicos.has(clave)) mapUnicos.set(clave, p);
                        });
                        itemsFinales = Array.from(mapUnicos.values());
                      } else {
                        itemsFinales = historyData;
                      }

                      return itemsFinales
                        .filter(h => {
                          // Ronda 4 (punto 7): también se busca por
                          // TELÉFONO (vive en los extras del registro) y
                          // por folio, no solo nombre/fecha/ID.
                          const tel = getRecordExtras(h)?.phone || h.telefono || '';
                          const str = `${h.nombre || ''} ${h.fecha || ''} ${h.registro_id || ''} ${h.ID || ''} ${folioDeRegistro(h) || ''} ${tel}`.toLowerCase();
                          return str.includes(historySearchTerm.toLowerCase());
                        })
                        .map((paciente, idx) => {
                          const nombreP = paciente.nombre || paciente.Nombre || t('sin_nombre', 'Sin Nombre');
                          const fechaP = formatoFechaLegible(paciente.fechaISO || paciente.fecha || paciente.Fecha, paciente.creadoEn || paciente.dbCreatedAt || paciente.created_at);

                          return (
                            <div key={idx} className="bg-white p-4 rounded-3xl shadow-sm border border-gray-100 hover:border-emerald-400 transition-all group flex flex-col">
                              <div className="flex justify-between items-start mb-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 font-black text-lg shadow-inner">
                                    {nombreP.charAt(0).toUpperCase()}
                                  </div>
                                  <div>
                                    <h4 className="font-black text-gray-800 text-sm leading-tight line-clamp-1">{nombreP}</h4>
                                    <p className="text-[10px] text-gray-400 font-bold uppercase flex items-center mt-1">
                                      <Activity className="w-3 h-3 mr-1" /> {fechaP}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex flex-col items-end gap-1">
                                  <span className="text-[9px] bg-gray-100 px-2 py-1 rounded-lg font-mono font-bold text-gray-500 border border-gray-200">
                                    {formatExpedienteId(folioDeRegistro(paciente))}
                                  </span>
                                  <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-lg">
                                    {paciente.peso || paciente.Peso || "-"} KG
                                  </span>
                                  {paciente._pendienteSubida && (
                                    <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-lg font-black border border-amber-200 inline-flex items-center gap-1">
                                      <Clock className="w-3 h-3" />{t('hist_pendiente_subir', 'Pendiente de subir')}
                                    </span>
                                  )}
                                  {/* Ronda 8 (punto 3): el registro de
                                      PRÁCTICA se distingue a primera vista. */}
                                  {esRegistroPractica(paciente) && (
                                    <span className="text-[10px] bg-amber-400 text-amber-950 px-2 py-0.5 rounded-lg font-black border border-amber-500 inline-flex items-center gap-1">
                                      <FlaskConical className="w-3 h-3" />{t('practica_insignia', 'PRÁCTICA')}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <p className="text-[11px] text-gray-500 line-clamp-2 italic mb-5">
                                <span className="font-bold text-gray-700 not-italic uppercase text-[10px] mr-1">{t('hist_motivo', 'Motivo:')}</span>
                                {paciente.motivoConsulta || paciente.Motivo || t('hist_seguimiento', 'Consulta de seguimiento')}
                              </p>

                              <div className="mt-auto pt-4 border-t border-gray-50 flex gap-2 items-stretch">
                                <button
                                  onClick={() => solicitarCargaPaciente(paciente, false)}
                                  className="flex-1 py-2.5 bg-gray-50 text-gray-600 border border-gray-200 rounded-xl text-[10px] font-black hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 transition-all flex items-center justify-center gap-2 uppercase"
                                >
                                  <Edit className="w-3 h-3" /> {t('hist_revisar', 'Revisar')}
                                </button>
                                <button
                                  onClick={() => solicitarCargaPaciente(paciente, true)}
                                  className="flex-1 py-2.5 bg-emerald-600 text-white rounded-xl text-[10px] font-black hover:bg-emerald-700 shadow-md shadow-emerald-100 transition-all flex items-center justify-center gap-2 uppercase"
                                >
                                  <PlusCircle className="w-3 h-3" /> {t('hist_nueva_cita', 'Nueva Cita')}
                                </button>
                                <button
                                  onClick={() => reagendarPaciente(paciente)}
                                  className="flex-1 py-2.5 bg-purple-600 text-white rounded-xl text-[10px] font-black hover:bg-purple-700 shadow-md shadow-purple-100 transition-all flex items-center justify-center gap-2 uppercase"
                                >
                                  <CalendarDays className="w-3 h-3" /> {t('reagendar_btn', 'Reagendar')}
                                </button>
                                {/* Arreglo #15: la papelera va separada de los
                                    botones de acción, con su propia zona. */}
                                <div className="flex items-center pl-2 ml-1 border-l border-gray-200">
                                  <button
                                    onClick={() => { setPatientToDelete(paciente); setShowDeleteConfirm(true); }}
                                    title={t('titulo_eliminar_registro', 'Eliminar registro')}
                                    className="p-2.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        });
                    })()}
                  </div>
                ) : historialError ? (
                  // Ronda 3 (hallazgo 1): con la descarga fallida NO se
                  // muestra el estado «vacío / primera consulta» (sería
                  // mentira): se muestra el error con su Reintentar.
                  <div className="flex flex-col items-center justify-center h-64 text-center">
                    <WifiOff className="w-12 h-12 text-red-300 mb-4" />
                    <h4 className="text-gray-800 font-black uppercase tracking-widest text-sm">{t('hist_error_titulo', 'No se pudo descargar tu historial')}</h4>
                    <p className="text-[10px] text-gray-400 font-bold max-w-xs mt-2 uppercase">{t('hist_error_texto', 'Revisa tu conexión. Tus pacientes siguen guardados en tu cuenta.')}</p>
                    <button
                      onClick={() => fetchHistory(false)}
                      disabled={isLoadingHistory}
                      className="mt-4 px-5 py-2.5 bg-red-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-red-700 disabled:opacity-60 flex items-center gap-2"
                    >
                      {isLoadingHistory ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} {t('ui_reintentar', 'Reintentar')}
                    </button>
                  </div>
                ) : (
                  // El estado vacío SOLO aparece cuando la descarga SÍ
                  // tuvo éxito y de verdad no hay registros todavía.
                  <div className="flex flex-col items-center justify-center h-64 text-center">
                    <Database className="w-12 h-12 text-gray-200 mb-4" />
                    <h4 className="text-gray-800 font-black uppercase tracking-widest text-sm">{t('hist_vacio', 'Historial Vacío')}</h4>
                    <p className="text-[10px] text-gray-400 font-bold max-w-xs mt-2 uppercase">{t('hist_vacio_texto', 'Tus pacientes aparecerán aquí en cuanto guardes tu primera consulta.')}</p>
                  </div>
                )}
              </div>

              {/* PIE DE PÁGINA */}
              <div className="flex justify-between items-center pt-4 border-t mt-4 shrink-0">
                <button
                  onClick={() => setShowExportModal(true)}
                  className="px-4 py-2 bg-white border-2 border-gray-100 text-gray-600 rounded-xl hover:bg-gray-50 text-[10px] font-black flex items-center transition-all shadow-sm"
                >
                  <Download className="w-4 h-4 mr-2 text-emerald-500" /> {t('hist_exportar', 'EXPORTAR REGISTROS')}
                </button>
                <button
                  onClick={() => setShowHistoryModal(false)}
                  className="px-8 py-2 bg-gray-900 text-white hover:bg-gray-800 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg transition-all"
                >
                  {t('ui_cerrar', 'Cerrar')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Ronda 8 (punto 10) + Ronda 9 (punto 3): ventanas de DESHACER
          tras borrar — una barra por borrado en ventana, cada una con
          su propio «Deshacer»; el borrado real espera 10 segundos y la
          ventana sobrevive al cierre de la app. */}
      {borradosPendientes.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[110] flex flex-col items-center gap-2 max-w-[92vw]">
          {borradosPendientes.map((b) => {
            // Ronda 12 (punto 6): la barra dice CUÁNTO queda de la
            // ventana (segundos + progreso), calculado desde el
            // vencimiento guardado de ESTA entrada.
            const restantes = Math.max(0, Math.ceil((b.venceEn - ahoraDeshacer) / 1000));
            const progreso = Math.max(0, Math.min(100, ((b.venceEn - ahoraDeshacer) / 10000) * 100));
            return (
              <div key={b.clave} className="flex flex-col gap-1.5 bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-2xl border border-slate-700 max-w-[92vw] min-w-[270px]">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold leading-snug truncate">{t('eliminado_deshacer', 'Registro eliminado.')}{b.registro?.nombre || b.registro?.Nombre ? ` ${b.registro.nombre || b.registro.Nombre}` : ''}</span>
                  <span className="text-[11px] font-black text-amber-300 whitespace-nowrap">{t('del_quedan', { seg: restantes, defaultValue: 'Quedan {{seg}} s' })}</span>
                  <button
                    onClick={() => deshacerBorrado(b.clave)}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-xs font-black uppercase tracking-wide transition-colors shrink-0"
                  >
                    {t('deshacer_btn', 'Deshacer')}
                  </button>
                </div>
                <div className="h-1 rounded-full bg-slate-700 overflow-hidden">
                  <div className="h-full bg-amber-400 transition-all duration-200" style={{ width: `${progreso}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* AQUÍ ESTÁ EL CAMBIO: MODAL DE CONFIRMACIÓN PARA BORRAR */}
        {showDeleteConfirm && (
          <div className="fixed inset-0 bg-black/70 z-[100] flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-red-100 text-center animate-in zoom-in-95">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-8 h-8 text-red-600" />
              </div>
              <h3 className="text-lg font-black text-gray-800 uppercase">{t('del_titulo', '¿Eliminar registro?')}</h3>
              {/* Ronda 12 (punto 5): UNA sola idea con el mismo peso
                  visual — antes el titular gritaba «permanente, no
                  podrás recuperar» y la salida («puedes deshacerlo»)
                  iba en letra chica gris: quien lee rápido se quedaba
                  con el miedo. Ahora las dos frases van en el mismo
                  tamaño y peso. */}
              <p className="text-sm text-gray-600 mt-2 font-medium">
                {t('del2_texto', 'Estás a punto de borrar la consulta de')} <span className="font-black text-red-600">{patientToDelete?.nombre || patientToDelete?.Nombre}</span>.
              </p>
              {(patientToDelete?.ID || patientToDelete?.id || patientToDelete?.registroId) && (
                <span className="block mt-3 text-xs font-mono bg-red-50 text-red-800 p-2 rounded border border-red-200 text-center font-bold tracking-widest">
                  {formatExpedienteId(patientToDelete.ID || patientToDelete.id || patientToDelete.registroId)}
                </span>
              )}
              <p className="text-sm text-gray-600 mt-2 font-medium">
                {t('del2_nota', 'El registro se eliminará en unos segundos.')} {t('del_deshacer_nota', 'Mientras tanto, puedes deshacerlo.')}
              </p>
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => { setShowDeleteConfirm(false); setPatientToDelete(null); }}
                  className="flex-1 py-3 bg-gray-100 text-gray-500 rounded-2xl text-[10px] font-black uppercase hover:bg-gray-200 transition-all"
                >
                  {t('ui_cancelar', 'Cancelar')}
                </button>
                <button
                  onClick={executeDelete}
                  className="flex-1 py-3 bg-red-600 text-white rounded-2xl text-[10px] font-black uppercase hover:bg-red-700 shadow-lg shadow-red-200 transition-all"
                >
                  {t('del_si', 'Sí, Borrar')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL MIGRACIÓN DE BIBLIOTECA (ronda 2, N7): los datos viejos
            de este navegador SOLO suben a la cuenta si el nutriólogo
            confirma que son suyos. */}
        {migracionBiblioteca && (
          <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center animate-in fade-in px-4">
            <div className="bg-white rounded-xl p-5 max-w-sm w-full shadow-xl">
              <h3 className="text-lg font-bold text-gray-800 mb-2">{t('mig_titulo', 'Datos guardados en este navegador')}</h3>
              <p className="text-sm text-gray-600 mb-3">
                {t('mig_texto1', { defaultValue: 'En este navegador hay una biblioteca guardada de antes de que existiera tu cuenta en la nube ({{detalle}}).', detalle: migracionBiblioteca.map(m => `${t('tipo_' + m.tipo, m.tipo)}: ${m.cantidad}`).join(' · ') })}
              </p>
              <p className="text-sm text-gray-600 mb-4">
                {t('mig_texto2a', '¿Son tuyos? Si lo son, se suben a tu cuenta (')}<strong>{user?.email}</strong>{t('mig_texto2b', ') y quedan respaldados en tu nube. Si no son tuyos, no se toca nada.')}
              </p>
              <div className="flex flex-col gap-2">
                <button onClick={confirmarMigracionBiblioteca} className="w-full px-4 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-bold">{t('mig_si', 'Sí, son míos: subir a mi cuenta')}</button>
                <button onClick={rechazarMigracionBiblioteca} className="w-full px-4 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-bold">{t('mig_no', 'No son míos / no subir')}</button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL NUEVO PACIENTE ACTUALIZADO (GUARDA/DESCARTA) */}
        {/* MODAL: CAMBIAR DE PACIENTE CON CAMBIOS SIN GUARDAR (arreglo #2) */}
        {showSwitchConfirm && (
          <div className="fixed inset-0 bg-black/50 z-[80] flex items-center justify-center animate-in fade-in px-4">
            <div className="bg-white rounded-xl p-5 max-w-sm w-full shadow-xl">
              <h3 className="text-lg font-bold text-gray-800 mb-2">{t('sw_titulo', 'Tienes cambios sin guardar')}</h3>
              <p className="text-sm text-gray-600 mb-5">{t('sw_texto_a', 'Estás capturando la consulta de')} <strong>{patient.nombre || t('sw_este', 'este paciente')}</strong> {t('sw_texto_b', 'y todavía no la guardas. Si cambias de paciente ahora, esa captura se pierde. ¿Qué quieres hacer?')}</p>
              <div className="flex flex-col space-y-2">
                <button
                  onClick={() => confirmarCambioPaciente(true)}
                  className="w-full px-3 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-sm font-bold flex items-center justify-center shadow-sm transition-colors"
                >
                  <Save className="w-4 h-4 mr-2" /> {t('sw_guardar', 'Guardar y cambiar de paciente')}
                </button>
                <button
                  onClick={() => confirmarCambioPaciente(false)}
                  className="w-full px-3 py-2.5 border border-red-200 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 text-sm font-bold transition-colors"
                >
                  {t('sw_descartar', 'Descartar cambios y cambiar')}
                </button>
                <button onClick={() => { setShowSwitchConfirm(false); setPacientePendiente(null); }} className="w-full px-3 py-2 text-gray-500 hover:text-gray-700 text-sm font-medium transition-colors mt-1">
                  {t('sw_cancelar', 'Cancelar, sigo capturando')}
                </button>
              </div>
            </div>
          </div>
        )}

        {showNewConfirm && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center animate-in fade-in px-4">
            <div className="bg-white rounded-xl p-5 max-w-sm w-full shadow-xl">
              <h3 className="text-lg font-bold text-gray-800 mb-2">{t('nueva_titulo', '¿Crear nueva consulta?')}</h3>
              <p className="text-sm text-gray-600 mb-5">{t('nueva_texto', 'Elige si deseas guardar el progreso de este expediente en tu base de datos antes de limpiar la pantalla para una nueva consulta (Se te asignará un nuevo ID).')}</p>
              <div className="flex flex-col space-y-2">
                <button
                  onClick={async () => {
                    setShowNewConfirm(false);
                    const saved = await handleSave();
                    if (saved) confirmNewPatient();
                  }}
                  className="w-full px-3 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-sm font-bold flex items-center justify-center shadow-sm transition-colors"
                >
                  <Save className="w-4 h-4 mr-2" /> {t('nueva_guardar', 'Guardar actual y limpiar')}
                </button>
                <button
                  onClick={confirmNewPatient}
                  className="w-full px-3 py-2.5 border border-red-200 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 text-sm font-bold transition-colors"
                >
                  {t('nueva_descartar', 'Descartar actual y limpiar')}
                </button>
                <button onClick={() => setShowNewConfirm(false)} className="w-full px-3 py-2 text-gray-500 hover:text-gray-700 text-sm font-medium transition-colors mt-1">
                  {t('ui_cancelar', 'Cancelar')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Ronda 12 (punto 5): el segundo modal de confirmación de
            borrado que vivía aquí se eliminó — estaba ligado al mismo
            estado que el de arriba (z-[100]) y quedaba SIEMPRE oculto
            debajo de él: la corrección de redacción de la ronda 11 se
            le aplicó a este, que nadie veía, y el visible siguió con
            el texto contradictorio. Ahora hay UN solo diálogo. */}

        {/* MODAL CONFIRMAR PDF Y GUARDAR */}
        {showPdfConfirm && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center animate-in fade-in px-4">
            <div className="bg-white rounded-xl p-5 max-w-sm w-full shadow-xl">
              <h3 className="text-lg font-bold text-gray-800 mb-2">{t('pdf_titulo', '¿Guardar paciente?')}</h3>
              <p className="text-sm text-gray-600 mb-5">{t('pdf_texto', '¿Deseas guardar la información en tu base de datos antes de generar el PDF?')}</p>
              <div className="flex flex-col space-y-2">
                <button
                  onClick={async () => {
                    setShowPdfConfirm(false);
                    await handleSave();
                    executePDFDownload();
                  }}
                  className="w-full px-3 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-sm font-bold flex justify-center items-center transition-colors shadow-sm"
                >
                  <Save className="w-4 h-4 mr-2" /> {t('pdf_guardar', 'Guardar y Descargar PDF')}
                </button>
                <button
                  onClick={() => {
                    setShowPdfConfirm(false);
                    executePDFDownload();
                  }}
                  className="w-full px-3 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-bold flex justify-center items-center transition-colors"
                >
                  <Download className="w-4 h-4 mr-2" /> {t('pdf_solo', 'Solo Descargar PDF')}
                </button>
                <button
                  onClick={() => setShowPdfConfirm(false)}
                  className="w-full px-3 py-2 text-gray-500 hover:text-gray-700 text-sm font-medium transition-colors mt-1"
                >
                  {t('ui_cancelar', 'Cancelar')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL CONFIRMAR WHATSAPP */}
        {showWaConfirm && (
          <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center animate-in fade-in px-4">
            <div className="bg-white rounded-xl p-5 max-w-sm w-full shadow-xl">
              <h3 className="text-lg font-bold text-[#25D366] mb-2 flex items-center">
                <MessageCircle className="w-5 h-5 mr-2" /> {t('wa_titulo', 'Enviar por WhatsApp')}
              </h3>
              <p className="text-sm text-gray-600 mb-2">
                {t('wa_texto', '¿Deseas generar y descargar el PDF de este plan para enviarlo a tu paciente?')}
              </p>
              <p className="text-[10px] text-gray-500 mb-5 leading-tight">
                {t('wa_nota', 'Nota: Por políticas de WhatsApp, los archivos no se adjuntan automáticamente a los mensajes. El sistema descargará el PDF en tu equipo para que tú lo adjuntes manualmente en el chat.')}
              </p>
              <div className="flex flex-col space-y-2">
                <button
                  onClick={() => proceedToWhatsApp(true)}
                  className="w-full px-3 py-2.5 bg-[#25D366] text-white rounded-lg hover:bg-[#1ebd5a] text-sm font-bold flex justify-center items-center transition-colors shadow-sm"
                >
                  <Download className="w-4 h-4 mr-2" /> {t('wa_descargar', 'Descargar PDF y Abrir Chat')}
                </button>
                <button
                  onClick={() => proceedToWhatsApp(false)}
                  className="w-full px-3 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-bold flex justify-center items-center transition-colors"
                >
                  <MessageCircle className="w-4 h-4 mr-2" /> {t('wa_solo', 'Solo Abrir Chat')}
                </button>
                <button
                  onClick={() => setShowWaConfirm(false)}
                  className="w-full px-3 py-2 text-gray-500 hover:text-gray-700 text-sm font-medium transition-colors mt-1"
                >
                  {t('ui_cancelar', 'Cancelar')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL DE ENTRENAMIENTO Y RUTINAS IA */}
        {showWorkoutModal && (
          <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-[2.5rem] w-full max-w-6xl h-[85vh] shadow-2xl flex flex-col overflow-hidden border border-slate-100">

              {/* Header Modal */}
              <div className="px-4 sm:px-8 py-4 border-b border-gray-100 flex justify-between items-center shrink-0 bg-white">
                <div className="flex items-center gap-3">
                  <div className="bg-emerald-600 p-2 rounded-xl text-white shadow-md"><Dumbbell size={20} /></div>
                  <div>
                    <h3 className="text-xl font-black text-emerald-950 flex items-center tracking-tight">
                      {t('rut_titulo', 'Entrenamiento y Rutinas')}
                    </h3>
                    <p className="text-[10px] text-emerald-500 font-bold uppercase">{t('rut_sub', 'Gestión de plantillas por carpetas')}</p>
                  </div>
                </div>

                {/* AQUÍ INTEGRAMOS EL BOTÓN JUNTO AL DE CERRAR */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => syncRoutinesToSheets()}
                    disabled={isSyncingRoutines}
                    className="px-4 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl transition-all text-xs font-bold flex items-center shadow-sm disabled:opacity-50"
                    title={t('rut_titulo_sync', 'Sincroniza tus carpetas a Google Sheets para usarlas en otros dispositivos')}
                  >
                    {isSyncingRoutines ? <Loader2 size={16} className="animate-spin mr-1.5" /> : <Database size={16} className="mr-1.5" />}
                    {isSyncingRoutines ? t('rut_guardando', 'Guardando...') : t('rut_guardar_nube', 'Guardar en la Nube')}
                  </button>

                  {/* Tu botón de cerrar original intacto */}
                  <button onClick={() => setShowWorkoutModal(false)} className="p-2 ml-1 hover:bg-red-50 text-gray-400 hover:text-red-500 rounded-xl transition-all">
                    <X size={24} />
                  </button>
                </div>
                {/* FIN DE LA INTEGRACIÓN */}

              </div>

              <div className="flex-1 flex flex-col md:flex-row overflow-hidden">

                {/* PANEL IZQUIERDO: EXCLUSIVO PARA GENERADOR IA */}
                <aside className="w-full md:w-72 bg-emerald-50/30 border-b md:border-b-0 md:border-r border-emerald-100 flex flex-col overflow-y-auto shrink-0 p-4 sm:p-6 max-h-60 md:max-h-none">
                  <div className="mb-6">
                    <h4 className="text-xs font-black text-emerald-600 uppercase tracking-widest mb-4 flex items-center gap-2"><Sparkles size={16} /> {t('rut_generador', 'Generador IA')}</h4>

                    {/* Pestañas (Tabs) */}
                    <div className="flex bg-emerald-100/50 p-1 rounded-xl mb-4">
                      <button onClick={() => setAiMode('rapido')} className={`flex-1 text-[10px] font-black py-2 rounded-lg transition-all ${aiMode === 'rapido' ? 'bg-white text-emerald-950 shadow-sm' : 'text-emerald-500 hover:text-emerald-700'}`}>{t('rut_rapido', 'Objetivo Rápido')}</button>
                      <button onClick={() => setAiMode('avanzado')} className={`flex-1 text-[10px] font-black py-2 rounded-lg transition-all ${aiMode === 'avanzado' ? 'bg-white text-emerald-950 shadow-sm' : 'text-emerald-500 hover:text-emerald-700'}`}>{t('rut_personalizado', 'Personalizado')}</button>
                    </div>

                    {/* Controles de la IA */}
                    {aiMode === 'rapido' ? (
                      <div className="space-y-4">
                        <select
                          value={aiSelectedGoal}
                          onChange={e => setAiSelectedGoal(e.target.value)}
                          className="w-full text-xs font-bold text-gray-700 bg-white border border-emerald-200 p-3 rounded-xl outline-none focus:border-emerald-500 shadow-sm"
                        >
                          <option value="(Usar motivo de consulta general)">{t('goal_general', '(Usar motivo de consulta general)')}</option>
                          <option value="Perder grasa / Adelgazar">{t('goal_grasa', 'Perder grasa / Adelgazar')}</option>
                          <option value="Definición muscular">{t('goal_definicion', 'Definición muscular')}</option>
                          <option value="Hipertrofia / Ganar masa muscular">{t('goal_masa', 'Hipertrofia / Ganar masa')}</option>
                          <option value="Recomposición corporal">{t('goal_recomp', 'Recomposición corporal')}</option>
                          <option value="Fuerza máxima">{t('goal_fuerza', 'Fuerza máxima')}</option>
                          <option value="Mantenimiento / Salud general">{t('goal_mant', 'Mantenimiento / Salud general')}</option>
                        </select>
                        <button
                          onClick={() => handleGenerateWorkoutAI('rapido')}
                          disabled={isGeneratingWorkout || !enLinea}
                          className={`w-full py-3 bg-emerald-950 text-white rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-emerald-900 transition-colors disabled:opacity-70${!enLinea ? ' opacity-50 cursor-not-allowed' : ''}`}
                        >
                          {isGeneratingWorkout ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} {t('rut_crear', 'Crear Plan con IA')}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <textarea
                          value={aiCustomPrompt}
                          onChange={e => setAiCustomPrompt(e.target.value)}
                          placeholder={t('rut_ph', 'Ej: Entrena 4 días a la semana. Evitar sentadillas...')}
                          className="w-full h-32 text-xs font-medium text-gray-700 bg-white border border-emerald-200 p-3 rounded-xl outline-none focus:border-emerald-500 resize-none shadow-sm leading-relaxed"
                        />
                        <button
                          onClick={() => handleGenerateWorkoutAI('avanzado')}
                          disabled={isGeneratingWorkout || !enLinea}
                          className={`w-full py-3 bg-emerald-950 text-white rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-emerald-900 transition-colors disabled:opacity-70${!enLinea ? ' opacity-50 cursor-not-allowed' : ''}`}
                        >
                          {isGeneratingWorkout ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} {t('rut_generar_especial', 'Generar Especial')}
                        </button>
                      </div>
                    )}
                  </div>
                </aside>

                {/* PANEL DERECHO: EDITOR, CARPETAS Y PLANTILLAS */}
                <div className="flex-1 flex flex-col overflow-hidden bg-white">
                  <div className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto flex flex-col gap-6">

                    {/* CAMPO GRANDE PARA TEXTO LIBRE / IA */}
                    <div className="bg-white border border-emerald-100 rounded-[2rem] p-6 shadow-sm relative focus-within:border-emerald-400 transition-colors flex flex-col min-h-[250px] shrink-0">
                      {isGeneratingWorkout && (
                        <div className="absolute inset-0 bg-white/80 backdrop-blur-[2px] flex items-center justify-center rounded-[2rem] z-10">
                          <p className="text-sm font-black text-emerald-600 animate-pulse flex items-center gap-2"><Loader2 size={18} className="animate-spin" /> {t('rut_redactando', 'Redactando rutina con IA...')}</p>
                        </div>
                      )}
                      <div className="flex items-center gap-2 mb-3">
                        <Edit className="w-4 h-4 text-emerald-600" />
                        <h4 className="text-sm font-black text-emerald-950">{t('rut_editor', 'Editor de Rutina')}</h4>
                      </div>
                      <textarea
                        value={extras.workoutRoutine}
                        onChange={e => setExtras({ ...extras, workoutRoutine: e.target.value })}
                        placeholder={t('rut_ph_editor', 'Usa la IA del panel izquierdo o escribe la rutina aquí libremente...')}
                        className="w-full flex-1 bg-transparent border-none outline-none resize-none text-sm font-medium text-gray-800 leading-relaxed whitespace-pre-wrap"
                      />
                    </div>

                    {/* GESTOR DE CARPETAS Y PLANTILLAS */}
                    <div className="bg-emerald-50/20 border border-emerald-50 p-5 rounded-[2rem] shrink-0">
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-4 gap-3">
                        <h4 className="text-[10px] font-black text-emerald-600 uppercase tracking-widest ml-2 flex items-center gap-2">
                          {t('rut_carpetas', { defaultValue: 'Carpetas ({{n}}/8)', n: Object.keys(workoutLibrary).length })}
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          {Object.keys(workoutLibrary).length < 8 && (
                            <button onClick={handleAddFolder} className="text-emerald-700 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 text-[10px] font-black">
                              {t('rut_nueva_carpeta', 'NUEVA CARPETA')}
                            </button>
                          )}
                          <button onClick={() => setShowSaveForm(!showSaveForm)} className="text-emerald-700 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 text-[10px] font-black">
                            {t('rut_nueva_plantilla', 'NUEVA PLANTILLA')}
                          </button>
                        </div>
                      </div>

                      {/* FORMULARIO DE GUARDAR PLANTILLA */}
                      {showSaveForm && (
                        <div className="mb-4 flex flex-col lg:flex-row gap-3 bg-white p-4 rounded-xl border border-emerald-100 shadow-md">
                          <input
                            type="text"
                            placeholder={t('rut_ph_nombre', 'Nombre de la rutina...')}
                            value={newRoutineName}
                            onChange={(e) => setNewRoutineName(e.target.value)}
                            className="flex-1 border border-gray-200 rounded-lg p-2 text-sm font-bold text-gray-700 outline-none focus:border-emerald-500"
                          />
                          <select
                            value={selectedFolder}
                            onChange={(e) => setSelectedFolder(e.target.value)}
                            className="border border-gray-200 rounded-lg p-2 text-sm font-bold text-gray-700 outline-none focus:border-emerald-500"
                          >
                            {Object.keys(workoutLibrary).map(folder => (
                              <option key={folder} value={folder}>{folder}</option>
                            ))}
                          </select>
                          <button onClick={saveRoutine} className="px-6 bg-emerald-600 text-white rounded-lg text-xs font-black py-2 hover:bg-emerald-500 transition-colors">{t('rut_guardar_texto', 'Guardar Texto Actual')}</button>
                        </div>
                      )}

                      {/* GRID HORIZONTAL DE CARPETAS */}
                      <div className="flex overflow-x-auto gap-3 mb-5 pb-2">
                        {Object.keys(workoutLibrary).map(folder => (
                          <div key={folder} className="flex flex-col gap-1 min-w-[120px]">
                            {editingFolder === folder ? (
                              <input
                                autoFocus
                                value={editingFolderName}
                                onChange={e => setEditingFolderName(e.target.value)}
                                onBlur={() => handleSaveFolderName(folder)}
                                onKeyDown={e => e.key === 'Enter' && handleSaveFolderName(folder)}
                                className="text-xs font-black text-center p-2 border-2 border-emerald-500 rounded-xl outline-none"
                              />
                            ) : (
                              <button
                                onClick={() => setSelectedFolder(folder)}
                                onDoubleClick={() => { setEditingFolder(folder); setEditingFolderName(folder); }}
                                className={`p-3 rounded-xl border text-xs font-black transition-all whitespace-nowrap ${selectedFolder === folder ? 'bg-emerald-600 text-white shadow-md border-emerald-600' : 'bg-white text-gray-600 border-gray-200 hover:border-emerald-300'}`}
                              >
                                {folder}
                              </button>
                            )}
                            {selectedFolder === folder && (
                              <button onClick={() => handleDeleteFolder(folder)} className="text-[10px] font-bold text-red-400 hover:text-red-600 text-center">{t('ui_eliminar', 'Eliminar')}</button>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* PLANTILLAS DENTRO DE LA CARPETA SELECCIONADA */}
                      <div className="bg-white rounded-2xl border border-gray-100 p-5">
                        <h5 className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1 mb-3">
                          {t('rut_contenido', 'Contenido de:')} <span className="text-emerald-950">{selectedFolder}</span>
                        </h5>
                        {workoutLibrary[selectedFolder]?.length === 0 ? (
                          <p className="text-xs text-gray-400 italic">{t('rut_vacio', 'No hay plantillas guardadas en esta carpeta.')}</p>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {workoutLibrary[selectedFolder]?.map(routine => (
                              <div key={routine.id} className="border border-gray-100 rounded-xl p-3 flex flex-col gap-2 bg-gray-50">
                                <div className="flex justify-between items-center">
                                  <h6 className="text-sm font-black text-gray-700 truncate pr-2">{routine.name}</h6>
                                  <button onClick={() => deleteRoutine(selectedFolder, routine.id)} className="text-red-400 hover:text-red-600"><X size={16} /></button>
                                </div>
                                <div className="flex gap-2 mt-1">
                                  <button onClick={() => toggleExpandTemplate(routine.id)} className="flex-1 py-1.5 bg-white border border-gray-200 rounded-lg text-[10px] font-bold text-gray-600 hover:bg-gray-100 transition-colors">
                                    {expandedTemplates[routine.id] ? t('rut_ocultar', 'Ocultar') : t('rut_ver', 'Ver Texto')}
                                  </button>
                                  <button onClick={() => setExtras({ ...extras, workoutRoutine: routine.content })} className="flex-1 py-1.5 bg-emerald-50 text-emerald-700 rounded-lg text-[10px] font-black hover:bg-emerald-100 transition-colors">
                                    {t('rut_cargar', 'Cargar al Editor')}
                                  </button>
                                </div>
                                {expandedTemplates[routine.id] && (
                                  <div className="mt-2 p-2 bg-white border border-gray-100 rounded-lg text-xs font-medium text-gray-600 whitespace-pre-wrap max-h-32 overflow-y-auto">
                                    {routine.content}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer Fijo Modal */}
              <div className="flex justify-end p-5 border-t border-gray-100 shrink-0 bg-white">
                <button
                  onClick={() => setShowWorkoutModal(false)}
                  className="px-6 py-2.5 bg-emerald-950 text-white rounded-lg hover:bg-emerald-900 text-sm font-bold shadow-sm transition-colors flex items-center"
                >
                  <CheckCircle className="w-4 h-4 mr-2" /> {t('rut_aceptar', 'Aceptar y Cerrar')}
                </button>
              </div>

            </div>
          </div>
        )}

        {/* MODAL UNIFICADO DE LIBRERÍAS (MENÚS Y NOTAS) */}
        {showLibModal && (() => {
          const isMenu = libType === 'menus';
          const currentLibrary = isMenu ? menuLibrary : notesLibrary;
          const setLibrary = isMenu ? setMenuLibrary : setNotesLibrary;
          const storageKey = isMenu ? 'nutri_menu_library' : 'nutri_notes_library';
          const themeColor = isMenu ? 'emerald' : 'blue';
          const Icon = isMenu ? Utensils : FileText;
          const targetText = isMenu ? menuText : notesText;

          const handleSaveToLib = () => {
            if (!newLibItemName.trim()) return setAlertMessage(t('plantilla_sin_nombre', 'Dale un nombre a la plantilla.'));
            if (!targetText.trim()) return setAlertMessage(t('texto_vacio', 'El cuadro de texto está vacío. Escribe algo primero.'));

            const newLib = { ...currentLibrary };
            if (!newLib[activeLibFolder]) newLib[activeLibFolder] = [];

            newLib[activeLibFolder].push({ id: Date.now(), name: newLibItemName, content: targetText });
            setLibrary(newLib);
            guardarBiblioteca(isMenu ? 'menus' : 'notas', storageKey, newLib);
            setNewLibItemName('');
            setShowLibSaveForm(false);
            setAlertMessage(t('guardado_en_carpeta', { defaultValue: 'Guardado en la carpeta {{carpeta}}.', carpeta: activeLibFolder }));
          };

          const handleDeleteFromLib = (folder, id) => {
            const newLib = { ...currentLibrary };
            newLib[folder] = newLib[folder].filter(item => item.id !== id);
            setLibrary(newLib);
            guardarBiblioteca(isMenu ? 'menus' : 'notas', storageKey, newLib);
          };

          const loadContent = (content) => {
            if (isMenu) {
              setMenuText(content);
            } else {
              setNotesText(prev => prev ? `${prev}\n\n${content}` : content);
            }
            setShowLibModal(false);
            setAlertMessage(t('contenido_cargado', 'Contenido cargado al editor.'));
          };

          return (
            <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
              <div className="bg-white rounded-[2rem] w-full max-w-4xl h-[80vh] shadow-2xl flex flex-col overflow-hidden">

                <div className={`px-4 sm:px-6 py-4 border-b flex justify-between items-center shrink-0 bg-${themeColor}-50`}>
                  <div className="flex items-center gap-3">
                    <div className={`bg-${themeColor}-600 p-2 rounded-xl text-white shadow-md`}><Icon size={20} /></div>
                    <div>
                      <h3 className={`text-xl font-black text-${themeColor}-950 tracking-tight`}>
                        {t('lib_de', 'Librería de')} {isMenu ? t('lib_menus', 'Menús') : t('lib_notas', 'Notas Clínicas')}
                      </h3>
                      <p className={`text-[10px] text-${themeColor}-600 font-bold uppercase`}>{t('lib_sub', 'Carpetas de acceso rápido')}</p>
                    </div>
                  </div>
                  <button onClick={() => setShowLibModal(false)} className="p-2 hover:bg-white text-gray-400 hover:text-red-500 rounded-xl transition-all"><X size={24} /></button>
                </div>

                <div className="flex-1 flex flex-col overflow-hidden bg-white p-4 sm:p-6">

                  <div className="flex justify-between items-center mb-4">
                    <div className="flex overflow-x-auto gap-2 pb-2">
                      {Object.keys(currentLibrary).map(folder => (
                        <button
                          key={folder} onClick={() => setActiveLibFolder(folder)}
                          className={`px-4 py-2 rounded-xl text-xs font-black transition-all whitespace-nowrap ${activeLibFolder === folder ? `bg-${themeColor}-600 text-white shadow-md` : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200'}`}
                        >
                          {folder}
                        </button>
                      ))}
                    </div>
                    <button onClick={() => setShowLibSaveForm(!showLibSaveForm)} className={`ml-4 shrink-0 text-${themeColor}-700 hover:bg-${themeColor}-50 px-3 py-2 rounded-lg transition-colors text-[10px] font-black border border-${themeColor}-200`}>
                      {t('lib_guardar_actual', '+ GUARDAR TEXTO ACTUAL')}
                    </button>
                  </div>

                  {showLibSaveForm && (
                    <div className={`mb-6 flex gap-3 bg-${themeColor}-50 p-4 rounded-xl border border-${themeColor}-100 shadow-sm animate-in slide-in-from-top-2`}>
                      <input type="text" placeholder={isMenu ? t('lib_ph_menu', 'Nombre del menú...') : t('lib_ph_nota', 'Nombre de la nota...')} value={newLibItemName} onChange={(e) => setNewLibItemName(e.target.value)} className={`flex-1 border border-gray-200 rounded-lg p-2 text-sm font-bold text-gray-700 outline-none focus:border-${themeColor}-500`} />
                      <button onClick={handleSaveToLib} className={`px-6 bg-${themeColor}-600 text-white rounded-lg text-xs font-black hover:bg-${themeColor}-500 transition-colors`}>{t('ui_guardar', 'Guardar')}</button>
                    </div>
                  )}

                  <div className="flex-1 overflow-y-auto bg-gray-50 rounded-2xl border border-gray-100 p-5">
                    {currentLibrary[activeLibFolder]?.length === 0 ? (
                      <div className="text-center py-10 text-gray-400">
                        <FolderOpen className="w-12 h-12 mx-auto mb-2 opacity-20" />
                        <p className="text-sm font-bold">{t('lib_vacia', 'Carpeta vacía')}</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {currentLibrary[activeLibFolder]?.map(item => (
                          <div key={item.id} className="border border-gray-200 rounded-xl p-4 bg-white shadow-sm flex flex-col gap-3 hover:border-gray-300 transition-colors">
                            <div className="flex justify-between items-start">
                              <h6 className="text-sm font-black text-gray-800 truncate pr-2">{item.name}</h6>
                              <button onClick={() => handleDeleteFromLib(activeLibFolder, item.id)} className="text-red-400 hover:text-red-600"><Trash2 size={14} /></button>
                            </div>
                            <div className="text-[10px] text-gray-500 font-medium whitespace-pre-wrap line-clamp-3 bg-gray-50 p-2 rounded-lg border border-gray-100">
                              {item.content}
                            </div>
                            <button onClick={() => loadContent(item.content)} className={`w-full py-2 mt-auto bg-${themeColor}-50 text-${themeColor}-700 rounded-lg text-[10px] font-black hover:bg-${themeColor}-100 transition-colors border border-${themeColor}-100`}>
                              {isMenu ? t('lib_reemplazar', 'Reemplazar en el Editor') : t('lib_anadir', 'Añadir al Editor')}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </div>
              </div>
            </div>
          );
        })()}

        {/* MODAL DE CÁMARA */}
        {isCameraOpen && (
          <div className="fixed inset-0 bg-black/95 z-[99999] flex flex-col items-center justify-center p-4 sm:p-6 animate-in fade-in">
            <div className="relative w-full max-w-lg bg-black rounded-2xl overflow-hidden shadow-2xl flex flex-col items-center border border-gray-800">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                className="w-full h-auto max-h-[70vh] object-contain bg-gray-900"
              ></video>
              <canvas ref={canvasRef} className="hidden"></canvas>

              {cameraError && (
                <div className="w-full bg-red-600 text-white text-xs font-bold text-center px-3 py-2">
                  {cameraError}
                </div>
              )}

              <div className="absolute top-4 right-4">
                <button onClick={stopCamera} className="bg-black/50 text-white p-2 rounded-full hover:bg-red-500 backdrop-blur-sm">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 w-full flex justify-between items-center bg-gray-900 border-t border-gray-800">
                <div className="w-10 h-10"></div>

                <button
                  onClick={capturePhoto}
                  className="w-14 h-14 bg-white rounded-full border-4 border-gray-900 outline outline-4 outline-white hover:scale-105 active:scale-95 transition-transform"
                >
                </button>

                <button
                  onClick={toggleCamera}
                  className="w-10 h-10 flex items-center justify-center bg-gray-800 text-white rounded-full hover:bg-gray-700"
                >
                  <RefreshCcw className="w-5 h-5" />
                </button>
              </div>
            </div>
            <p className="text-gray-400 mt-4 text-xs font-medium flex items-center">
              <Camera className="w-4 h-4 mr-2" />
              {t('cam_instruccion', 'Enfoca al paciente y presiona el botón blanco. La foto se guarda a 1080 px.')}
            </p>
          </div>
        )}

        {/* MODAL VINCULAR / ABRIR CALENDARIO */}
        {/* PEGA EL MODAL DEL CALENDARIO AQUÍ */}
        {showMiniCalendar && (
          <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center animate-in fade-in px-4">
            <div className="bg-white rounded-2xl p-5 max-w-md w-full shadow-2xl flex flex-col max-h-[85vh]">
              <div className="flex justify-between items-center border-b pb-3 mb-3 shrink-0">
                <h3 className="text-lg font-black text-gray-800 flex items-center tracking-tight">
                  <CalendarDays className="w-5 h-5 mr-2 text-purple-600" />
                  {t('cal_titulo', 'Citas Programadas')}
                </h3>
                <button onClick={() => setShowMiniCalendar(false)} className="text-gray-400 hover:text-red-500 hover:bg-red-50 p-1.5 rounded-lg transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* LISTA DE CITAS EXTRAÍDA DEL HISTORIAL */}
              <div className="flex-1 overflow-y-auto pr-2 space-y-3 mb-4">
                {(() => {
                  // Ronda 2 (N6): solo la cita VIGENTE de cada paciente
                  // (la de su registro más reciente) y solo de hoy en
                  // adelante: nada de duplicadas ni citas viejas.
                  const citas = citasVigentes
                    .filter(x => x.extras.agendaDate >= hoyISOValor)
                    .map(x => ({
                      nombre: x.registro.Nombre || x.registro.nombre || x.registro.Name || t('alt_paciente', 'Paciente'),
                      fecha: x.extras.agendaDate,
                      hora: x.extras.agendaTime || t('cal_por_definir', 'Por definir'),
                      id: folioDeRegistro(x.registro)
                    }))
                    .sort((a, b) => (a.fecha === b.fecha ? String(a.hora).localeCompare(String(b.hora)) : (a.fecha < b.fecha ? -1 : 1)));

                  if (citas.length === 0) {
                    return (
                      <div className="text-center py-10 text-gray-400 border border-dashed border-gray-200 rounded-xl bg-gray-50">
                        <CalendarDays className="w-10 h-10 mx-auto mb-3 text-gray-300" />
                        <p className="text-sm font-bold text-gray-600">{t('cal_vacio', 'No hay citas registradas')}</p>
                        <p className="text-xs mt-1 px-4">{t('cal_vacio_nota', 'Cuando uses la "Agenda Rápida" al guardar un paciente, aparecerá aquí automáticamente.')}</p>
                      </div>
                    );
                  }

                  return citas.map((cita, idx) => (
                    <div key={idx} className="bg-white p-3 rounded-xl border border-gray-200 flex justify-between items-center hover:border-purple-300 transition-colors shadow-sm">
                      <div>
                        <p className="font-bold text-sm text-gray-800">{cita.nombre}</p>
                        <p className="text-xs text-purple-600 font-bold flex items-center mt-0.5">
                          <Clock className="w-3 h-3 mr-1" /> {cita.fecha} • {cita.hora}
                        </p>
                      </div>
                      <span className="text-[10px] bg-purple-50 px-2 py-1 rounded-md border border-purple-100 text-purple-800 font-black shadow-inner">
                        {formatExpedienteId(cita.id)}
                      </span>
                    </div>
                  ));
                })()}
              </div>

              {/* SECCIÓN GOOGLE CALENDAR */}
              <div className="border-t border-gray-100 pt-4 shrink-0 bg-white">
                <p className="text-[11px] text-gray-500 mb-3 text-center leading-tight font-medium">
                  {t('cal_personal', '¿Necesitas agregar eventos personales, vacaciones o ver la vista mensual completa?')}
                </p>
                <button
                  onClick={() => window.open('https://calendar.google.com/calendar/', '_blank')}
                  className="w-full py-2.5 bg-purple-50 border border-purple-200 text-purple-700 rounded-xl text-sm font-black hover:bg-purple-100 transition-colors flex items-center justify-center shadow-sm"
                >
                  <ExternalLink className="w-4 h-4 mr-2" /> {t('cal_abrir', 'Abrir Google Calendar')}
                </button>
              </div>
            </div>
          </div>
        )}
        {/* FIN DEL MODAL */}

        {/* MODAL DE AYUDA V2.8 PRO - MANUAL MAESTRO INTEGRAL */}
        {showHelpModal && (
          <div className="fixed inset-0 bg-black/70 z-[100] flex items-center justify-center animate-in fade-in px-4 backdrop-blur-md">
            <div className="bg-white rounded-[2.5rem] p-0 max-w-6xl w-full shadow-2xl max-h-[94vh] flex flex-col overflow-hidden border border-emerald-100">

              {/* Header Pro */}
              <div className="flex justify-between items-center border-b border-emerald-100 p-6 bg-gradient-to-r from-emerald-900 to-emerald-800 text-white">
                <div className="flex items-center">
                  <div className="bg-emerald-500/20 p-2 rounded-xl mr-4">
                    <ShieldQuestion className="w-8 h-8 text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black tracking-tighter uppercase text-white">{t('ayuda_titulo', 'Manual Maestro Nutri Health V2.8')}</h3>
                    <p className="text-[10px] font-bold text-emerald-300 uppercase tracking-[0.3em]">{t('ayuda_sub', 'Software de Gestión Nutricional de Alto Rendimiento')}</p>
                  </div>
                </div>
                <button onClick={() => setShowHelpModal(false)} className="text-white/60 hover:text-white hover:bg-white/10 p-2 rounded-2xl transition-all">
                  <X className="w-6 h-6" />
                </button>
              </div>

              {/* Cuerpo del Manual */}
              <div ref={helpContentRef} className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-white">

                {helpView !== 'selection' && (
                  <button onClick={() => setHelpView('selection')} className="mb-6 text-emerald-700 text-xs font-black hover:bg-emerald-50 px-4 py-2 rounded-xl flex items-center transition-all border border-emerald-100 shadow-sm bg-white active:scale-95">
                    <ArrowRight className="w-4 h-4 mr-2 rotate-180" /> {t('ayuda_volver', 'VOLVER AL ÍNDICE DEL MANUAL')}
                  </button>
                )}

                {/* Ronda 5 (punto 10): buscador del manual — filtra las
                    secciones de la vista abierta por su texto. */}
                {helpView !== 'selection' && (
                  <div className="mb-6">
                    <div className="relative max-w-md">
                      <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={helpQuery}
                        onChange={(e) => setHelpQuery(e.target.value)}
                        placeholder={t('ayuda_buscar_ph', 'Buscar en el manual… (ej. folio, cobro, somatotipo)')}
                        className="w-full pl-9 pr-9 py-2.5 border border-emerald-200 rounded-xl text-sm shadow-inner focus:ring-2 focus:ring-emerald-500 outline-none"
                      />
                      {helpQuery && (
                        <button onClick={() => setHelpQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1" aria-label="×">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {helpSinResultados && (
                      <p className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-2 max-w-md">{t('ayuda_sin_resultados', 'Ninguna sección del manual menciona eso. Prueba con otra palabra.')}</p>
                    )}
                  </div>
                )}

                {/* --- ÍNDICE PRINCIPAL --- */}
                {helpView === 'selection' && (
                  <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in zoom-in-95 duration-300">
                    <button onClick={() => setHelpView('quick')} className="group p-8 border-2 border-emerald-50 bg-emerald-50/20 rounded-[2rem] hover:border-emerald-500 hover:bg-white transition-all shadow-sm text-left">
                      <Zap className="w-12 h-12 text-emerald-500 mb-4 group-hover:scale-110 transition-transform" />
                      <h4 className="text-lg font-black text-gray-800 uppercase tracking-tight">{t('ayuda_idx1_t', '1. Fundamentos y Vocación')}</h4>
                      <p className="text-xs text-gray-500 mt-2 leading-relaxed">{t('ayuda_idx1_d', 'Guía esencial para el inicio de la consulta y la empatía con el paciente.')}</p>
                    </button>

                    <button onClick={() => setHelpView('detailed')} className="group p-8 border-2 border-blue-50 bg-blue-50/20 rounded-[2rem] hover:border-blue-500 hover:bg-white transition-all shadow-sm text-left">
                      <BookOpen className="w-12 h-12 text-blue-500 mb-4 group-hover:scale-110 transition-transform" />
                      <h4 className="text-lg font-black text-gray-800 uppercase tracking-tight">{t('ayuda_idx2_t', '2. Guía Clínica Detallada')}</h4>
                      <p className="text-xs text-gray-500 mt-2 leading-relaxed">{t('ayuda_idx2_d', 'Estructura técnica, algoritmos de cálculo y lógica profunda de toda la App.')}</p>
                    </button>

                    <button onClick={() => setHelpView('plus')} className="group p-8 border-2 border-amber-50 bg-amber-50/20 rounded-[2rem] hover:border-amber-500 hover:bg-white transition-all shadow-sm text-left">
                      <Sparkles className="w-12 h-12 text-amber-500 mb-4 group-hover:scale-110 transition-transform" />
                      <h4 className="text-lg font-black text-gray-800 uppercase tracking-tight">{t('ayuda_idx3_t', '3. Herramientas Plus (PRO)')}</h4>
                      <p className="text-xs text-gray-500 mt-2 leading-relaxed">{t('ayuda_idx3_d', 'Manual completo: OCR, WhatsApp, Rutinas en la Nube y Súper Inteligente.')}</p>
                    </button>

                    {/* Ronda 4 (punto 10): la sección «4. Motor Técnico
                        (Server)» SALIÓ del manual visible al cliente: era
                        contenido de desarrollador (despliegue, Sheets y
                        código Apps Script), no ayuda para el usuario. */}
                  </div>

                  {/* Ronda 6 (punto 1): canal de soporte visible también
                      en la Ayuda — el manual no resuelve todo, y el
                      usuario tiene a dónde escribir sin salir de la app. */}
                  <div className="mt-6 p-6 bg-emerald-800 rounded-[2rem] text-white flex flex-col sm:flex-row items-center gap-4 shadow-sm">
                    <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
                      <Mail className="w-6 h-6 text-emerald-300" />
                    </div>
                    <div className="text-center sm:text-left">
                      <h4 className="font-black uppercase tracking-tight">{t('soporte_titulo', '¿Necesitas ayuda?')}</h4>
                      <p className="text-sm text-emerald-100 font-medium leading-relaxed">
                        {t('soporte_texto', 'Escríbenos y te ayudamos con tu cuenta, tu plan o cualquier duda de la plataforma:')}{' '}
                        <a href={SOPORTE_MAILTO} className="font-bold text-white underline underline-offset-2">{SOPORTE_EMAIL}</a>
                        {' · '}{t('soporte_plazo', SOPORTE_PLAZO_TEXTO)}
                      </p>
                    </div>
                  </div>
                  </>
                )}

                {/* --- 1. FUNDAMENTOS CLÍNICOS PARA EL PRINCIPIANTE --- */}
                {helpView === 'quick' && (
                  <div className="space-y-8 animate-in slide-in-from-right-8">
                    <header>
                      <h4 className="text-2xl font-black text-emerald-900 uppercase tracking-tighter">{t('ayuda_q_titulo', 'Bases del Sistema para la Nueva Vocación')}</h4>
                      <p className="text-sm text-gray-500 font-medium italic">{t('ayuda_q_frase', '"El software no reemplaza al nutriólogo, lo potencia".')}</p>
                    </header>

                    <div className="space-y-6">
                      <div className="flex gap-6 p-6 bg-white rounded-3xl border border-gray-100 shadow-sm">
                        <div className="bg-emerald-100 text-emerald-700 w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl shrink-0">01</div>
                        <div>
                          <h5 className="font-black text-gray-800 uppercase text-sm mb-2">{t('ayuda_q1_t', 'Paso 1: Entrevista y Empatía (Historia Clínica)')}</h5>
                          <p className="text-xs text-gray-600 leading-relaxed">{t('ayuda_q1_a', 'Ingresa el nombre del paciente. El campo')} <strong>{t('clin_motivo', 'Motivo de Consulta')}</strong> {t('ayuda_q1_b', 'es la clave de todo el plan; aquí debes anotar si el paciente quiere ganar músculo, si tiene colitis, o si simplemente quiere mejorar su salud.')} <strong>{t('ayuda_tip', 'Tip de Éxito:')}</strong> {t('ayuda_q1_c', 'Toma la fotografía de control. Ver el cambio físico en la siguiente consulta es la mayor motivación para el paciente.')}</p>
                        </div>
                      </div>

                      <div className="flex gap-6 p-6 bg-white rounded-3xl border border-gray-100 shadow-sm">
                        <div className="bg-emerald-100 text-emerald-700 w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl shrink-0">02</div>
                        <div>
                          <h5 className="font-black text-gray-800 uppercase text-sm mb-2">{t('ayuda_q2_t', 'Paso 2: Evaluación del Cuerpo (Antropometría)')}</h5>
                          <p className="text-xs text-gray-600 leading-relaxed">{t('ayuda_q2_a', 'Ingresa Peso y Talla. Luego usa los pliegues (Tricipital, Subescapular, etc.). El sistema usará la')} <strong>{t('ayuda_formula_siri', 'Fórmula Siri')}</strong> {t('ayuda_q2_b', 'para darte el % de grasa real. Esto es mucho más profesional que solo usar el IMC, ya que separa el peso del músculo de la grasa.')}</p>
                        </div>
                      </div>

                      <div className="flex gap-6 p-6 bg-white rounded-3xl border border-gray-100 shadow-sm">
                        <div className="bg-emerald-100 text-emerald-700 w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl shrink-0">03</div>
                        <div>
                          <h5 className="font-black text-gray-800 uppercase text-sm mb-2">{t('ayuda_q3_t', 'Paso 3: Estrategia Calórica (Gasto de Energía)')}</h5>
                          <p className="text-xs text-gray-600 leading-relaxed">{t('ayuda_q3_a', 'Si tu paciente tiene mucho sobrepeso, usa la fórmula')} <strong>Mifflin</strong>{t('ayuda_q3_b', '. Si es una persona activa o atleta, usa')} <strong>Harris-Benedict</strong>{t('ayuda_q3_c', '. Ajusta el % de actividad física (AF) con el control deslizante; sé conservador si el paciente es sedentario para asegurar resultados.')}</p>
                        </div>
                      </div>

                      <div className="flex gap-6 p-6 bg-white rounded-3xl border border-gray-100 shadow-sm">
                        <div className="bg-emerald-100 text-emerald-700 w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl shrink-0">04</div>
                        <div>
                          <h5 className="font-black text-gray-800 uppercase text-sm mb-2">{t('ayuda_q4_t', 'Paso 4: El Cuadro Dietosintético')}</h5>
                          {/* Ronda 12 (punto 8): el Paso 4 manda a presionar
                              «Cuadrar», pero ese botón SOLO existe con el
                              Modo Asistido encendido. El texto ahora se
                              adapta: apagado, lo dice y explica dónde
                              activarlo, en vez de mandar a un botón
                              invisible. */}
                          <p className="text-xs text-gray-600 leading-relaxed">
                            {showGuides
                              ? <>{t('ayuda_q4_a', 'Asigna el % de Macros (Ej: 20% Prot, 25% Lip, 55% HC). Al terminar, presiona')} <strong>{t('cd_cuadrar', 'Cuadrar')}</strong>{t('ayuda_q4_b', '. El software calculará por ti cuántas porciones de fruta, carne o cereales debe comer al día para cumplir esa meta exacta. ¡Te ahorra 20 minutos de cálculos manuales!')}</>
                              : <>{t('ayuda_q4_a_off', 'Asigna el % de Macros (Ej: 20% Prot, 25% Lip, 55% HC). Sin el Modo Asistido, repartes las porciones a mano con las flechas de cada grupo del cuadro')}{t('ayuda_q4_b', '. El software calculará por ti cuántas porciones de fruta, carne o cereales debe comer al día para cumplir esa meta exacta. ¡Te ahorra 20 minutos de cálculos manuales!')}</>}
                          </p>
                          {!showGuides && (
                            <p className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-2 leading-relaxed">{t('ayuda_q4_off_nota', 'Este paso usa el Asistente de Cuadre del Modo Asistido: si está apagado, el botón «Cuadrar» no aparece. Activa el Modo Asistido en Ajustes para verlo en el Cuadro Dietosintético.')}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* --- 2. GUÍA CLÍNICA DETALLADA (3X MÁS EXTENSA) --- */}
                {helpView === 'detailed' && (
                  <div className="space-y-8 animate-in slide-in-from-right-8">
                    <header>
                      <h4 className="text-2xl font-black text-blue-900 uppercase tracking-tighter">{t('ayuda_d_titulo', 'Guía Clínica: Lógica, Estructura y Función')}</h4>
                      <p className="text-sm text-gray-500">{t('ayuda_d_sub', 'Análisis profundo de la arquitectura nutricional del software.')}</p>
                    </header>

                    <div className="grid grid-cols-1 gap-6">
                      {/* TABS 1 Y 2 */}
                      <div className="p-6 bg-white border-l-4 border-blue-500 rounded-2xl shadow-sm">
                        <h5 className="font-black text-blue-800 uppercase text-sm mb-3">{t('ayuda_d1_t', 'Pestaña 1 y 2: Identificación y Composición')}</h5>
                        <p className="text-xs text-gray-600 leading-relaxed mb-3">
                          {t('ayuda_d1_p', 'El sistema utiliza la **Densidad Corporal** basada en la suma de pliegues cutáneos. Para la población general, aplicamos el algoritmo de **Durnin-Womersley** (Logaritmo de 4 pliegues) para obtener la densidad y posteriormente la **Ecuación de Siri** para el % de grasa.')}
                        </p>
                        <div className="bg-blue-50 p-4 rounded-xl">
                          <p className="text-[10px] font-bold text-blue-700 uppercase mb-2">{t('ayuda_d1_isak_t', 'Módulo ISAK y Somatotipo:')}</p>
                          <p className="text-[10px] text-gray-500">{t('ayuda_d1_isak_p', 'Al activar ISAK, el software ejecuta la fórmula de **Heath-Carter**. Calcula la Endomorfia (adiposidad), Mesomorfia (robustez músculo-esquelética) y Ectomorfia (linealidad), proyectando el punto exacto en la somatocarta para nutrición deportiva avanzada.')}</p>
                        </div>
                      </div>

                      {/* TAB 3 */}
                      <div className="p-6 bg-white border-l-4 border-emerald-500 rounded-2xl shadow-sm">
                        <h5 className="font-black text-emerald-800 uppercase text-sm mb-3">{t('ayuda_d2_t', 'Pestaña 3: Algoritmos de Gasto Energético (GET)')}</h5>
                        <p className="text-xs text-gray-600 leading-relaxed">
                          {t('ayuda_d2_p', 'El **GEB (Gasto Energético Basal)** es el 60-70% de la energía total.')}
                        </p>
                        <ul className="text-[10px] text-gray-500 mt-2 space-y-2 list-disc ml-4">
                          <li><strong>Mifflin-St Jeor:</strong> {t('ayuda_d2_l1', 'Es el estándar de oro actual para pacientes con sobrepeso u obesidad clínica.')}</li>
                          <li><strong>Harris-Benedict:</strong> {t('ayuda_d2_l2', 'Recomendado para atletas por su tendencia a la sobreestimación calórica, lo que previene el catabolismo.')}</li>
                          <li><strong>AF y ETA:</strong> {t('ayuda_d2_l3', 'El factor de actividad se suma porcentualmente. El ETA (Efecto Termogénico) se ajusta según la carga proteica de la dieta.')}</li>
                        </ul>
                      </div>

                      {/* TABS 4 Y 5 */}
                      <div className="p-6 bg-white border-l-4 border-purple-500 rounded-2xl shadow-sm">
                        <h5 className="font-black text-purple-800 uppercase text-sm mb-3">{t('ayuda_d3_t', 'Pestaña 4 y 5: Cuadro Dietosintético y SMAE')}</h5>
                        <p className="text-xs text-gray-600 leading-relaxed mb-3">
                          {t('ayuda_d3_p', 'La lógica se basa en el **Sistema Mexicano de Alimentos Equivalentes (SMAE)**. Cada grupo tiene un aporte fijo de macros ($4, 9, 4$ kcal por gramo de P, L, HC).')}
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="bg-purple-50 p-3 rounded-xl">
                            <p className="text-[10px] font-bold text-purple-700 uppercase">{t('ayuda_d3_a_t', 'Ajuste de Porciones:')}</p>
                            <p className="text-[10px] text-gray-500 italic">{t('ayuda_d3_a_p', 'El botón "Cuadrar" utiliza un motor lógico que busca minimizar el error entre los macros objetivo y los reales, manteniendo el porcentaje de adecuación entre el 95% y 105%.')}</p>
                          </div>
                          <div className="bg-purple-50 p-3 rounded-xl">
                            <p className="text-[10px] font-bold text-purple-700 uppercase">{t('ayuda_d3_b_t', 'Distribución de Tiempos:')}</p>
                            <p className="text-[10px] text-gray-500 italic">{t('ayuda_d3_b_p', 'La App permite repartir los equivalentes en hasta 5 tiempos. La lógica recomienda cargar el 30% en comida, 25% en desayuno/cena y 10% en colaciones.')}</p>
                          </div>
                        </div>
                      </div>

                      {/* SUBTEMA: CEREBRO IA */}
                      <div className="p-8 bg-blue-900 text-white rounded-[3rem] shadow-xl relative overflow-hidden">
                        <Sparkles className="absolute right-6 top-6 w-12 h-12 opacity-20 rotate-12" />
                        <h5 className="font-black uppercase text-lg mb-4 text-blue-300">{t('ayuda_d4_t', 'Subtema: El Cerebro IA (Contexto Clínico)')}</h5>
                        <p className="text-xs opacity-90 leading-relaxed mb-6">
                          {t('ayuda_d4_p', 'El corazón de la V2.8 es la inyección de contexto. Al generar el menú, el software no solo envía "calorías", envía un **Perfil Clínico Integrado**:')}
                        </p>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          {[
                            { t: "Patologías", d: "Diabetes, HTA, Alergias.", claveT: 'ayuda_box_pat', claveD: 'ayuda_box_pat_d' },
                            { t: "Subjetivo", d: "Motivo y metas.", claveT: 'ayuda_box_sub', claveD: 'ayuda_box_sub_d' },
                            { t: "Suplementos", d: "Dosis y porciones.", claveT: 'ayuda_box_sup', claveD: 'ayuda_box_sup_d' },
                            { t: "Recall 24h", d: "Hábitos y gustos.", claveT: 'ayuda_box_rec', claveD: 'ayuda_box_rec_d' }
                          ].map((box, i) => (
                            <div key={i} className="bg-white/10 p-3 rounded-2xl border border-white/10">
                              <p className="font-black text-[10px] text-blue-200 uppercase mb-1">{t(box.claveT, box.t)}</p>
                              <p className="text-[10px] opacity-80 leading-tight">{t(box.claveD, box.d)}</p>
                            </div>
                          ))}
                        </div>
                        <p className="mt-6 text-[11px] font-bold text-blue-200 border-t border-white/10 pt-4">
                          {t('ayuda_d4_p2', 'Lógica de Menú: La IA traduce los equivalentes del SMAE en platillos reales basándose en tu ubicación. Si el cuadro pide 2 eq de cereal y 1 de AOA, la IA sugerirá "2 tortillas con 40g de pollo".')}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* --- 3. TODAS LAS HERRAMIENTAS PLUS (DETALLADO 100%) --- */}
                {helpView === 'plus' && (
                  <div className="space-y-8 animate-in slide-in-from-right-8">
                    <header>
                      <h4 className="text-2xl font-black text-amber-900 uppercase tracking-tighter text-amber-600">{t('ayuda_p_titulo', 'Enciclopedia de Herramientas Plus')}</h4>
                      <p className="text-sm text-gray-500">{t('ayuda_p_sub', 'Dominio total del panel lateral de automatización.')}</p>
                    </header>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="p-5 bg-white border-2 border-red-100 rounded-3xl">
                        <h6 className="font-black text-red-700 uppercase text-xs mb-2 flex items-center"><Scan size={18} className="mr-2" /> {t('ayuda_p_ocr_t', 'OCR Vision IA (Labs)')}</h6>
                        <p className="text-[10px] text-gray-600">{t('ayuda_p_ocr_a', 'Sube fotos de estudios de sangre. La IA extrae Glucosa, Colesterol y Triglicéridos. Presiona')} <strong>"{t('labs_asistente', 'Asistente IA')}"</strong> {t('ayuda_p_ocr_b', 'para generar un análisis de apoyo que el profesional interpreta y valida.')}</p>
                      </div>

                      <div className="p-5 bg-white border-2 border-emerald-100 rounded-3xl">
                        <h6 className="font-black text-emerald-700 uppercase text-xs mb-2 flex items-center"><Dumbbell size={18} className="mr-2" /> Rutinas Cloud Sync</h6>
                        <p className="text-[10px] text-gray-600">{t('ayuda_p_rut_a', 'Crea carpetas (Ej: Tren Superior). El botón')} <strong>"{t('rut_guardar_nube', 'Guardar en la Nube')}"</strong> {t('ayuda_p_rut_b', 'sincroniza tus plantillas con tu Sheets para que aparezcan en todos tus dispositivos.')}</p>
                      </div>

                      <div className="p-5 bg-white border-2 border-green-100 rounded-3xl">
                        <h6 className="font-black text-green-700 uppercase text-xs mb-2 flex items-center"><MessageCircle size={18} className="mr-2" /> {t('ayuda_p_wa_t', 'WhatsApp Integrado')}</h6>
                        <p className="text-[10px] text-gray-600">{t('ayuda_p_wa', 'Envía recordatorios de citas o el plan completo. El sistema descarga el PDF y abre el chat del paciente automáticamente para que solo tengas que adjuntar.')}</p>
                      </div>

                      <div className="p-5 bg-white border-2 border-orange-100 rounded-3xl">
                        <h6 className="font-black text-orange-700 uppercase text-xs mb-2 flex items-center"><ShoppingCart size={18} className="mr-2" /> {t('ayuda_p_super_t', 'Súper Inteligente')}</h6>
                        <p className="text-[10px] text-gray-600">{t('ayuda_p_super_a', 'Extrae ingredientes de los Menús A y B. Organiza por pasillos del súper y estima el')} <strong>{t('ayuda_costo', 'Costo Total')}</strong> {t('ayuda_p_super_b', 'de la despensa semanal según tu ciudad.')}</p>
                      </div>

                      <div className="p-5 bg-white border-2 border-pink-100 rounded-3xl">
                        <h6 className="font-black text-pink-700 uppercase text-xs mb-2 flex items-center"><Tag size={18} className="mr-2" /> {t('ayuda_p_marcas_t', 'Inyector de Marcas')}</h6>
                        <p className="text-[10px] text-gray-600">{t('ayuda_p_marcas', 'Selecciona marcas específicas (Ej: Salmas, Susalia). La IA recibirá estas marcas como **restricción obligatoria** al redactar los ingredientes del menú.')}</p>
                      </div>

                      <div className="p-5 bg-white border-2 border-rose-100 rounded-3xl">
                        <h6 className="font-black text-rose-700 uppercase text-xs mb-2 flex items-center"><Bookmark size={18} className="mr-2" /> {t('ayuda_p_rec_t', 'Recetario Privado')}</h6>
                        <p className="text-[10px] text-gray-600">{t('ayuda_p_rec', 'Guarda tus recetas estrella. Actívalas antes de generar la dieta para que la IA las incluya como la base del plan de ese día.')}</p>
                      </div>

                      <div className="p-5 bg-white border-2 border-slate-100 rounded-3xl">
                        <h6 className="font-black text-slate-700 uppercase text-xs mb-2 flex items-center"><Clock size={18} className="mr-2" /> R24H (Recall 24h)</h6>
                        <p className="text-[10px] text-gray-600">{t('ayuda_p_r24_a', 'Ingresa los hábitos reales del paciente. Al presionar')} <strong>"{t('ayuda_p_r24_strong_txt', 'Forzar Menú')}"</strong>{t('ayuda_p_r24_b', ', la IA ajusta los equivalentes SMAE a los horarios y gustos registrados.')}</p>
                      </div>

                      <div className="p-5 bg-white border-2 border-emerald-50 rounded-3xl shadow-inner">
                        <h6 className="font-black text-emerald-800 uppercase text-xs mb-2 flex items-center"><DollarSign size={18} className="mr-2" /> {t('ayuda_p_cob_t', 'Cobranza y Finanzas')}</h6>
                        <p className="text-[10px] text-gray-600">{t('ayuda_p_cob', 'Registra montos, métodos y estados de pago. Se conecta con el dashboard del historial para ver tus ingresos totales del mes.')}</p>
                      </div>

                      <div className="p-5 bg-white border-2 border-purple-100 rounded-3xl">
                        <h6 className="font-black text-purple-700 uppercase text-xs mb-2 flex items-center"><CalendarDays size={18} className="mr-2" /> {t('ayuda_p_agenda_t', 'Agenda y Calendario')}</h6>
                        <p className="text-[10px] text-gray-600">{t('ayuda_p_agenda', 'Gestiona citas próximas. El sistema lee el historial y te muestra una lista cronológica de tus pacientes agendados.')}</p>
                      </div>

                      <div className="p-5 bg-white border-2 border-blue-50 rounded-3xl">
                        <h6 className="font-black text-blue-700 uppercase text-xs mb-2 flex items-center"><UserSearch size={18} className="mr-2" /> {t('ayuda_p_busca_t', 'Buscador Predictivo')}</h6>
                        <p className="text-[10px] text-gray-600">{t('ayuda_p_busca', "Al escribir en 'Nombre', el sistema sugiere pacientes previos. Al seleccionar uno, carga toda su historia clínica e ISAK al instante.")}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer Modal Unificado */}
              <div className="bg-emerald-50 p-5 border-t border-emerald-100 flex justify-between items-center shrink-0">
                <div className="flex items-center text-emerald-800 text-[10px] font-bold uppercase tracking-widest">
                  <Sparkles size={14} className="mr-2" /> COCONUT AGENCY &copy; 2026 Nutri Health V2.8 PRO
                </div>
                <button onClick={() => setShowHelpModal(false)} className="px-8 py-2.5 bg-emerald-950 text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-emerald-900 transition-all shadow-lg active:scale-95">
                  {t('ayuda_cerrar', 'Cerrar Manual de Usuario')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MAIN CONTENT */}
        <main className="flex-1 flex flex-col h-full overflow-hidden w-full relative bg-gray-50/50">

          {/* BANNER DE PRUEBA (arreglo #5): los días restantes SIEMPRE a la
              vista, no escondidos tras un botón de 24 px. */}
          {infoAcceso?.tipo === 'trial' && typeof diasTrialRestantes === 'number' && (
            <div className="bg-gradient-to-r from-amber-400 to-orange-400 text-amber-950 px-4 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-bold shrink-0 z-20">
              <span>{t('banner_trial_1', 'Estás en tu prueba gratuita: te quedan')} <strong className="font-black">{diasTrialRestantes} {diasTrialRestantes === 1 ? t('banner_dia', 'día') : t('banner_dias', 'días')}</strong>{t('banner_trial_2', '. Tu prueba incluye el plan Estándar; las herramientas Plus se activan al contratar el plan Plus.')}</span>
              <button onClick={() => setShowPlanesModal(true)} className="px-3 py-1 bg-white/90 hover:bg-white text-amber-900 rounded-full text-[11px] font-black shadow-sm transition-colors">{t('banner_ver_planes', 'Ver planes')}</button>
              {/* Ronda 2 (N12): si la prueba está por vencer y hay captura
                  sin guardar, se avisa AQUÍ, antes del callejón del muro. */}
              {formDirty && diasTrialRestantes <= 2 && (
                <span className="w-full font-black text-amber-900 inline-flex items-center justify-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0" />{t('banner_sin_guardar', 'Tienes cambios sin guardar en esta consulta: guárdalos antes de que termine tu prueba.')}</span>
              )}
            </div>
          )}

          {/* MODO OFFLINE: estado de conexión y de sincronización de
              registros, siempre a la vista cuando hay algo que saber
              (sin conexión, subiendo, o con pendientes en el aparato). */}
          {(!enLinea || regSync.sincronizando || regSync.pendientes > 0) && (
            <div className={`px-4 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-bold shrink-0 z-20 ${!enLinea ? 'bg-slate-700 text-white' : regSync.sincronizando ? 'bg-sky-100 text-sky-900' : 'bg-amber-100 text-amber-900'}`}>
              {!enLinea ? (
                <span className="inline-flex items-center gap-1.5"><WifiOff className="w-3.5 h-3.5 shrink-0" />{t('banner_offline', 'Sin conexión: puedes seguir trabajando. Todo se guarda en este dispositivo y se sube solo cuando vuelva tu conexión.')}</span>
              ) : regSync.sincronizando ? (
                <span className="inline-flex items-center gap-1.5"><CloudUpload className="w-3.5 h-3.5 shrink-0" />{t('banner_sync', 'Sincronizando tus registros con tu nube…')}</span>
              ) : (
                <span className="inline-flex items-center gap-1.5"><Hourglass className="w-3.5 h-3.5 shrink-0" />{t('banner_pendientes', { defaultValue: '{{n}} {{txt}} en este dispositivo, {{pend}} de subir. Se reintenta solo.', n: regSync.pendientes, txt: regSync.pendientes === 1 ? t('banner_reg_guardado', 'registro guardado') : t('banner_regs_guardados', 'registros guardados'), pend: regSync.pendientes === 1 ? t('banner_pendiente', 'pendiente') : t('banner_pendientes_pl', 'pendientes') })}</span>
              )}
            </div>
          )}

          {/* HEADER MOBILE */}
          <header className="bg-white shadow-sm px-4 py-2.5 flex items-center justify-between lg:hidden shrink-0 z-10 relative border-b border-gray-100">
            <div className="flex items-center">
              <button onClick={() => setIsMobileMenuOpen(true)} className="text-gray-500 hover:text-emerald-600 p-1">
                <Menu className="w-5 h-5" />
              </button>
              <span className="ml-2 font-bold text-gray-800 text-base flex items-center">
                Nutri Health
                <span className="ml-2 bg-emerald-100 text-emerald-800 text-[10px] px-1.5 py-0.5 rounded font-mono">{displayId}</span>
              </span>
            </div>
            <div className="flex items-center space-x-1">
              <button onClick={() => setIsRightDrawerOpen(!isRightDrawerOpen)} className={`p-1.5 rounded-md border border-gray-100 transition-colors ${isRightDrawerOpen ? 'bg-emerald-100 text-emerald-700' : 'text-gray-500 hover:text-emerald-600 bg-gray-50'}`} title={t('titulo_plus_consulta', 'Plus de Consulta')}>
                {isRightDrawerOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
              </button>

              {/* BOTÓN MINI CALENDARIO (MÓVIL) — arreglo #9: abierto para
                  todos los planes; arreglo #15: sin punto pulsante eterno,
                  el punto fijo solo aparece si HOY hay citas. */}
              <button
                onClick={() => setShowMiniCalendar(true)}
                className="p-1.5 rounded-md border transition-colors relative bg-gray-50 text-gray-500 hover:text-purple-600 border-gray-100"
                title={t('titulo_citas_cal', 'Citas y Calendario')}
              >
                <CalendarDays className="w-4 h-4" />
                {citasDeHoy.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-amber-500 border border-white"></span>
                )}
              </button>

              {/* Arreglo #4: cobrar con TEXTO, no solo un icono «$» */}
              <button onClick={() => setShowFinanceModal(true)} className="flex items-center gap-1 px-2 py-1.5 bg-green-600 text-white rounded-md text-[11px] font-black shadow-sm" title={t('titulo_cobrar', 'Cobrar la consulta')}>
                <DollarSign className="w-4 h-4" /> {t('ui_cobrar', 'Cobrar')}
              </button>
              <button onClick={openSettings} className="text-gray-500 hover:text-emerald-600 p-1.5 bg-gray-50 rounded-md border border-gray-100">
                <Settings className="w-4 h-4" />
              </button>
              <button onClick={() => setShowHistoryModal(true)} className="text-gray-500 hover:text-blue-600 p-1.5 bg-gray-50 rounded-md border border-gray-100">
                <UserSearch className="w-4 h-4" />
              </button>
              <button onClick={toggleFullScreen} className="text-gray-500 hover:text-emerald-600 p-1.5 bg-gray-50 rounded-md border border-gray-100">
                {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>
            </div>
          </header>

          {/* TOP BAR / PATIENT SUMMARY (ESCRITORIO) */}
          <div className="bg-white shadow-sm border-b px-6 py-2.5 hidden lg:flex items-center justify-between shrink-0 z-10 relative">
            <div className="flex items-center space-x-5 text-xs">
              <span className="font-semibold text-gray-800 flex items-center">
                <User className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                {patient.nombre || t('top_paciente_nuevo', 'Paciente Nuevo')}
              </span>
              <span className="bg-emerald-50 text-emerald-700 font-mono px-2 py-0.5 rounded border border-emerald-200 text-[10px] font-bold flex items-center tracking-widest">
                <FileText className="w-3 h-3 mr-1" /> {displayId}
              </span>
              <span className="text-gray-500">{t('top_edad', 'Edad:')} {patient.edad === '' || patient.edad === null ? '—' : patient.edad}</span>
              <span className="text-gray-500">{t('top_peso', 'Peso:')} {patient.peso === '' || patient.peso === null ? t('top_sin_capturar', 'sin capturar') : `${patient.peso} kg`}</span>
              <span className="text-gray-500">GET: <strong className="text-emerald-600">{faltanDatosBase ? '—' : `${energy.get.toFixed(0)} kcal`}</strong></span>
            </div>
            <div className="flex items-center space-x-3">

              <button onClick={() => setIsRightDrawerOpen(!isRightDrawerOpen)} className={`flex items-center justify-center p-1.5 rounded-md border border-gray-200 transition-colors ${isRightDrawerOpen ? 'bg-emerald-100 text-emerald-700 border-emerald-300 shadow-inner' : 'text-gray-500 hover:text-emerald-600 bg-gray-50'}`} title={t('titulo_plus_consulta', 'Plus de Consulta')}>
                {isRightDrawerOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
              </button>

              {/* BOTÓN MINI CALENDARIO (ESCRITORIO) — arreglos #9 y #15:
                  abierto para todos; punto fijo solo si hoy hay citas. */}
              <button
                onClick={() => setShowMiniCalendar(true)}
                className="flex items-center justify-center p-1.5 rounded-md border transition-colors relative bg-gray-50 text-gray-500 hover:text-purple-600 border-gray-200"
                title={t('titulo_citas_cal', 'Citas y Calendario')}
              >
                <CalendarDays className="w-4 h-4" />
                {citasDeHoy.length > 0 && (
                  <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-500 border border-white"></span>
                )}
              </button>

              {/* Arreglo #4: cobrar con TEXTO, no solo un icono «$» */}
              <button onClick={() => setShowFinanceModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white rounded-md text-xs font-black hover:bg-green-700 shadow-sm transition-colors" title={t('titulo_cobrar', 'Cobrar la consulta')}>
                <DollarSign className="w-4 h-4" /> {t('ui_cobrar', 'Cobrar')}
              </button>
              <button onClick={openSettings} className="flex items-center justify-center p-1.5 text-gray-500 hover:text-emerald-600 bg-gray-50 rounded-md border border-gray-200" title={t('titulo_ajustes', 'Ajustes')}>
                <Settings className="w-4 h-4" />
              </button>
              <button onClick={() => setShowHistoryModal(true)} className="flex items-center justify-center p-1.5 text-gray-500 hover:text-blue-600 bg-gray-50 rounded-md border border-gray-200" title={t('titulo_historial', 'Historial')}>
                <UserSearch className="w-4 h-4" />
              </button>
              <button onClick={toggleFullScreen} className="flex items-center justify-center p-1.5 text-gray-500 hover:text-emerald-600 bg-gray-50 rounded-md border border-gray-200">
                {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* DYNAMIC CONTENT AREA */}
          <div id="main-scroll-area" className="flex-1 overflow-auto scroll-smooth w-full">
            <div className="max-w-[1200px] mx-auto w-full transition-all duration-300 nh-px nh-py">
              {/* BORRADOR RECUPERABLE (arreglo #2) */}
              {borradorRecuperable && (
                <div className="mb-3 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm">
                  <p className="text-xs font-bold text-amber-800 flex-1">
                    {t('borr_tienes', 'Tienes un borrador sin guardar de')} <span className="font-black">{borradorRecuperable.formulario?.patient?.nombre || t('borr_un_paciente', 'un paciente')}</span>
                    {borradorRecuperable.guardadoEn ? t('borr_interrumpido', { defaultValue: ' (interrumpido el {{fecha}})', fecha: formatoFechaLegible(borradorRecuperable.guardadoEn) }) : ''}{t('borr_sigues', '. ¿Quieres seguir donde ibas?')}
                  </p>
                  <div className="flex gap-2 shrink-0">
                    <button onClick={recuperarBorrador} className="px-3 py-2 bg-amber-500 text-white rounded-xl text-[11px] font-black uppercase hover:bg-amber-600 transition-colors">{t('borr_recuperar', 'Recuperar borrador')}</button>
                    <button onClick={descartarBorrador} className="px-3 py-2 bg-white border border-amber-200 text-amber-700 rounded-xl text-[11px] font-black uppercase hover:bg-amber-100 transition-colors">{t('borr_descartar', 'Descartar')}</button>
                  </div>
                </div>
              )}
              {/* AVISO DE CAMBIOS SIN GUARDAR + GUARDAR A UN TOQUE (arreglo #2) */}
              {formDirty && !borradorRecuperable && (
                <div className="mb-3 bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-2.5 flex items-center gap-3 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                  <p className="text-xs font-bold text-emerald-800 flex-1">{t('dirty_texto', 'Tienes cambios sin guardar en esta consulta. Tu borrador se guarda solo en este dispositivo, pero aún no está en tu nube.')}</p>
                  <button onClick={handleSave} disabled={isSaving} className="px-3 py-2 bg-emerald-600 text-white rounded-xl text-[11px] font-black uppercase hover:bg-emerald-700 transition-colors shrink-0 flex items-center gap-1.5">
                    {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} {t('btn_guardar_paciente', 'Guardar Paciente')}
                  </button>
                </div>
              )}
              {/* PANTALLA DE INICIO (ronda 4, punto 4): al entrar se ve
                  el día, no el formulario: citas de hoy, buscador,
                  paciente nuevo a un toque y el tablero. El expediente
                  completo sigue a un toque, en el menú lateral. */}
              {activeTab === 'inicio' && (
                <div className="space-y-3 animate-in fade-in">
                  <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100">
                    <h2 className="text-xl font-black text-gray-800">{t('home_hola', 'Hola')}{professionalName && professionalName !== 'EL NUTRIÓLOGO' ? `, ${professionalName}` : ''}</h2>
                    <p className="text-xs font-medium text-gray-500 mt-0.5">{t('home_subtitulo', 'Este es el resumen de tu consulta hoy.')}</p>
                    <div className="flex flex-col sm:flex-row gap-2 mt-4">
                      <button
                        onClick={() => setShowNewConfirm(true)}
                        className="flex-1 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-sm shadow-md flex items-center justify-center gap-2 transition-colors"
                      >
                        <PlusCircle className="w-5 h-5" /> {t('ui_nuevo_paciente', 'Nuevo Paciente')}
                      </button>
                      <div className="relative flex-1">
                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                          <Search className="w-4 h-4 text-emerald-500" />
                        </div>
                        <input
                          type="text"
                          value={busquedaInicio}
                          onChange={(e) => setBusquedaInicio(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') { setHistorySearchTerm(busquedaInicio); setShowHistoryModal(true); } }}
                          placeholder={t('home_buscar', 'Buscar paciente por nombre, fecha, folio o teléfono…')}
                          className="w-full h-full pl-11 pr-4 py-3 border-2 border-gray-100 rounded-2xl focus:border-emerald-500 focus:ring-0 text-sm shadow-sm font-medium"
                        />
                      </div>
                      <button
                        onClick={() => { setHistorySearchTerm(busquedaInicio); setShowHistoryModal(true); }}
                        className="px-5 py-3 bg-white border-2 border-emerald-600 text-emerald-700 rounded-2xl font-black text-sm hover:bg-emerald-50 transition-colors"
                      >
                        {t('home_buscar_btn', 'Buscar')}
                      </button>
                    </div>
                    {/* Ronda 8 (punto 3): practicar sin riesgo, a un toque
                        desde el Inicio — el ejemplo no cuenta en finanzas
                        ni en exportaciones. */}
                    <button
                      onClick={crearPacientePractica}
                      className="mt-2 w-full py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-2xl font-black text-xs flex items-center justify-center gap-2 transition-colors"
                    >
                      <FlaskConical className="w-4 h-4" /> {historyData.some(esRegistroPractica) ? t('practica_abrir', 'Abrir práctica') : t('practica_btn', 'Paciente de práctica')}
                    </button>
                  </div>

                  <BusinessDashboard historyData={historyData} historialParcial={!historialListo} />

                  <div className="bg-purple-50 border border-purple-100 rounded-2xl p-4">
                    <p className="text-[10px] font-black uppercase tracking-widest text-purple-700 mb-2 flex items-center">
                      <CalendarDays className="w-3.5 h-3.5 mr-1.5" /> {t('home_citas_hoy', 'Citas de hoy')} · {formatoFechaLegible(hoyISOValor)}
                    </p>
                    {citasDeHoy.length === 0 ? (
                      <p className="text-xs font-medium text-purple-900/60">{t('home_sin_citas', 'No tienes citas para hoy.')}</p>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {citasDeHoy.map((c, i) => (
                          <div key={i} className="flex items-center justify-between bg-white rounded-xl px-3 py-2 border border-purple-100">
                            <button onClick={() => solicitarCargaPaciente(c.registro, false)} className="text-xs font-bold text-gray-700 text-left">
                              {c.registro.nombre || c.registro.Nombre || 'Paciente'}
                              <span className="text-purple-600 font-black ml-2">{c.extras.agendaTime || t('hist_sin_hora', 'Sin hora')}</span>
                            </button>
                            <button
                              onClick={() => reagendarPaciente(c.registro)}
                              className="px-3 py-1.5 bg-purple-600 text-white rounded-lg text-[10px] font-black uppercase hover:bg-purple-700 transition-colors shrink-0"
                            >
                              {t('home_reagendar', 'Reagendar')}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {(() => {
                    const pendientesCobro = cobrosPendientesDe(historyData);
                    if (pendientesCobro.length === 0) return null;
                    const totalPorCobrar = pendientesCobro.reduce((acc, x) => acc + (parseFloat(x.finance.monto) || 0), 0);
                    return (
                      <button
                        onClick={() => { setCobranzaAbierta(true); setShowHistoryModal(true); }}
                        className="w-full bg-orange-50 border border-orange-200 rounded-2xl p-4 flex items-center justify-between hover:border-orange-300 transition-colors"
                      >
                        <span className="text-xs font-black text-orange-700 flex items-center">
                          <Wallet className="w-4 h-4 mr-2" /> {t('cob_banner', { defaultValue: 'Cobranza pendiente: {{n}} {{cobro}} · ${{total}} MXN por cobrar', n: pendientesCobro.length, cobro: pendientesCobro.length === 1 ? t('cob_cobro', 'cobro') : t('cob_cobros', 'cobros'), total: totalPorCobrar.toFixed(2) })}
                        </span>
                        <ChevronRight className="w-4 h-4 text-orange-400" />
                      </button>
                    );
                  })()}

                  {historyData.length > 0 && (
                    <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                      <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-2">{t('home_recientes', 'Pacientes recientes')}</p>
                      <div className="flex flex-col divide-y divide-gray-50">
                        {(() => {
                          const unicos = new Map();
                          historyData.forEach(p => {
                            const clave = p.pacienteUid || p.paciente_uid || (p.nombre || p.Nombre || t('sin_nombre', 'Sin Nombre')).trim().toLowerCase();
                            if (!unicos.has(clave)) unicos.set(clave, p);
                          });
                          return Array.from(unicos.values()).slice(0, 6).map((p, i) => (
                            <div key={i} className="flex items-center justify-between py-2">
                              <span className="text-sm font-bold text-gray-700">{p.nombre || p.Nombre || t('sin_nombre', 'Sin Nombre')}</span>
                              <button onClick={() => solicitarCargaPaciente(p, false)} className="px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-lg text-[11px] font-black hover:bg-emerald-100 transition-colors">{t('home_abrir', 'Abrir')}</button>
                            </div>
                          ));
                        })()}
                      </div>
                    </div>
                  )}
                </div>
              )}
              {/* INGRESOS A LA VISTA (arreglo #4): el tablero ya no vive solo
                  dentro del modal Historial; también está en la pantalla
                  principal, en la pestaña de Historia Clínica. */}
              {activeTab === 'historia' && <BusinessDashboard historyData={historyData} historialParcial={!historialListo} />}
              {activeTab === 'historia' && renderHistoria()}
              {activeTab === 'antropo' && renderAntropometria()}
              {activeTab === 'get' && renderGET()}
              {activeTab === 'cuadro' && renderCuadroDietosintetico()}
              {activeTab === 'distribucion' && renderDistribucion()}
              {activeTab === 'menu' && renderMenuYNotas()}
              {activeTab === 'formularios' && (
                <GoogleFormsView
                  supabase={supabase}
                  userId={userId}
                  historyData={historyData}
                  onVolver={() => setActiveTab('inicio')}
                />
              )}
            </div>
          </div>
        </main>

        {/* OVERLAY SIDEBAR DERECHO (MOBILE) */}
        {isRightDrawerOpen && (
          <div className="fixed inset-0 bg-black/30 z-30 lg:hidden backdrop-blur-sm" onClick={() => setIsRightDrawerOpen(false)}></div>
        )}

        {/* SIDEBAR DERECHO (HERRAMIENTAS EXTRA INYECTADAS) */}
        <aside className={`fixed inset-y-0 right-0 w-80 max-w-[88vw] bg-white shadow-2xl border-l border-gray-200 transform transition-transform duration-300 ease-in-out z-40 flex flex-col ${isRightDrawerOpen ? 'translate-x-0' : 'translate-x-full'}`}>
          {/* El encabezado es el contexto de posición del panel de
              suscripción (relative): el panel se ancla al borde derecho
              del drawer completo, no al botón «Mi plan». Anclarlo al botón
              (que vive a la izquierda del encabezado) lo hacía desbordar
              ~131 px a la izquierda del drawer, y al cerrarse el drawer
              esa rebanada quedaba visible, partida, en el borde derecho
              de la pantalla (reporte de Alex, 2026-12-27). */}
          <div className="relative p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/80 shrink-0">
            <div className="flex items-center text-gray-800 font-black tracking-wide text-sm">
              <Sparkles className="w-4 h-4 mr-2 text-emerald-600" />
              {/* BLOQUE DINÁMICO: GESTIÓN DE SUSCRIPCIÓN */}
              <div className="ml-3">
                {/* Botón «Mi plan» (ronda 2, N15: antes un círculo «S» sin explicación) */}
                <button
                  onClick={() => setMostrarInfoTrial(!mostrarInfoTrial)}
                  className="px-3 py-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-xs whitespace-nowrap shadow-md hover:scale-105 transition-transform"
                >
                  {t('drawer_mi_plan', 'Mi plan')}
                </button>

                {/* Ventana de información / selección */}
                {mostrarInfoTrial && (
                  <div className="absolute top-full right-4 mt-2 w-64 max-w-[calc(100%-2rem)] bg-white border border-emerald-200 rounded-2xl shadow-2xl p-5 z-50 animate-in fade-in zoom-in-95">
                    <p className="text-xs font-black text-emerald-900 uppercase tracking-widest mb-2 border-b border-emerald-100 pb-1 text-center">
                      {t('drawer_tu_suscripcion', 'Tu Suscripción')}
                    </p>

                    {suscripcionActiva ? (
                      /* --- VISTA: USUARIO PRO (PAGADO) --- */
                      <div className="flex flex-col animate-in fade-in duration-300">
                        <div className="bg-emerald-50 rounded-xl p-3 text-center mb-3 border border-emerald-100">
                          <p className="text-xs font-black text-emerald-600 uppercase tracking-tighter">{t('drawer_plan_activo', 'Plan Activo')}</p>
                          <p className="text-xs font-black text-gray-800 uppercase line-clamp-1">{nombrePlanVisible(planActual, infoAcceso)}</p>
                        </div>

                        {esContextoPlay ? (
                          <p className="text-xs text-gray-600 text-center leading-snug font-medium">{t('aviso_play', 'En la aplicación las suscripciones estarán disponibles muy pronto. Gracias por tu paciencia.')}</p>
                        ) : (
                          <>
                        <div className="flex flex-col gap-2">
                          <button
                            onClick={() => window.open('https://www.mercadopago.com.mx/subscriptions', '_blank')}
                            className="w-full bg-gray-900 text-white py-2.5 rounded-xl text-xs font-black hover:bg-gray-800 transition-colors uppercase"
                          >
                            {t('drawer_cambiar_plan', 'Cambiar Plan')}
                          </button>

                          <button
                            onClick={() => window.open('https://www.mercadopago.com.mx/subscriptions', '_blank')}
                            className="w-full bg-white text-red-500 border border-red-100 py-2.5 rounded-xl text-xs font-black hover:bg-red-50 transition-colors uppercase"
                          >
                            {t('drawer_cancelar_sus', 'Cancelar Suscripción')}
                          </button>
                        </div>

                        <p className="text-xs text-gray-400 mt-3 text-center leading-tight uppercase font-bold">
                          {t('drawer_gestiona_1', 'Gestiona tus pagos en')} <br /> {t('drawer_gestiona_2', 'el portal de Mercado Pago')}
                        </p>
                          </>
                        )}
                      </div>
                    ) : (
                      /* --- VISTA: USUARIO EN TRIAL (SIN PAGO) --- */
                      <div className="flex flex-col animate-in fade-in duration-300">
                        <p className="text-xs text-gray-600 mt-2 font-medium text-center">
                          {t('drawer_trial_1', 'Te quedan')} <strong className="text-emerald-600 text-xl mx-1">{diasTrialRestantes}</strong> {t('drawer_dias_prueba', 'días de prueba.')}
                        </p>
                        <p className="text-[11px] text-gray-500 font-medium text-center mt-1 leading-snug">
                          {t('drawer_trial_2', 'Tu prueba incluye el plan Estándar; las herramientas Plus se activan al contratar el plan Plus.')}
                        </p>

                        {esContextoPlay ? (
                          <p className="text-xs text-gray-600 text-center leading-snug font-medium mt-4">{t('aviso_play', 'En la aplicación las suscripciones estarán disponibles muy pronto. Gracias por tu paciencia.')}</p>
                        ) : (
                          <>
                        <div className="flex flex-col gap-2 mt-4">
                          <a
                            href={usuarioEmail ? `https://www.mercadopago.com.mx/subscriptions/checkout?preapproval_plan_id=f79c4a0f10094a1599596b6881167b68&payer_email=${encodeURIComponent(usuarioEmail)}` : "https://www.mercadopago.com.mx/subscriptions/checkout?preapproval_plan_id=f79c4a0f10094a1599596b6881167b68"}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-center w-full bg-gray-50 text-gray-700 border border-gray-200 py-2.5 rounded-xl text-xs font-black hover:bg-gray-100 transition-colors uppercase"
                          >
                            {t('drawer_plan_estandar', 'Plan Estándar ($399)')}
                          </a>

                          <a
                            href={usuarioEmail ? `https://www.mercadopago.com.mx/subscriptions/checkout?preapproval_plan_id=2d6a32fbd9fb4af180556bec8af93e60&payer_email=${encodeURIComponent(usuarioEmail)}` : "https://www.mercadopago.com.mx/subscriptions/checkout?preapproval_plan_id=2d6a32fbd9fb4af180556bec8af93e60"}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-center w-full bg-emerald-600 text-white py-2.5 rounded-xl text-xs font-black hover:bg-emerald-700 transition-colors shadow-md border border-emerald-500 uppercase"
                          >
                            {t('drawer_plan_plus', 'Adquirir Plan Plus ($799)')}
                          </a>
                        </div>

                        <p className="text-xs text-gray-400 mt-3 text-center leading-tight">
                          {t('drawer_acceso_1', 'El acceso se desbloquea')} <br /> {t('drawer_acceso_2', 'automáticamente al pagar.')}
                        </p>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
              {/* FIN DEL BLOQUE ACTUALIZADO */}

            </div>
            <button onClick={() => setIsRightDrawerOpen(false)} className="text-gray-400 hover:text-red-500 transition-colors p-1 bg-white rounded shadow-sm border border-gray-200">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Estado de sincronización de la biblioteca (ronda 2, N5):
              visible solo cuando hay algo que saber o decidir. */}
          {biblioSync.estado !== 'ok' && (
            <div className={`px-4 py-2.5 text-[11px] font-bold border-b shrink-0 ${biblioSync.estado === 'conflicto' ? 'bg-red-50 text-red-800 border-red-200' : biblioSync.estado === 'pendiente' ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-sky-50 text-sky-800 border-sky-200'}`}>
              <p className="flex items-center gap-1.5">{biblioSync.estado === 'guardando' ? <CloudUpload className="w-3.5 h-3.5 shrink-0" /> : biblioSync.estado === 'conflicto' ? <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> : <Hourglass className="w-3.5 h-3.5 shrink-0" />}<span>{biblioSync.mensaje}</span></p>
              {biblioSync.estado === 'conflicto' && (
                <div className="flex gap-2 mt-2">
                  <button onClick={() => resolverConflictoBiblioteca(false)} className="flex-1 px-2 py-1.5 bg-red-600 text-white rounded-lg text-[11px] font-black">{t('biblio_queda_dispositivo', 'Queda lo de este dispositivo')}</button>
                  <button onClick={() => resolverConflictoBiblioteca(true)} className="flex-1 px-2 py-1.5 bg-white border border-red-300 text-red-700 rounded-lg text-[11px] font-black">{t('biblio_queda_nube', 'Queda lo de la nube')}</button>
                </div>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-gray-50/50">

            {/* TOOL 1: GRÁFICAS */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <button onClick={() => toggleTool('graficas')} className="w-full p-3 flex justify-between items-center hover:bg-gray-50 transition-colors">
                <span className="font-bold text-sm text-gray-700 flex items-center">
                  <LineChart className="w-4 h-4 mr-2 text-blue-500" /> {t('tool_evolucion', 'Evolución')}
                  <span className="bg-gradient-to-r from-amber-400 to-orange-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm flex items-center ml-2">Plus</span>
                </span>
                {!hasPlusPlan ? <Lock className="w-4 h-4 text-gray-400" /> : (expandedTool === 'graficas' ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />)}
              </button>
              {expandedTool === 'graficas' && (
                <div className="p-3 border-t border-gray-100 bg-gray-50/50 text-xs">
                  {historyData.filter(h => patient.nombre && ((pacienteUidActual && (h.pacienteUid || h.paciente_uid) === pacienteUidActual) || (h.Nombre || h.nombre || h.Name)?.toLowerCase() === patient.nombre?.toLowerCase())).length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-gray-500 mb-2">{t('tool_pesos', 'Pesos históricos registrados:')}</p>
                      {historyData.filter(h => patient.nombre && ((pacienteUidActual && (h.pacienteUid || h.paciente_uid) === pacienteUidActual) || (h.Nombre || h.nombre || h.Name)?.toLowerCase() === patient.nombre?.toLowerCase())).map((h, i) => (
                        <div key={i} className="flex justify-between items-center bg-white p-2 border border-gray-200 rounded-lg shadow-sm hover:border-blue-300">
                          <span className="font-medium text-gray-600 flex items-center"><CalendarDays className="w-3 h-3 mr-1.5 text-gray-400" /> {h.Fecha || h.fecha}</span>
                          <span className="font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">{h.Peso || h.peso} kg</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-5 text-gray-400 border border-dashed border-gray-300 rounded-lg bg-white">
                      <LineChart className="w-6 h-6 mx-auto mb-2 text-gray-300" />
                      {t('tool_sin_pesos', 'Sin historial de pesajes.')}<br />{t('tool_guarda_primero', 'Guarda a este paciente primero.')}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* TOOL 2: LABS Y OCR */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <button onClick={() => toggleTool('labs')} className="w-full p-3 flex justify-between items-center hover:bg-gray-50 transition-colors">
                <span className="font-bold text-sm text-gray-700 flex items-center">
                  <TestTube className="w-4 h-4 mr-2 text-red-500" /> {t('tool_labs', 'Labs y OCR')}
                  <span className="bg-gradient-to-r from-amber-400 to-orange-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm flex items-center ml-2">Plus</span>
                </span>
                {!hasPlusPlan ? <Lock className="w-4 h-4 text-gray-400" /> : (expandedTool === 'labs' ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />)}
              </button>
              {expandedTool === 'labs' && (
                <div className="p-3 border-t border-gray-100 bg-red-50/30 text-xs space-y-2">
                  <div className="mb-3 flex gap-2">
                    <label className={`flex-1 py-2 bg-red-100 text-red-700 rounded-md font-bold text-center cursor-pointer hover:bg-red-200 transition-colors text-xs flex flex-col justify-center items-center shadow-sm gap-0.5${!enLinea ? ' opacity-50 pointer-events-none' : ''}`}>
                      <span className="flex items-center">
                        {isScanningOCR ? <Loader2 className="w-3 h-3 animate-spin mr-1.5" /> : <Scan className="w-3 h-3 mr-1.5" />}
                        {isScanningOCR ? t('labs_escaneando', 'Escaneando...') : t('labs_subir', 'Subir PDF/Foto')}
                      </span>
                      {/* Ronda 6 (punto 10) + Ronda 8 (punto 8): el OCR
                          avisa antes del toque que necesita internet, con
                          el aviso que reacciona a la conexión real. */}
                      <AvisoInternet />
                      <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleFileUploadOCR} disabled={isScanningOCR || !enLinea} />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-500">{t('labs_glucosa', 'Glucosa (mg/dL)')}</label>
                      <input type="number" placeholder="Ej. 95" value={extras.labs.glucosa} onChange={(e) => handleExtrasChange('glucosa', e.target.value, true)} className="mt-1 p-2 border rounded shadow-inner w-full bg-white" />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-500">{t('labs_colesterol', 'Colest. (mg/dL)')}</label>
                      <input type="number" placeholder="Ej. 180" value={extras.labs.colesterol} onChange={(e) => handleExtrasChange('colesterol', e.target.value, true)} className="mt-1 p-2 border rounded shadow-inner w-full bg-white" />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-500">{t('labs_trigliceridos', 'Triglicéridos (mg/dL)')}</label>
                    <input type="number" placeholder="Ej. 120" value={extras.labs.trigliceridos} onChange={(e) => handleExtrasChange('trigliceridos', e.target.value, true)} className="mt-1 p-2 border rounded shadow-inner w-full bg-white" />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-500">{t('labs_otras', 'Otras notas')}</label>
                    <textarea placeholder={t('labs_ph', 'Valores adicionales...')} value={extras.labs.notas} onChange={(e) => handleExtrasChange('notas', e.target.value, true)} className="mt-1 p-2 border rounded shadow-inner w-full resize-none h-16 bg-white"></textarea>
                  </div>
                  <button onClick={handleAnalyzeLabsAI} disabled={isAnalyzingLabs || !enLinea} className={`w-full py-2 bg-red-600 text-white font-bold rounded border hover:bg-red-700 flex flex-col justify-center items-center transition-colors shadow-sm mt-2 gap-0.5${!enLinea ? ' opacity-50 cursor-not-allowed' : ''}`}>
                    <span className="flex items-center">{isAnalyzingLabs ? <Loader2 className="w-3 h-3 animate-spin mr-1.5" /> : <Sparkles className="w-3 h-3 mr-1.5" />} {t('labs_asistente', 'Asistente IA')}</span>
                    <AvisoInternet />
                  </button>
                  {extras.labsFeedback && (
                    <div className="mt-3 p-3 bg-white border border-red-100 rounded-lg text-gray-800 shadow-sm leading-relaxed border-l-2 border-l-red-500">
                      <p className="font-bold text-red-800 mb-1 text-[10px] uppercase tracking-wider">{t('labs_resultado', 'Resultado Clínico:')}</p>
                      {extras.labsFeedback}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* TOOL 3: AGENDA RÁPIDA */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <button onClick={() => toggleTool('agenda')} className="w-full p-3 flex justify-between items-center hover:bg-gray-50 transition-colors">
                <span className="font-bold text-sm text-gray-700 flex items-center">
                  <CalendarDays className="w-4 h-4 mr-2 text-purple-500" /> {t('tool_agenda', 'Agenda Rápida')}
                </span>
                {expandedTool === 'agenda' ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </button>
              {expandedTool === 'agenda' && (
                <div className="p-3 border-t border-gray-100 bg-purple-50/30 text-xs space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-bold text-gray-600 text-[10px] uppercase tracking-wider">{t('agenda_proxima', 'Próxima Cita')}</label>
                      <input
                        type="date"
                        value={extras.agendaDate || ''}
                        onChange={(e) => handleExtrasChange('agendaDate', e.target.value)}
                        className="w-full p-2 border border-gray-300 rounded shadow-inner text-xs focus:ring-purple-500 focus:border-purple-500 bg-white mt-1 font-medium text-gray-700"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-gray-600 text-[10px] uppercase tracking-wider">{t('agenda_hora', 'Hora')}</label>
                      <input
                        type="time"
                        value={extras.agendaTime || ''}
                        onChange={(e) => handleExtrasChange('agendaTime', e.target.value)}
                        className="w-full p-2 border border-gray-300 rounded shadow-inner text-xs focus:ring-purple-500 focus:border-purple-500 bg-white mt-1 font-medium text-gray-700"
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-gray-500 leading-tight text-center">{t('agenda_nota', 'Esta fecha se imprimirá en el PDF y se usará para el recordatorio.')}</p>
                </div>
              )}
            </div>

            {/* TOOL 4: WHATSAPP */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <button onClick={() => toggleTool('wa')} className="w-full p-3 flex justify-between items-center hover:bg-gray-50 transition-colors">
                <span className="font-bold text-sm text-gray-700 flex items-center">
                  <MessageCircle className="w-4 h-4 mr-2 text-green-500" /> WhatsApp
                  <span className="bg-gradient-to-r from-amber-400 to-orange-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm flex items-center ml-2">Plus</span>
                </span>
                {!hasPlusPlan ? <Lock className="w-4 h-4 text-gray-400" /> : (expandedTool === 'wa' ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />)}
              </button>
              {expandedTool === 'wa' && (
                <div className="p-3 border-t border-gray-100 bg-gray-50/50 text-xs space-y-2">
                  <label className="font-bold text-gray-600 text-[10px] uppercase tracking-wider">{t('wa_celular', 'Número de Celular')}</label>
                  <div className="flex space-x-2">
                    <select
                      value={extras.countryCode}
                      onChange={(e) => handleExtrasChange('countryCode', e.target.value)}
                      className="p-2 border border-gray-300 rounded shadow-inner text-sm font-bold text-gray-700 w-28 shrink-0 bg-white focus:ring-green-500 focus:border-green-500"
                    >
                      <option value="+52">+52</option>
                      <option value="+1">+1</option>
                      <option value="+34">+34</option>
                      <option value="+54">+54</option>
                      <option value="+57">+57</option>
                      <option value="+56">+56</option>
                      <option value="+51">+51</option>
                      <option value="+593">+593</option>
                      <option value="+502">+502</option>
                    </select>
                    <input
                      type="tel"
                      placeholder={t('wa_ph', 'Número (Ej. 331...)')}
                      value={extras.phone}
                      onChange={(e) => handleExtrasChange('phone', e.target.value)}
                      className="p-2 border border-gray-300 rounded shadow-inner w-full text-sm font-bold tracking-widest text-gray-700 focus:ring-green-500 focus:border-green-500 bg-white"
                    />
                  </div>
                  <button
                    onClick={() => sendWhatsAppReminder(patient.nombre, extras.phone, extras.agendaDate, extras.agendaTime)}
                    className="w-full py-2 bg-[#25D366] text-white font-bold rounded hover:bg-[#1ebd5a] flex justify-center items-center shadow-sm transition-colors mt-2"
                  >
                    <CalendarDays className="w-4 h-4 mr-2" /> {t('wa_recordatorio', 'Enviar Recordatorio')}
                  </button>
                  <button onClick={handleWhatsApp} className="w-full py-2 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 rounded font-bold flex justify-center items-center shadow-sm transition-colors mt-2">
                    <FileText className="w-4 h-4 mr-2" /> {t('wa_plan', 'Enviar Plan / PDF')}
                  </button>
                </div>
              )}
            </div>

            {/* TOOL 5: 24H RECALL */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <button onClick={() => toggleTool('recall')} className="w-full p-3 flex justify-between items-center hover:bg-gray-50 transition-colors">
                <span className="font-bold text-sm text-gray-700 flex items-center">
                  <Clock className="w-4 h-4 mr-2 text-amber-500" /> Recall 24H
                  <span className="bg-gradient-to-r from-amber-400 to-orange-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm flex items-center ml-2">Plus</span>
                </span>
                {!hasPlusPlan ? <Lock className="w-4 h-4 text-gray-400" /> : (expandedTool === 'recall' ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />)}
              </button>
              {expandedTool === 'recall' && (
                <div className="p-3 border-t border-gray-100 bg-amber-50/30 text-xs space-y-2">
                  <label className="font-bold text-gray-600 text-[10px] uppercase tracking-wider">{t('recall_estilo', 'Estilo de vida alimenticio')}</label>
                  <textarea placeholder={t('recall_ph', '¿Qué comió ayer? Gustos y horarios...')} value={extras.recall} onChange={(e) => handleExtrasChange('recall', e.target.value)} className="p-2 border rounded shadow-inner w-full resize-none h-24 bg-white"></textarea>
                  <button onClick={applyRecallToMenu} className="w-full py-2 bg-amber-500 text-white font-bold rounded hover:bg-amber-600 flex justify-center items-center transition-colors shadow-sm">
                    <Utensils className="w-3 h-3 mr-1.5" /> {t('recall_forzar', 'Forzar Menú a este estilo')}
                  </button>
                </div>
              )}
            </div>

            {/* TOOL 6: ENTRENAMIENTO */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <button
                onClick={() => {
                  if (!hasPlusPlan) {
                    setShowPlusInfo(true);
                    return;
                  }
                  setIsRightDrawerOpen(false);
                  setShowWorkoutModal(true);
                }}
                className="w-full p-3 flex justify-between items-center hover:bg-slate-50 transition-colors group"
              >
                <span className="font-bold text-sm text-gray-700 flex items-center">
                  <Dumbbell className="w-4 h-4 mr-2 text-emerald-950" /> {t('tool_entrenamiento', 'Entrenamiento')}
                  <span className="bg-gradient-to-r from-amber-400 to-orange-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm flex items-center ml-2">Plus</span>
                </span>
                {!hasPlusPlan ? <Lock className="w-4 h-4 text-gray-400" /> : <Maximize className="w-4 h-4 text-gray-400 group-hover:text-emerald-950 transition-colors" />}
              </button>
            </div>

            {/* TOOL 7: FORMULARIO PRE-CONSULTA */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <button onClick={() => toggleTool('onboarding')} className="w-full p-3 flex justify-between items-center hover:bg-gray-50 transition-colors">
                <span className="font-bold text-sm text-gray-700 flex items-center">
                  <FileText className="w-4 h-4 mr-2 text-indigo-500" /> {t('tool_preconsulta', 'Pre-Consulta')}
                  <span className="bg-gradient-to-r from-amber-400 to-orange-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm flex items-center ml-2">Plus</span>
                </span>
                {!hasPlusPlan ? <Lock className="w-4 h-4 text-gray-400" /> : (expandedTool === 'onboarding' ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />)}
              </button>
              {expandedTool === 'onboarding' && (
                <div className="p-3 border-t border-gray-100 bg-indigo-50/30 text-xs space-y-2">
                  <p className="text-[10px] text-gray-600 mb-2 leading-tight text-center">{t('pre_texto', 'Envía un formulario para antecedentes.')}</p>
                  {!onboardingUrl ? (
                    <div className="bg-yellow-50 border border-yellow-200 p-3 rounded-lg text-yellow-800 text-center">
                      <p className="mb-2 text-[10px] font-medium">{t('pre_sin_link', 'Aún no has configurado tu enlace de Google Forms.')}</p>
                      <button onClick={openSettings} className="px-3 py-1.5 bg-yellow-600 text-white rounded font-bold shadow-sm transition-colors hover:bg-yellow-700">{t('pre_configurar', 'Configurar Link')}</button>
                    </div>
                  ) : (
                    <>
                      <div className="flex space-x-2">
                        <select value={extras.countryCode} onChange={(e) => handleExtrasChange('countryCode', e.target.value)} className="p-2 border border-gray-300 rounded shadow-inner text-sm font-bold text-gray-700 w-28 shrink-0 bg-white">
                          <option value="+52">+52</option>
                          <option value="+1">+1</option>
                        </select>
                        <input type="tel" placeholder={t('pre_ph_celular', 'Celular')} value={extras.phone} onChange={(e) => handleExtrasChange('phone', e.target.value)} className="p-2 border border-gray-300 rounded shadow-inner w-full text-sm font-bold tracking-widest text-gray-700 bg-white" />
                      </div>
                      <button
                        onClick={() => {
                          if (!extras.phone) { setAlertMessage(t('wa_ingresa_celular', 'Ingresa el número celular.')); return; }
                          const msg = `Hola ${patient.nombre || ''}, para optimizar tiempo, por favor llena este formulario: ${onboardingUrl}`;
                          const cleanPhone = extras.phone.replace(/\D/g, '');
                          const cleanCode = extras.countryCode.replace(/\D/g, '');
                          window.open(`https://wa.me/${cleanCode}${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
                        }}
                        className="w-full py-2 bg-indigo-600 text-white font-bold rounded hover:bg-indigo-700 flex justify-center items-center transition-colors shadow-sm mt-2"
                      >
                        <MessageCircle className="w-3.5 h-3.5 mr-1.5" /> {t('pre_enviar', 'Enviar Formulario')}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* TOOL 7B: FORMULARIOS DE GOOGLE (integración completa):
                enviar al paciente abierto uno de los formularios
                creados desde la app y ver los envíos anotados en su
                ficha. La gestión completa vive en su pantalla propia
                (Más opciones → Formularios). */}
            <GoogleFormsPacienteTool
              supabase={supabase}
              userId={userId}
              pacienteUid={pacienteUidActual}
              nombrePaciente={patient.nombre}
              telefono={extras.phone}
              codigoPais={extras.countryCode}
              onAbrirVista={() => { setActiveTab('formularios'); setIsRightDrawerOpen(false); setIsMobileMenuOpen(false); }}
            />

            {/* TOOL 8: MARCAS COMERCIALES */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <button onClick={() => toggleTool('brands')} className="w-full p-3 flex justify-between items-center hover:bg-gray-50 transition-colors">
                <span className="font-bold text-sm text-gray-700 flex items-center">
                  <Tag className="w-4 h-4 mr-2 text-pink-500" /> {t('tool_marcas', 'Marcas Comerciales')}
                  <span className="bg-gradient-to-r from-amber-400 to-orange-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm flex items-center ml-2">Plus</span>
                </span>
                {!hasPlusPlan ? <Lock className="w-4 h-4 text-gray-400" /> : (expandedTool === 'brands' ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />)}
              </button>
              {expandedTool === 'brands' && (
                <div className="p-3 border-t border-gray-100 bg-pink-50/30 text-xs space-y-2">
                  <p className="text-[10px] text-gray-600 mb-2 leading-tight text-center">{t('marcas_texto', 'Selecciona marcas específicas para la IA.')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMON_BRANDS.map(brand => {
                      const isSelected = extras.brands?.includes(brand);
                      return (
                        <button
                          key={brand}
                          onClick={() => {
                            const newBrands = isSelected ? extras.brands.filter(b => b !== brand) : [...(extras.brands || []), brand];
                            handleExtrasChange('brands', newBrands);
                          }}
                          className={`px-2 py-1 rounded-full text-[10px] font-bold border transition-colors ${isSelected ? 'bg-pink-100 text-pink-700 border-pink-300' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
                        >
                          {isSelected && <Check className="w-3 h-3 inline-block mr-0.5 -mt-0.5" />}{brand}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2">
                    <input
                      type="text"
                      placeholder={t('marcas_ph', 'Escribir otra marca y dar Enter...')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && e.target.value.trim()) {
                          const val = e.target.value.trim();
                          if (!extras.brands?.includes(val)) handleExtrasChange('brands', [...(extras.brands || []), val]);
                          e.target.value = '';
                        }
                      }}
                      className="w-full p-2 border border-gray-300 rounded shadow-inner text-xs focus:ring-pink-500 focus:border-pink-500 bg-white"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* TOOL 9: RECETARIO INTERACTIVO */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <button onClick={() => toggleTool('recipes')} className="w-full p-3 flex justify-between items-center hover:bg-gray-50 transition-colors">
                <span className="font-bold text-sm text-gray-700 flex items-center">
                  <Bookmark className="w-4 h-4 mr-2 text-rose-500" /> {t('tool_recetario', 'Mi Recetario')}
                  <span className="bg-gradient-to-r from-amber-400 to-orange-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm flex items-center ml-2">Plus</span>
                </span>
                {!hasPlusPlan ? <Lock className="w-4 h-4 text-gray-400" /> : (expandedTool === 'recipes' ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />)}
              </button>
              {expandedTool === 'recipes' && (
                <div className="p-3 border-t border-gray-100 bg-rose-50/30 text-xs space-y-3">
                  <p className="text-[10px] text-gray-600 leading-tight text-center">{t('recetario_texto', 'Guarda tus recetas favoritas y obliga a la IA a usarlas.')}</p>
                  {globalRecipes.length > 0 && (
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {globalRecipes.map(recipe => {
                        const isSelected = extras.activeRecipes?.includes(recipe.id);
                        return (
                          <div key={recipe.id} className={`p-2 border rounded-lg flex items-center justify-between cursor-pointer transition-colors ${isSelected ? 'bg-rose-100 border-rose-300' : 'bg-white border-gray-200 hover:border-rose-200'}`}
                            onClick={() => {
                              const newActive = isSelected ? extras.activeRecipes.filter(id => id !== recipe.id) : [...(extras.activeRecipes || []), recipe.id];
                              handleExtrasChange('activeRecipes', newActive);
                            }}
                          >
                            <div className="flex items-center overflow-hidden pr-2">
                              <div className={`w-4 h-4 rounded border flex items-center justify-center mr-2 shrink-0 ${isSelected ? 'bg-rose-500 border-rose-600 text-white' : 'border-gray-300 bg-white'}`}>
                                {isSelected && <CheckCircle className="w-3 h-3" />}
                              </div>
                              <span className="font-bold text-gray-800 text-[11px] truncate">{recipe.title}</span>
                            </div>
                            <button onClick={(e) => { e.stopPropagation(); deleteRecipe(recipe.id); }} className="text-gray-400 hover:text-red-500 shrink-0"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                  <div className="bg-white p-2 border border-gray-200 rounded-lg shadow-sm mt-2">
                    <input type="text" value={newRecipeTitle} onChange={(e) => setNewRecipeTitle(e.target.value)} placeholder={t('rec_ph_titulo', 'Título (Ej. Pancakes)')} className="w-full p-1.5 text-[11px] font-bold border-b border-gray-100 mb-1 focus:outline-none" />
                    <textarea value={newRecipeContent} onChange={(e) => setNewRecipeContent(e.target.value)} placeholder={t('rec_ph_contenido', 'Ingredientes y preparación...')} className="w-full p-1.5 text-[10px] resize-none h-16 focus:outline-none"></textarea>
                    <button onClick={saveNewRecipe} disabled={!newRecipeTitle.trim() || !newRecipeContent.trim()} className="w-full mt-1 py-1.5 bg-rose-600 text-white font-bold rounded hover:bg-rose-700 disabled:bg-rose-300 transition-colors text-[10px]">
                      {t('rec_guardar', '+ Guardar en Catálogo')}
                    </button>
                  </div>
                </div>
              )}
            </div>

          </div> {/* CIERRE 1: Div del listado de herramientas */}
        </aside>
      </div>
    </MuroDePago>
  ); // Cierre del return
} // Cierre de la función MainApp

// Ronda 16 (punto 4): regla ÚNICA para resolver el tema de las
// pantallas públicas (portada y acceso) sin sesión, en este orden:
// 1) la elección expresa del visitante en este aparato
//    (nutri_tema_dispositivo, la del interruptor de la portada);
// 2) cualquier preferencia por cuenta guardada en este aparato
//    (nutri_tema_<userId>, ronda 6);
// 3) el tema del sistema (prefers-color-scheme, ronda 7).
// La usan tanto el estado inicial del interruptor como el efecto
// que aplica la clase `dark`, para que nunca se contradigan.
function resolverTemaPublico() {
  try {
    const delAparato = localStorage.getItem('nutri_tema_dispositivo');
    if (delAparato === 'oscuro' || delAparato === 'claro') return delAparato === 'oscuro';
    let oscuro = false;
    let hayPreferencia = false;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('nutri_tema_')) {
        hayPreferencia = true;
        if (localStorage.getItem(k) === 'oscuro') { oscuro = true; break; }
      }
    }
    if (hayPreferencia) return oscuro;
  } catch { /* sin almacenamiento: se intenta el tema del sistema */ }
  try { return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch { return false; }
}

// --- COMPONENTE RAÍZ ---
// --- AL FINAL DEL ARCHIVO ---
export default function App() {
  const { t } = useTranslation();
  const [sessionUser, setSessionUser] = useState(null);
  // 'landing' = portada pública | 'login' = pantalla de acceso/registro
  const [authView, setAuthView] = useState('landing');
  const [authMode, setAuthMode] = useState('login'); // modo inicial del acceso: 'login' | 'register'
  const [checkingSession, setCheckingSession] = useState(true);
  // Ronda 16 (punto 4): el tema de las pantallas públicas (portada y
  // acceso) vive también como estado, para que el interruptor de la
  // portada lo refleje. Se resuelve UNA sola vez con la misma regla
  // del efecto de abajo (función resolverTemaPublico) y después solo
  // cambia con el interruptor.
  const [oscuroPublico, setOscuroPublico] = useState(resolverTemaPublico);

  // Ronda 6 (punto 9): sin sesión, la portada y el acceso respetan el
  // tema GUARDADO en este dispositivo (la preferencia por cuenta que la
  // app guarda como nutri_tema_<userId>): si alguna cuenta de este
  // aparato quedó en oscuro, las pantallas públicas se muestran en
  // oscuro y no hay salto visual al entrar o salir.
  // Ronda 7 (punto persistente 2): un visitante que nunca ha entrado no
  // tiene preferencia guardada; en ese caso manda el tema del SISTEMA
  // (prefers-color-scheme), igual que hace MainApp al iniciar una
  // cuenta sin preferencia. Con preferencia guardada, esa manda.
  // Ronda 16 (punto 4): por encima de todo manda la elección EXPRESA
  // del visitante en este aparato (el interruptor Claro/Oscuro de la
  // portada, guardada como nutri_tema_dispositivo).
  // Con sesión manda el efecto de MainApp (tema de la cuenta activa).
  useEffect(() => {
    if (sessionUser) return;
    document.documentElement.classList.toggle('dark', resolverTemaPublico());
  }, [sessionUser, authView]);

  // Ronda 16 (punto 4): el interruptor de tema de la portada. Parte
  // del tema REALMENTE aplicado (la clase en <html>), aplica el
  // cambio al momento y lo guarda como preferencia DEL APARATO
  // (nutri_tema_dispositivo), que la regla de arriba respeta por
  // encima de las preferencias por cuenta de este mismo aparato; la
  // preferencia propia de cada cuenta no se toca.
  const cambiarTemaPublico = () => {
    const nuevo = !document.documentElement.classList.contains('dark');
    setOscuroPublico(nuevo);
    document.documentElement.classList.toggle('dark', nuevo);
    try { localStorage.setItem('nutri_tema_dispositivo', nuevo ? 'oscuro' : 'claro'); } catch { /* sin almacenamiento */ }
  };

  // Ronda 12 (punto 7): sin sesión, la portada y el acceso respetan el
  // idioma guardado en este dispositivo (el del interruptor de la
  // puerta o el de cualquier cuenta que ya entró aquí); si no hay
  // ninguno, manda el idioma del navegador cuando es inglés. Con
  // sesión manda el idioma de la cuenta (efecto de MainApp).
  useEffect(() => {
    if (sessionUser) return;
    let lng = null;
    try {
      lng = localStorage.getItem('nutri_idioma_dispositivo');
      if (lng !== 'es' && lng !== 'en') {
        lng = null;
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith('nutri_idioma_')) {
            const v = localStorage.getItem(k);
            if (v === 'es' || v === 'en') { lng = v; break; }
          }
        }
      }
    } catch (e) { /* sin almacenamiento: se intenta el idioma del navegador */ }
    if (lng !== 'es' && lng !== 'en') {
      try { lng = (navigator.language || '').toLowerCase().startsWith('en') ? 'en' : 'es'; } catch (e) { lng = 'es'; }
    }
    if (i18n.language !== lng) i18n.changeLanguage(lng);
  }, [sessionUser, authView]);

  // Si ya existe una sesión viva de Supabase, el usuario entra directo a la app.
  // Si viene de un correo de recuperación (type=recovery), NO se entra directo:
  // se muestra el acceso para que el login cambie a modo 'reset' como siempre.
  useEffect(() => {
    let activo = true;
    const esRecuperacion = window.location.hash.includes('type=recovery');
    if (esRecuperacion) setAuthView('login');
    supabase.auth.getSession()
      .then(({ data }) => {
        if (!activo) return;
        if (data.session && !esRecuperacion) {
          localStorage.setItem('nutri_auth', 'true');
          setSessionUser(data.session.user);
        }
        setCheckingSession(false);
      })
      .catch(() => { if (activo) setCheckingSession(false); });
    return () => { activo = false; };
  }, []);

  // Cierre de sesión real: MainApp ya ejecutó el signOut en Supabase; aquí
  // solo se limpia el estado raíz y se vuelve a la portada ('landing') o
  // directo al ingreso completo ('login', p. ej. desde «Usar mi contraseña»).
  const handleLogout = (destino = 'landing') => {
    localStorage.removeItem('nutri_auth');
    setSessionUser(null);
    setAuthMode('login');
    setAuthView(destino === 'login' ? 'login' : 'landing');
  };

  // Red de seguridad: si la sesión de Supabase se cierra por cualquier vía,
  // la app regresa sola a la pantalla sin sesión (sin tocar authView, para no
  // pisar el destino elegido por handleLogout).
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        localStorage.removeItem('nutri_auth');
        setSessionUser(null);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#006045] flex flex-col items-center justify-center gap-5 p-6">
        <img src="/icon-512.png" alt="Nutri Health" className="w-20 h-20 rounded-[1.4rem] shadow-2xl" />
        <p className="text-emerald-100 font-black uppercase tracking-[0.25em] text-xs animate-pulse">{t('app_cargando', 'Cargando Nutri Health…')}</p>
      </div>
    );
  }

  if (sessionUser) {
    return <MainApp externoEmail={sessionUser.email} userId={sessionUser.id} onLogout={handleLogout} />;
  }

  if (authView === 'landing') {
    return (
      <Landing
        onLogin={() => { setAuthMode('login'); setAuthView('login'); }}
        onRegister={() => { setAuthMode('register'); setAuthView('login'); }}
        temaOscuro={oscuroPublico}
        onCambiarTema={cambiarTemaPublico}
      />
    );
  }

  return (
    <LoginNutriHealth
      initialMode={authMode}
      onBack={() => setAuthView('landing')}
      onComplete={(user) => {
        // Guardamos en localStorage para que otras partes del código no se rompan
        localStorage.setItem('nutri_auth', 'true');
        setSessionUser(user);
      }}
    />
  );
}
