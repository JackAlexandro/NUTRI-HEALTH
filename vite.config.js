import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      // Ronda 12 (punto 2): html2pdf.js usa por dentro el html2canvas
      // clásico, que NO entiende los colores modernos de Tailwind v4
      // (oklch, lab, color-mix) y lanzaba «Attempting to parse an
      // unsupported color function "oklch"» al generar el PDF.
      // html2canvas-pro es el fork mantenido con la MISMA API y
      // soporte de esos colores: el alias lo sustituye sin tocar el
      // código de la app.
      'html2canvas': 'html2canvas-pro',
    },
  },
})
