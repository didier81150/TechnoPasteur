// =====================================================
// CONFIGURATION GLOBALE & BASE DE DONNÉES DES ACTIVITÉS
// =====================================================

// Helper universel de sécurisation XSS contre les injections HTML
function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

const CONFIG = {
    // Mode de fonctionnement (100% Google Sheets)
    USE_GOOGLE_SHEETS: true,

    // 1. URL du CSV Google Sheets pour l'Annuaire Élèves
    GOOGLE_SHEET_ELEVES_CSV: "https://docs.google.com/spreadsheets/d/1OjjJLMQRKO-Lu_3Wzz0VKOgCXX3I_W2Sv51ah4GYfhI/export?format=csv",
    ANNUAIRE_WEB_APP_URL: "https://script.google.com/macros/s/AKfycbwk5PmfwnX3V3B_zReItqQuSYREDQFrdf84uBTXmVnQY0ZAUM-5UpGPn1RBZag_EM8gFg/exec",

    // 2. URL du CSV Google Sheets pour l'Annuaire Enseignants
    GOOGLE_SHEET_ENSEIGNANTS_CSV: "https://docs.google.com/spreadsheets/d/1cABpA_7xuv1AmTgubnh21MnaV7XuKhM_0OVwSBWqcqI/export?format=csv",

    // 3. URL du Web App Google Apps Script pour l'enregistrement automatique des notes/activités/stage/évaluations
    GOOGLE_APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbzTGvs1knYuA7TO_dcraclbDEQ3G4Zb9yuK47pxwVtv8AG-o77wK2ZUtReNJGQI5Bo3/exec",
    OBJET_MATERIAUX_WEB_APP_URL: "https://script.google.com/macros/s/AKfycbyrzF0nALXVtsJzRs3frNTqIiwdO9Z6yHiqD58Qb12XEFfioT3ORgXtEToiiXQfaw_w/exec",
    EVAL_3EME_WEB_APP_URL: "https://script.google.com/macros/s/AKfycbzb7kMOK4q8RaxMMRBi7gb6ni0no5cx75cxPKulaufgEdxi3RcWSbnz5xJCKQIXcNCSAw/exec",
    DEPOT_STAGE_WEB_APP_URL: "https://script.google.com/macros/s/AKfycby1QPHr_nIy6XirMLDFuLa8mprUBDR1JeBfJuR7TXln8UFAq53EyFMHWCH41mImqn1nvA/exec",
    SYSTEMES_AUTOMATIQUES_WEB_APP_URL: "https://script.google.com/macros/s/AKfycbz1xNzsv7CsFi2KYOMHk0wTXgZfV9UpSqLfGtqruWqrCljJC1UuMY_ExOuXiFcR-GD6/exec",
    ROBOTS_WEB_APP_URL: "https://script.google.com/macros/s/AKfycbzTGvs1knYuA7TO_dcraclbDEQ3G4Zb9yuK47pxwVtv8AG-o77wK2ZUtReNJGQI5Bo3/exec",
    LOG_CONNEXIONS_WEB_APP_URL: "https://script.google.com/macros/s/AKfycbz3aSz_M7WoflHJzOh8XySMRtl4wrI5M9P_Vyytb3_-WERZla1VSAGub49lSkWu3E8/exec",
    STAGE_WEB_APP_URL: "https://script.google.com/macros/s/AKfycbyyTPx4nNggrj7SqVaYZBA2x7Aa0GxrmxBxQvnGeLc7SXzfOukqsJK4WE45IwEciwe1Sw/exec",
    // 4. URL du CSV Google Sheets pour la consultation des Notes de Stage
    GOOGLE_SHEET_STAGE_NOTES_CSV: "https://docs.google.com/spreadsheets/d/1hVYXc11P_UCaindsid74sjz_m68ElHRLvETqhNtzV4c/export?format=csv",


    TEMPS_PAR_QUESTION: 60, // secondes par question
    PPA_BONUS_PERCENTAGE: 15,
    STORAGE_KEY_RESULTS: "qcm_materiaux_resultats",
    STORAGE_KEY_UNLOCKS: "site_techno_unlocked_activities",
    STORAGE_KEY_FICHES: "site_techno_fiches_syntheses",
};

// Chapitres et catégories pour les Fiches Synthèses & Cartes Mentales
const FICHES_CATEGORIES = [
    { id: "cat_1", title: "1. Design, innovation et créativité", icon: "🎨" },
    { id: "cat_2", title: "2. Objets techniques et changements induits dans la société", icon: "⚙️" },
    { id: "cat_3", title: "3. Modélisation et simulation des objets et systèmes techniques", icon: "📐" },
    { id: "cat_4", title: "4. Informatique et programmation", icon: "💻" },
    { id: "cat_5", title: "5. Éducation aux médias et à l'information", icon: "📰" },
    { id: "cat_6", title: "6. Toute la technologie en cartes mentales", icon: "🧠" }
];

// Helper global d'envoi de données vers Google Apps Script Web App
async function sendDataToGoogleAppsScript(payload, customUrl) {
const targetUrl = customUrl || CONFIG.GOOGLE_APPS_SCRIPT_URL;
    if (!targetUrl || targetUrl.trim() === '') {
        console.warn("⚠️ Aucune URL Web App Google Apps Script configurée.");
        return false;
    }

    try {
        // Envoi en no-cors pour assurer la traversée transparente du CORS/redirection Google Apps Script
        await fetch(targetUrl, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload)
        });
        return true;
    } catch (err) {
        console.error("❌ Échec envoi Google Apps Script :", err);
        return false;
    }
}

// Helper global de récupération synchrone/asynchrone des déverrouillages à distance depuis Google Apps Script
async function fetchRemoteUnlocks() {
    const localUnlocks = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEY_UNLOCKS)) || {};

    // 1. Prise en
