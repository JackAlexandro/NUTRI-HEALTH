import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const resources = {
  es: {
    translation: {
      "bienvenida": "Bienvenido a Nutri Salud",
      "login_title": "Expediente Clínico",
      "register_title": "Registro de Especialista",
      "reset_title": "Nueva Contraseña",
      "recovery_title": "Recuperación de Acceso",
      "usuario": "Correo Electrónico",
      "contrasena": "Contraseña",
      "entrar": "Ingresar al Sistema",
      "nombre_completo": "Nombre Completo",
      "telefono": "Teléfono",
      "olvidaste_pass": "¿Olvidaste tu contraseña?",
      "volver_inicio": "← Volver al inicio de sesión",
      "no_tienes_cuenta": "¿No tienes cuenta?",
      "registrate": "Regístrate"
    }
  },
  en: {
    translation: {
      "bienvenida": "Welcome to Nutri Health",
      "login_title": "Clinical Records",
      "register_title": "Specialist Registration",
      "reset_title": "New Password",
      "recovery_title": "Access Recovery",
      "usuario": "Email Address",
      "contrasena": "Password",
      "entrar": "Login to System",
      "nombre_completo": "Full Name",
      "telefono": "Phone Number",
      "olvidaste_pass": "Forgot your password?",
      "volver_inicio": "← Back to login",
      "no_tienes_cuenta": "Don't have an account?",
      "registrate": "Sign up"
    }
  },
  fr: {
    translation: {
      "bienvenida": "Bienvenue à Nutri Santé",
      "login_title": "Dossier Clinique",
      "register_title": "Enregistrement de Spécialiste",
      "reset_title": "Nouveau Mot de Passe",
      "recovery_title": "Récupération d'Accès",
      "usuario": "Adresse e-mail",
      "contrasena": "Mot de passe",
      "entrar": "Se connecter",
      "nombre_completo": "Nom Complet",
      "telefono": "Téléphone",
      "olvidaste_pass": "Mot de passe oublié ?",
      "volver_inicio": "← Retour a la connexion",
      "no_tienes_cuenta": "Pas de compte ?",
      "registrate": "S'inscrire"
    }
  },
  it: {
    translation: {
      "bienvenida": "Benvenuto in Nutri Salute",
      "login_title": "Cartella Clinica",
      "register_title": "Registrazione Specialista",
      "reset_title": "Nuova Password",
      "recovery_title": "Recupero Accesso",
      "usuario": "Indirizzo email",
      "contrasena": "Password",
      "entrar": "Accedi al sistema",
      "nombre_completo": "Nome Completo",
      "telefono": "Telefono",
      "olvidaste_pass": "Password dimenticata?",
      "volver_inicio": "← Torna al login",
      "no_tienes_cuenta": "Non hai un account?",
      "registrate": "Registrati"
    }
  }
};

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: "es", 
    fallbackLng: "es",
    interpolation: {
      escapeValue: false 
    }
  });

export default i18n;