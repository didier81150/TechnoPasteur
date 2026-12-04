// =====================================================
// GESTION DE L'ANNUAIRE ÉLÈVES ET CONNEXION (version sécurisée v2)
// Les codes ne quittent plus Google Sheets : la vérification se fait côté Apps Script.
// =====================================================

let annuaireEleves = [];      // conservé vide pour compatibilité
let currentStudent = null;
let classesDisponibles = [];
let elevesParClasse = {};
let dernierErreurAnnuaire = '';

function parseCSV(text) {
    if (!text) return [];
    const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
    if (lines.length < 2) return [];
    const headerLine = lines[0];
    const delimiter = headerLine.includes(';') ? ';' : ',';
    const parseLine = (line) => {
        const result = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            if (char === '"') { inQuotes = !inQuotes; }
            else if (char === delimiter && !inQuotes) { result.push(cur.trim()); cur = ''; }
            else { cur += char; }
        }
        result.push(cur.trim());
        return result.map(s => s.replace(/^"|"$/g, '').trim());
    };
    const headers = parseLine(lines[0]).map(h =>
        h.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "")
    );
    const records = [];
    for (let i = 1; i < lines.length; i++) {
        const values = parseLine(lines[i]);
        if (values.length === 0) continue;
        const row = {};
        headers.forEach((h, index) => { row[h] = values[index] || ''; });
        records.push(row);
    }
    return records;
}

function normalizeNiveau(raw) {
    if (!raw) return '';
    const str = raw.toString().toLowerCase().trim();
    if (str.includes('5')) return '5eme';
    if (str.includes('4')) return '4eme';
    if (str.includes('3')) return '3eme';
    return str;
}

function niveauDepuisClasse(classe) {
    const c = String(classe || '').trim().charAt(0);
    if (c === '5') return '5eme';
    if (c === '4') return '4eme';
    if (c === '3') return '3eme';
    return '';
}

function togglePasswordVisibility(inputId, btn) {
    const input = document.getElementById(inputId);
    if (!input) return;
    if (input.type === 'password') {
        input.type = 'text';
        if (btn) btn.textContent = '🙈';
    } else {
        input.type = 'password';
        if (btn) btn.textContent = '👁️';
    }
}

// Appel vers l'Apps Script de l'annuaire, avec 3 essais et délai maximum de 20 secondes
async function appelAnnuaire(payload, essais) {
    essais = essais || 3;
    if (typeof CONFIG === 'undefined') throw new Error("config.js ne se charge pas (fichier cassé)");
    const url = CONFIG.ANNUAIRE_WEB_APP_URL;
    if (!url || url.indexOf('script.google.com') === -1) {
        throw new Error("ANNUAIRE_WEB_APP_URL absente de config.js");
    }
    let derniere = null;
    for (let i = 0; i < essais; i++) {
        try {
            const ctrl = new AbortController();
            const minuteur = setTimeout(() => ctrl.abort(), 20000);
            const resp = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload),
                signal: ctrl.signal
            });
            clearTimeout(minuteur);
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            const texte = await resp.text();
            try {
                return JSON.parse(texte);
            } catch (e) {
                throw new Error("Google n'a pas répondu comme prévu (page de connexion ou d'erreur ?)");
            }
        } catch (e) {
            derniere = e;
            if (i < essais - 1) await new Promise(r => setTimeout(r, 1500));
        }
    }
    throw derniere;
}

async function loadAnnuaire() {
    const btnLogin = document.getElementById('btnLogin');
    if (btnLogin) {
        btnLogin.disabled = true;
        btnLogin.textContent = "Chargement...";
    }
    try {
        const data = await appelAnnuaire({ action: 'getClasses' });
        if (!data.ok) throw new Error('réponse refusée par le programme Google');
        classesDisponibles = data.classes || [];
        dernierErreurAnnuaire = '';
        if (btnLogin) {
            btnLogin.disabled = false;
            btnLogin.textContent = '🟢 Se connecter et accéder aux activités';
        }
    } catch (err) {
        console.warn("⚠️ Annuaire indisponible :", err);
        classesDisponibles = [];
        dernierErreurAnnuaire = (err && err.message) ? err.message : String(err);
        if (btnLogin) {
            btnLogin.disabled = false;
            btnLogin.textContent = '🔴 Annuaire indisponible (Vérifiez la connexion)';
        }
    }
}

async function onNiveauChange() {
    const niveau = document.getElementById('selectNiveau').value;
    const selectClasse = document.getElementById('selectClasse');
    const selectEleve = document.getElementById('selectEleve');

    selectEleve.innerHTML = '<option value="">-- Sélectionnez d\'abord la classe --</option>';
    selectEleve.disabled = true;

    if (!niveau) {
        selectClasse.innerHTML = '<option value="">-- Sélectionnez d\'abord le niveau --</option>';
        selectClasse.disabled = true;
        return;
    }

    // Si la liste des classes n'a pas pu être chargée, on réessaie maintenant
    if (classesDisponibles.length === 0) {
        selectClasse.innerHTML = '<option value="">Chargement des classes...</option>';
        selectClasse.disabled = true;
        await loadAnnuaire();
    }

    if (classesDisponibles.length === 0) {
        selectClasse.innerHTML = '<option value="">-- Annuaire indisponible (erreur réseau) --</option>';
        selectClasse.disabled = true;
        showLoginError("❌ L'annuaire n'a pas pu être chargé. Détail : " + (dernierErreurAnnuaire || 'inconnu'), 20000);
        return;
    }

    const classes = classesDisponibles.filter(c => niveauDepuisClasse(c) === niveau).sort();
    selectClasse.innerHTML = '<option value="">-- Choisir la classe --</option>';
    classes.forEach(cls => {
        const option = document.createElement('option');
        option.value = cls;
        option.textContent = cls;
        selectClasse.appendChild(option);
    });
    selectClasse.disabled = false;
}

async function onClasseChange() {
    const classe = document.getElementById('selectClasse').value;
    const selectEleve = document.getElementById('selectEleve');

    if (!classe) {
        selectEleve.innerHTML = '<option value="">-- Sélectionnez d\'abord la classe --</option>';
        selectEleve.disabled = true;
        return;
    }

    selectEleve.innerHTML = '<option value="">Chargement...</option>';
    selectEleve.disabled = true;

    try {
        if (!elevesParClasse[classe]) {
            const data = await appelAnnuaire({ action: 'getNames', classe: classe });
            if (!data.ok) throw new Error('réponse refusée par le programme Google');
            elevesParClasse[classe] = data.eleves || [];
        }
        selectEleve.innerHTML = '<option value="">-- Choisir votre nom & prénom --</option>';
        elevesParClasse[classe].forEach(e => {
            const option = document.createElement('option');
            option.value = String(e.id);
            option.textContent = e.nom;
            selectEleve.appendChild(option);
        });
        selectEleve.disabled = false;
    } catch (err) {
        selectEleve.innerHTML = '<option value="">-- Erreur de chargement --</option>';
        showLoginError("❌ Impossible de charger la liste des élèves. Détail : " + ((err && err.message) || 'inconnu'), 20000);
    }
}

// Connexion de l'élève : le code est vérifié côté Google, jamais dans le navigateur
async function handleLogin(event) {
    if (event) event.preventDefault();

    const niveau = document.getElementById('selectNiveau').value;
    const classe = document.getElementById('selectClasse').value;
    const eleveId = document.getElementById('selectEleve').value;
    const codeSecret = document.getElementById('codeSecret').value.trim();

    if (!niveau || !classe || !eleveId) {
        showLoginError('⚠️ Veuillez renseigner le niveau, la classe et votre nom.');
        return;
    }
    if (!codeSecret) {
        showLoginError('⚠️ Veuillez entrer le mot de passe transmis par votre professeur.');
        return;
    }

    const btnLogin = document.getElementById('btnLogin');
    if (btnLogin) {
        btnLogin.disabled = true;
        btnLogin.textContent = "Vérification...";
    }

    try {
        const data = await appelAnnuaire({ action: 'login', id: eleveId, code: codeSecret });

        if (data.ok) {
            currentStudent = {
                id: String(eleveId),
                niveau: niveauDepuisClasse(data.classe),
                classe: String(data.classe),
                nom: String(data.nom || '').toUpperCase(),
                prenom: String(data.prenom || ''),
                motDePasse: '',
                ppa: Boolean(data.ppa),
                pap: false
            };
            try { localStorage.setItem("currentStudent", JSON.stringify(currentStudent)); } catch (e) {}

            logStudentConnection(currentStudent);

            if (typeof fetchRemoteUnlocks === 'function') {
                await fetchRemoteUnlocks();
            }
            showDashboard(currentStudent.niveau);
            return;
        }

        if (data.raison === 'bloque') {
            showLoginError('⏳ Trop d\'essais. Attends 5 minutes avant de réessayer.');
        } else {
            showLoginError('❌ Mot de passe incorrect.');
        }
    } catch (err) {
        console.warn("Erreur requête connexion :", err);
        showLoginError("❌ Erreur de connexion. Détail : " + ((err && err.message) || 'inconnu'), 15000);
    } finally {
        if (btnLogin) {
            btnLogin.disabled = false;
            btnLogin.textContent = '🟢 Se connecter et accéder aux activités';
        }
    }
}

async function logStudentConnection(eleve) {
    if (!eleve) return;
    try {
        const now = new Date();
        const dateFr = now.toLocaleDateString('fr-FR');
        const heureFr = now.toLocaleTimeString('fr-FR');
        const payload = {
            type: 'CONNEXION_ELEVE',
            nom: (eleve.nom || '').trim(),
            prenom: (eleve.prenom || '').trim(),
            classe: (eleve.classe || '').trim(),
            date: dateFr,
            heure: heureFr,
            Date: dateFr,
            Heure: heureFr,
            Nom: (eleve.nom || '').trim(),
            Prenom: (eleve.prenom || '').trim(),
            Classe: (eleve.classe || '').trim()
        };
        const targetUrl = (CONFIG.LOG_CONNEXIONS_WEB_APP_URL && CONFIG.LOG_CONNEXIONS_WEB_APP_URL.trim() !== '')
            ? CONFIG.LOG_CONNEXIONS_WEB_APP_URL
            : CONFIG.GOOGLE_APPS_SCRIPT_URL;
        if (typeof sendDataToGoogleAppsScript === 'function') {
            await sendDataToGoogleAppsScript(payload, targetUrl);
        }
    } catch (e) {
        console.warn("⚠️ Échec d'envoi du log de connexion élève :", e);
    }
}

function showLoginError(message, duree) {
    const errorDiv = document.getElementById('loginError');
    if (!errorDiv) return;
    errorDiv.textContent = message;
    errorDiv.classList.add('active');
    setTimeout(() => errorDiv.classList.remove('active'), duree || 4000);
}

function logout() {
    if (confirm('Voulez-vous vraiment vous déconnecter ?')) {
        if (typeof stopQuizTimer === 'function') stopQuizTimer();
        currentStudent = null;

        document.getElementById('dashboardScreen').style.display = 'none';
        document.getElementById('activityScreen').style.display = 'none';
        document.getElementById('loginScreen').style.display = 'block';

        document.getElementById('codeSecret').value = '';
        if (document.getElementById('selectNiveau')) document.getElementById('selectNiveau').value = '';
        onNiveauChange();
    }
}
