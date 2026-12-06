/* Omni-MediKit — © 2026 Ferrus Dantioch
   Licence : Creative Commons BY-NC-ND 4.0 (texte complet dans le fichier LICENSE)
   https://creativecommons.org/licenses/by-nc-nd/4.0/ */

(function () {
  'use strict';

  const L = window.Logique;
  const DB = window.DB;

  const URGENCES = [
    { nom: 'SAMU', num: '15', desc: 'Urgences médicales, dans toute la France.', liens: [{ label: 'Appeler le 15', href: 'tel:15' }] },
    { nom: 'Police secours', num: '17', desc: 'Danger immédiat pour les personnes ou les biens.', liens: [{ label: 'Appeler le 17', href: 'tel:17' }] },
    { nom: 'Pompiers', num: '18', desc: 'Incendie, accident, secours à personne.', liens: [{ label: 'Appeler le 18', href: 'tel:18' }] },
    { nom: 'Numéro d’urgence européen', num: '112', desc: 'Depuis un mobile, en France comme dans toute l’UE.', liens: [{ label: 'Appeler le 112', href: 'tel:112' }] },
    { nom: 'Sourds et malentendants', num: '114', desc: 'Accessible par SMS, fax, visiophonie ou appel.', liens: [{ label: 'Appeler le 114', href: 'tel:114' }, { label: 'SMS 114', href: 'sms:114?&body=' }] },
    { nom: 'Centre antipoison', num: '15', desc: 'Intoxication : appelle le 15 ou le 112, le SAMU oriente vers le centre antipoison régional.', liens: [{ label: 'Appeler le 15', href: 'tel:15' }] }
  ];

  const SMS_DEFAUT = 'Urgence : {prenom} a besoin d’aide immédiate. Merci d’appeler les secours (15).';

  const etat = {
    vue: 'accueil',
    profiles: [],
    treatments: [],
    doses: [],
    vaccines: [],
    contacts: [],
    constantes: [],
    profilActif: null,
    duo: { mode: 'solo', a: null, b: null },
    filtreTraitements: '',
    filtreVaccins: '',
    filtreContacts: '',
    rechercheTraitements: '',
    rechercheContacts: '',
    rappels: false,
    lock: null,
    tailleTexte: 'normal',
    filtreConstantes: '',
    theme: 'charte'
  };

  const VUES = ['accueil', 'traitements', 'vaccins', 'contacts', 'urgences', 'constantes', 'profils', 'reglages'];

  const TYPES_CONSTANTES = {
    tension: 'Tension (ex. 12/8)',
    poids: 'Poids (kg)',
    temperature: 'Température (°C)',
    glycemie: 'Glycémie (g/L)'
  };

  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const esc = (s) => L.escapeHtml(s);

  function creerEl(tag, attrs, ...enfants) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'text') el.textContent = String(v);
        else if (k === 'class') el.className = v;
        else if (k === 'hidden') el.hidden = !!v;
        else if (k === 'dataset' && typeof v === 'object') Object.assign(el.dataset, v);
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    for (const e of enfants) {
      if (e === null || e === undefined || e === false) continue;
      if (Array.isArray(e)) {
        for (const sub of e) {
          if (sub !== null && sub !== undefined && sub !== false) {
            el.append(typeof sub === 'string' ? document.createTextNode(sub) : sub);
          }
        }
      } else {
        el.append(typeof e === 'string' ? document.createTextNode(e) : e);
      }
    }
    return el;
  }

  function creerSvg(tag, attrs, ...enfants) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null) continue;
        el.setAttribute(k, String(v));
      }
    }
    for (const e of enfants) {
      if (e) el.append(e);
    }
    return el;
  }

  function remplacerEnfants(cible, ...enfants) {
    cible.textContent = '';
    for (const e of enfants) {
      if (e === null || e === undefined || e === false) continue;
      if (Array.isArray(e)) {
        for (const sub of e) {
          if (sub !== null && sub !== undefined && sub !== false) {
            cible.append(typeof sub === 'string' ? document.createTextNode(sub) : sub);
          }
        }
      } else {
        cible.append(typeof e === 'string' ? document.createTextNode(e) : e);
      }
    }
  }

  function heureActuelle() {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  let toastTimer = null;
  function toast(msg, estErreur) {
    const el = $('#toast');
    el.textContent = msg;
    el.className = 'visible' + (estErreur ? ' erreur' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, 4200);
  }

  function profil(id) { return etat.profiles.find((p) => p.id === id); }
  function nomProfil(id) {
    const p = profil(id);
    return p ? p.name : 'Profil supprimé';
  }

  async function chargerDonnees() {
    const [profiles, treatments, doses, vaccines, contacts, constantes] = await Promise.all([
      DB.tout('profiles'), DB.tout('treatments'), DB.tout('doses'),
      DB.tout('vaccines'), DB.tout('contacts'), DB.tout('constantes')
    ]);
    etat.profiles = profiles.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    etat.treatments = treatments;
    etat.doses = doses;
    etat.vaccines = vaccines;
    etat.contacts = contacts;
    etat.constantes = constantes;
    etat.profilActif = await DB.getSetting('profilActif', null);
    if (!etat.profilActif || !profil(etat.profilActif)) etat.profilActif = etat.profiles[0] ? etat.profiles[0].id : null;
    etat.duo = await DB.getSetting('duo', { mode: 'solo', a: etat.profilActif, b: null });
    if (!etat.duo.a || !profil(etat.duo.a)) etat.duo.a = etat.profilActif;
    if (etat.duo.b && !profil(etat.duo.b)) etat.duo.b = null;
    if (etat.duo.mode === 'duo' && !etat.duo.b && etat.profilActif) {
      const autre = etat.profiles.find((p) => p.id !== etat.duo.a);
      etat.duo.b = autre ? autre.id : etat.duo.a;
    }
    etat.theme = await DB.getSetting('theme', 'charte');
    etat.rappels = await DB.getSetting('rappels', false);
    etat.lock = await DB.getSetting('lock', null);
    etat.tailleTexte = await DB.getSetting('tailleTexte', 'normal');
  }

  async function sauvegarderCle(cle, valeur) { await DB.setSetting(cle, valeur); }

  function appliquerTheme(t) {
    etat.theme = t;
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('omni-medikit-theme', t); } catch (e) { /* mode privé */ }
    const meta = $('meta[name="theme-color"]');
    const couleurs = { charte: '#a777ff', sombre: '#b79bff', clair: '#6a3fd4' };
    if (meta && couleurs[t]) meta.setAttribute('content', couleurs[t]);
    $$('#choix-theme button').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.theme === t));
    });
  }

  function showVue(vue) {
    etat.vue = vue;
    $$('.vue').forEach((s) => { s.hidden = s.id !== 'vue-' + vue; });
    $$('.nav button').forEach((b) => {
      if (b.dataset.vue === vue) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    window.scrollTo({ top: 0 });
    try { history.replaceState(null, '', '#' + vue); } catch (e) {}
  }

  function optionsProfils(select, valeur, avecToutes) {
    let html = '';
    if (avecToutes) html += '<option value="">Toutes les personnes</option>';
    for (const p of etat.profiles) {
      html += '<option value="' + esc(p.id) + '"' + (p.id === valeur ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    }
    select.innerHTML = html;
  }

  function statutPill(t, ref) {
    const s = L.statutTraitement(t, ref);
    const libelles = {
      'en-cours': ['En cours', ''],
      'bientot-termine': ['Bientôt terminé', 'avert'],
      'a-vie': ['À vie', ''],
      'a-venir': ['À venir', 'neutre'],
      'termine': ['Terminé', 'neutre']
    };
    const [lib, cls] = libelles[s] || [s, 'neutre'];
    return '<span class="statut ' + cls + '">' + lib + '</span>';
  }

  function dosesAujourdhui(treatmentId, today) {
    return etat.doses.filter((d) => d.treatmentId === treatmentId && d.date === today);
  }

  function stockRestant(t) {
    if (t.stockInitial === null || t.stockInitial === undefined || t.stockInitial === '') return null;
    const pris = etat.doses.filter((d) => d.treatmentId === t.id).length;
    return Math.max(0, Number(t.stockInitial) - pris);
  }

  function stockHtml(t) {
    const s = stockRestant(t);
    if (s === null) return '';
    const unite = t.stockUnite ? ' ' + esc(t.stockUnite) : '';
    return ' · stock : <strong>' + s + unite + '</strong>' + (s <= 3 ? ' <span class="statut avert">stock bas</span>' : '');
  }

  function actionPriseHTML(t, today) {
    const moments = (t.frequency && t.frequency.type !== 'fois') ? L.normaliserMoments(t.frequency.moments) : [];
    if (moments.length) {
      const dosesJour = dosesAujourdhui(t.id, today);
      const prisParMoment = new Set(dosesJour.map((d) => d.moment).filter((m) => moments.includes(m)));
      const prisesHorsCreneaux = dosesJour.filter((d) => !d.moment || !moments.includes(d.moment)).length;
      const totalPrises = Math.min(moments.length, prisParMoment.size + prisesHorsCreneaux);
      const boutons = moments.map((m) => {
        const pris = prisParMoment.has(m);
        const lib = L.LIBELLES_MOMENTS[m];
        return '<button type="button" class="petit-bouton bouton-moment' + (pris ? ' pris actif' : '') +
          '" data-action="basculer-moment" data-id="' + esc(t.id) + '" data-moment="' + m +
          '" aria-pressed="' + String(pris) + '">' + (pris ? '✓ ' : '') + esc(lib) + '</button>';
      }).join('');
      const indicateur = totalPrises >= moments.length
        ? '<span class="statut succes">✓ ' + totalPrises + '/' + moments.length + ' pris</span>'
        : '<span class="meta">' + totalPrises + '/' + moments.length + '</span>';
      const annulerPrecedente = prisesHorsCreneaux > 0
        ? ' <button type="button" class="petit-bouton" data-action="annuler-prise" data-id="' + esc(t.id) + '">Annuler la précédente</button>'
        : '';
      return '<div class="prises-moments" role="group" aria-label="Créneaux de prise pour ' + esc(t.name) + '">' +
        boutons + ' ' + indicateur + annulerPrecedente + '</div>';
    }
    const prevu = L.dosesPrévuesParJour(t.frequency, today);
    const prises = dosesAujourdhui(t.id, today).length;
    if (prises >= prevu && prevu > 0) {
      return '<span class="statut succes">✓ ' + prises + '/' + prevu + ' pris</span>' +
        ' <button type="button" class="petit-bouton" data-action="annuler-prise" data-id="' + esc(t.id) + '">Annuler la dernière</button>';
    }
    return '<button type="button" class="petit-bouton pris" data-action="pris" data-id="' + esc(t.id) + '">Pris ✓</button>' +
      ' <span class="meta">' + prises + '/' + prevu + '</span>';
  }

  function ligneMed(t, today, avecBouton) {
    const fin = t.lifetime ? 'traitement à vie' : 'fin le ' + esc(L.formaterDateCourte(t.endDate));
    return '<div class="med">' +
      '<div><div class="nom">' + esc(t.name) + (t.dosage ? ' — ' + esc(t.dosage) : '') + '</div>' +
      '<div class="detail">' + esc(L.decrireFrequence(t.frequency)) + ' · début ' + esc(L.formaterDateCourte(t.startDate)) + (t.reminderTime ? ' · rappel à ' + esc(t.reminderTime) : '') + stockHtml(t) + ' · ' + fin + '</div></div>' +
      (avecBouton ? actionPriseHTML(t, today) : '') + '</div>';
  }

  function panelProfilHTML(id) {
    const p = profil(id);
    if (!p) return '';
    const today = L.aujourdhui();
    const trs = etat.treatments.filter((t) => t.profileId === id);
    const actifs = trs.filter((t) => ['en-cours', 'bientot-termine', 'a-vie'].includes(L.statutTraitement(t, today)));
    const duJour = actifs.filter((t) => L.estProgrammeLe(t.frequency, today));
    const idsDuJour = new Set(duJour.map((t) => t.id));
    const enCours = trs.filter((t) => L.statutTraitement(t, today) === 'en-cours' && !idsDuJour.has(t.id));
    const bientot = trs.filter((t) => L.statutTraitement(t, today) === 'bientot-termine' && !idsDuJour.has(t.id));
    const aVie = trs.filter((t) => L.statutTraitement(t, today) === 'a-vie' && !idsDuJour.has(t.id));
    const rappels = etat.vaccines
      .filter((v) => v.profileId === id && v.reminderDate && ['en-retard', 'bientot'].includes(L.statutRappel(v.reminderDate, today)))
      .sort((a, b) => a.reminderDate.localeCompare(b.reminderDate));

    const age = p.birthdate ? L.ageEnAnnees(p.birthdate, today) : null;
    let html = '<article class="panel-profil" aria-label="Suivi de ' + esc(p.name) + '">' +
      '<h3>' + esc(p.name) + (age !== null ? ' <span class="statut neutre">' + age + ' ans</span>' : '') + '</h3>';
    if (p.allergies || p.criseAllergique) {
      html += '<div class="alerte-sante">' +
        (p.allergies ? '<p><strong>⚠ Allergies :</strong> ' + esc(p.allergies) + '</p>' : '') +
        (p.criseAllergique ? '<p><strong>En cas de crise allergique :</strong> ' + esc(p.criseAllergique) + '</p>' : '') +
        '</div>';
    }
    const obs7 = L.observance(trs, etat.doses.filter((d) => d.profileId === id), today, 7);
    if (obs7 !== null) html += '<p class="meta">Observance sur 7 jours : <strong>' + obs7 + ' %</strong></p>';

    html += '<div class="groupe-suivi"><span class="etiquette">Aujourd’hui (' + L.formaterDateCourte(today) + ')</span>';
    if (duJour.length) html += duJour.map((t) => ligneMed(t, today, true)).join('');
    else html += '<p class="vide">Aucun médicament prévu aujourd’hui.</p>';
    html += '</div>';

    html += '<div class="groupe-suivi"><span class="etiquette">En cours</span>';
    if (enCours.length) html += enCours.map((t) => ligneMed(t, today, false)).join('');
    else html += '<p class="vide">Aucun traitement en cours.</p>';
    html += '</div>';

    html += '<div class="groupe-suivi"><span class="etiquette">Bientôt terminés (7 jours)</span>';
    if (bientot.length) html += bientot.map((t) => ligneMed(t, today, false)).join('');
    else html += '<p class="vide">Rien à signaler.</p>';
    html += '</div>';

    html += '<div class="groupe-suivi"><span class="etiquette">Traitements à vie</span>';
    if (aVie.length) html += aVie.map((t) => ligneMed(t, today, false)).join('');
    else html += '<p class="vide">Aucun traitement à vie.</p>';
    html += '</div>';

    if (rappels.length) {
      html += '<div class="groupe-suivi"><span class="etiquette">Rappels de vaccins</span>';
      for (const v of rappels) {
        const s = L.statutRappel(v.reminderDate, today);
        html += '<div class="med"><div><div class="nom">' + esc(v.name) + '</div>' +
          '<div class="detail">rappel le ' + L.formaterDateCourte(v.reminderDate) + '</div></div>' +
          '<span class="statut ' + (s === 'en-retard' ? 'danger' : 'avert') + '">' +
          (s === 'en-retard' ? 'En retard' : 'À venir') + '</span></div>';
      }
      html += '</div>';
    }

    const ec = p.emergencyContact;
    if (ec && ec.phone) {
      const href = ec.mode === 'sms'
        ? L.lienSms(ec.phone, (ec.smsText || SMS_DEFAUT).replaceAll('{prenom}', p.name))
        : L.lienTel(ec.phone);
      html += '<div class="groupe-suivi"><span class="etiquette">Contact d’urgence</span>' +
        '<div class="med"><div><div class="nom">' + esc(ec.name || 'Contact d’urgence') + '</div>' +
        '<div class="detail">' + esc(ec.phone) + ' · ' + (ec.mode === 'sms' ? 'SMS pré-rédigé' : 'appel direct') + '</div></div>' +
        '<a class="petit-bouton urgence" href="' + esc(href) + '">' + (ec.mode === 'sms' ? 'Envoyer le SMS' : 'Appeler') + '</a></div></div>';
    }

    html += '</article>';
    return html;
  }

  function renderAccueil() {
    const today = L.aujourdhui();
    const d = L.parseDate(today);
    $('#date-du-jour').textContent = (L.nomJour(today).charAt(0).toUpperCase() + L.nomJour(today).slice(1)) + ' ' + L.formaterDate(today);

    const sel = $('#sel-profil');
    optionsProfils(sel, etat.profilActif, false);

    const duo = etat.duo.mode === 'duo';
    $('#mode-solo').setAttribute('aria-pressed', String(!duo));
    $('#mode-duo').setAttribute('aria-pressed', String(duo));
    $('#selecteurs-duo').hidden = !duo;
    $('#panels').hidden = duo;
    $('#panels-duo').hidden = !duo;

    if (!etat.profiles.length) {
      $('#panels').innerHTML = '<div class="encart"><p>Aucun profil pour l’instant. Crée un premier profil dans l’onglet <strong>Profils</strong> pour commencer le suivi.</p></div>';
      $('#panels-duo').innerHTML = '';
      return;
    }

    if (!duo) {
      $('#panels').innerHTML = panelProfilHTML(etat.profilActif);
    } else {
      optionsProfils($('#sel-duo-a'), etat.duo.a, false);
      optionsProfils($('#sel-duo-b'), etat.duo.b, false);
      $('#panels-duo').innerHTML = panelProfilHTML(etat.duo.a) + panelProfilHTML(etat.duo.b);
    }
  }

  function renderProfils() {
    const el = $('#liste-profils');
    if (!etat.profiles.length) {
      el.innerHTML = '<div class="encart"><p>Aucun profil. Crées-en un pour suivre une personne.</p></div>';
      return;
    }
    el.innerHTML = etat.profiles.map((p) => {
      const age = p.birthdate ? L.ageEnAnnees(p.birthdate) : null;
      const ec = p.emergencyContact;
      return '<article class="carte">' +
        '<div class="carte-tete">' +
        '<h3>' + esc(p.name) + '</h3>' +
        (age !== null ? '<span class="statut neutre">' + age + ' ans</span>' : '') + '</div>' +
        (p.birthdate ? '<p>Né(e) le ' + esc(L.formaterDate(p.birthdate)) + '</p>' : '') +
        (p.note ? '<p>' + esc(p.note) + '</p>' : '') +
        (p.allergies ? '<p><span class="statut danger">⚠ Allergies : ' + esc(p.allergies) + '</span></p>' : '') +
        (p.criseAllergique ? '<p><strong>Crise allergique :</strong> ' + esc(p.criseAllergique) + '</p>' : '') +
        (() => { const o = L.observance(etat.treatments.filter((t) => t.profileId === p.id), etat.doses.filter((d) => d.profileId === p.id), L.aujourdhui(), 30); return o === null ? '' : '<p class="meta">Observance 30 jours : ' + o + ' %</p>'; })() +
        (ec && (ec.name || ec.phone) ? '<p>Contact d’urgence : <strong>' + esc(ec.name || '—') + '</strong> ' + esc(ec.phone || '') +
          ' (' + (ec.mode === 'sms' ? 'SMS' : 'appel') + ')</p>' : '<p class="vide">Aucun contact d’urgence configuré.</p>') +
        '<div class="ligne">' +
        '<button type="button" class="petit-bouton" data-action="edit-profil" data-id="' + esc(p.id) + '">Modifier</button>' +
        '<button type="button" class="petit-bouton danger" data-action="del-profil" data-id="' + esc(p.id) + '">Supprimer</button>' +
        '</div></article>';
    }).join('');
  }

  function renderTraitements() {
    optionsProfils($('#filtre-traitements'), etat.filtreTraitements, true);
    const el = $('#liste-traitements');
    let liste = etat.treatments.slice();
    if (etat.filtreTraitements) liste = liste.filter((t) => t.profileId === etat.filtreTraitements);
    if (etat.rechercheTraitements) liste = liste.filter((t) => (t.name + ' ' + (t.dosage || '') + ' ' + (t.note || '')).toLowerCase().includes(etat.rechercheTraitements));
    const today = L.aujourdhui();
    const ordre = { 'en-cours': 0, 'bientot-termine': 1, 'a-vie': 2, 'a-venir': 3, 'termine': 4 };
    liste.sort((a, b) => {
      const s = L.statutTraitement(a, today) , s2 = L.statutTraitement(b, today);
      return (ordre[s] - ordre[s2]) || a.name.localeCompare(b.name, 'fr');
    });
    if (!liste.length) {
      el.innerHTML = '<div class="encart"><p>Aucun traitement' + (etat.filtreTraitements ? ' pour cette personne' : '') + '.</p></div>';
      return;
    }
    el.innerHTML = liste.map((t) => {
      const actif = ['en-cours', 'bientot-termine', 'a-vie'].includes(L.statutTraitement(t, today));
      const programme = actif && L.estProgrammeLe(t.frequency, today);
      return '<article class="ligne-carte">' +
        '<div class="titre"><h3>' + esc(t.name) + (t.dosage ? ' <span class="meta">· ' + esc(t.dosage) + '</span>' : '') + '</h3>' + statutPill(t, today) + '</div>' +
        '<p class="meta">' + esc(nomProfil(t.profileId)) + ' · ' + esc(L.decrireFrequence(t.frequency)) + (t.reminderTime ? ' · rappel à ' + esc(t.reminderTime) : '') + stockHtml(t) + ' · début ' + esc(L.formaterDateCourte(t.startDate)) +
        (t.lifetime ? ' · <strong>à vie</strong>' : ' · fin ' + esc(L.formaterDateCourte(t.endDate))) + '</p>' +
        (t.note ? '<p class="meta">' + esc(t.note) + '</p>' : '') +
        '<div class="actions">' +
        (programme ? actionPriseHTML(t, today) : '') +
        '<button type="button" class="petit-bouton" data-action="hist-traitement" data-id="' + esc(t.id) + '">Historique des prises</button>' +
        '<button type="button" class="petit-bouton" data-action="edit-traitement" data-id="' + esc(t.id) + '">Modifier</button>' +
        '<button type="button" class="petit-bouton danger" data-action="del-traitement" data-id="' + esc(t.id) + '">Supprimer</button>' +
        '</div></article>';
    }).join('');
  }

  function renderVaccins() {
    optionsProfils($('#filtre-vaccins'), etat.filtreVaccins, true);
    const el = $('#liste-vaccins');
    let liste = etat.vaccines.slice();
    if (etat.filtreVaccins) liste = liste.filter((v) => v.profileId === etat.filtreVaccins);
    liste.sort((a, b) => (b.lastDate || '').localeCompare(a.lastDate || ''));
    if (!liste.length) {
      el.innerHTML = '<div class="encart"><p>Aucun vaccin enregistré.</p></div>';
      return;
    }
    const today = L.aujourdhui();
    el.innerHTML = liste.map((v) => {
      const s = L.statutRappel(v.reminderDate, today);
      return '<article class="ligne-carte">' +
        '<div class="titre"><h3>' + esc(v.name) + '</h3>' +
        (s === 'en-retard' ? '<span class="statut danger">Rappel en retard</span>' : s === 'bientot' ? '<span class="statut avert">Rappel à venir</span>' : s === 'ok' ? '<span class="statut succes">Rappel programmé</span>' : '<span class="statut neutre">Pas de rappel</span>') +
        '</div>' +
        '<p class="meta">' + esc(nomProfil(v.profileId)) +
        (v.lastDate ? ' · dernière injection le ' + esc(L.formaterDate(v.lastDate)) : '') +
        (v.reminderDate ? ' · prochain rappel le ' + esc(L.formaterDate(v.reminderDate)) : '') + '</p>' +
        (v.note ? '<p class="meta">' + esc(v.note) + '</p>' : '') +
        '<div class="actions">' +
        '<button type="button" class="petit-bouton" data-action="edit-vaccin" data-id="' + esc(v.id) + '">Modifier</button>' +
        '<button type="button" class="petit-bouton danger" data-action="del-vaccin" data-id="' + esc(v.id) + '">Supprimer</button>' +
        '</div></article>';
    }).join('');
  }

  function renderContacts() {
    optionsProfils($('#filtre-contacts'), etat.filtreContacts, true);
    const el = $('#liste-contacts');
    let liste = etat.contacts.slice();
    if (etat.filtreContacts) liste = liste.filter((c) => !c.profileId || c.profileId === etat.filtreContacts);
    if (etat.rechercheContacts) liste = liste.filter((c) => (c.name + ' ' + (c.specialty || '') + ' ' + (c.address || '')).toLowerCase().includes(etat.rechercheContacts));
    liste.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    if (!liste.length) {
      el.innerHTML = '<div class="encart"><p>Aucun contact médical enregistré.</p></div>';
      return;
    }
    el.innerHTML = liste.map((c) => {
      const portee = c.profileId ? esc(nomProfil(c.profileId)) : 'Global (toutes les personnes)';
      return '<article class="ligne-carte">' +
        '<div class="titre"><h3>' + esc(c.name) + '</h3>' + (c.specialty ? '<span class="statut">' + esc(c.specialty) + '</span>' : '') + '</div>' +
        '<p class="meta">' + portee + '</p>' +
        (c.phone ? '<p class="meta"><a href="' + esc(L.lienTel(c.phone)) + '">' + esc(c.phone) + '</a></p>' : '') +
        (c.address ? '<p class="meta">' + esc(c.address) + '</p>' : '') +
        (c.note ? '<p class="meta">' + esc(c.note) + '</p>' : '') +
        '<div class="actions">' +
        (c.phone ? '<a class="petit-bouton" href="' + esc(L.lienTel(c.phone)) + '">Appeler</a>' : '') +
        '<button type="button" class="petit-bouton" data-action="edit-contact" data-id="' + esc(c.id) + '">Modifier</button>' +
        '<button type="button" class="petit-bouton danger" data-action="del-contact" data-id="' + esc(c.id) + '">Supprimer</button>' +
        '</div></article>';
    }).join('');
  }

  function parserValeurConstante(type, valeur) {
    const brut = String(valeur || '').trim().replaceAll(',', '.');
    if (!brut) return null;
    if (type === 'tension') {
      const m = brut.match(/^(\d+(?:\.\d+)?)\s*[/\-]\s*(\d+(?:\.\d+)?)/);
      if (!m) return null;
      const v1 = parseFloat(m[1]);
      const v2 = parseFloat(m[2]);
      return Number.isFinite(v1) && Number.isFinite(v2) ? { v1, v2 } : null;
    }
    const m = brut.match(/^(-?\d+(?:\.\d+)?)/);
    if (!m) return null;
    const v1 = parseFloat(m[1]);
    return Number.isFinite(v1) ? { v1, v2: null } : null;
  }

  function formaterNombreCourt(n) {
    return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
  }

  function creerGraphiqueConstante(type, mesures) {
    const points = mesures
      .slice()
      .sort((a, b) => (a.date + (a.heure || '')).localeCompare(b.date + (b.heure || '')))
      .map((c) => {
        const parsed = parserValeurConstante(type, c.valeur);
        return parsed ? { c, v1: parsed.v1, v2: parsed.v2 } : null;
      })
      .filter(Boolean);
    if (points.length < 2) return null;

    const valeurs = [];
    let aSecondaire = false;
    for (const p of points) {
      valeurs.push(p.v1);
      if (p.v2 !== null) { valeurs.push(p.v2); aSecondaire = true; }
    }
    let min = Math.min(...valeurs);
    let max = Math.max(...valeurs);
    if (min === max) { min -= 1; max += 1; }
    const margeY = (max - min) * 0.1;
    min -= margeY;
    max += margeY;

    const L_SVG = 460;
    const H_SVG = 170;
    const g = 46;
    const d = 16;
    const h = 16;
    const b = 28;
    const largeur = L_SVG - g - d;
    const hauteur = H_SVG - h - b;
    const coordX = (i) => g + (points.length === 1 ? largeur / 2 : (i / (points.length - 1)) * largeur);
    const coordY = (v) => h + hauteur - ((v - min) / (max - min)) * hauteur;

    const svg = creerSvg('svg', {
      class: 'graphique',
      viewBox: '0 0 ' + L_SVG + ' ' + H_SVG,
      role: 'img',
      'aria-label': (TYPES_CONSTANTES[type] || type) + ' (' + points.length + ' mesures)'
    });

    for (const frac of [0, 0.5, 1]) {
      const y = h + frac * hauteur;
      const val = max - frac * (max - min);
      svg.append(
        creerSvg('line', { class: 'repere', x1: g, y1: y.toFixed(1), x2: L_SVG - d, y2: y.toFixed(1) }),
        creerSvg('text', { class: 'legende', x: g - 6, y: (y + 4).toFixed(1), 'text-anchor': 'end' },
          document.createTextNode(formaterNombreCourt(val)))
      );
    }

    const pts1 = points.map((p, i) => coordX(i).toFixed(1) + ',' + coordY(p.v1).toFixed(1)).join(' ');
    svg.append(creerSvg('polyline', { class: 'courbe', points: pts1 }));
    if (aSecondaire) {
      const pts2 = points
        .map((p, i) => (p.v2 !== null ? coordX(i).toFixed(1) + ',' + coordY(p.v2).toFixed(1) : null))
        .filter(Boolean)
        .join(' ');
      if (pts2) svg.append(creerSvg('polyline', { class: 'courbe-sec', points: pts2 }));
    }

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const cx = coordX(i).toFixed(1);
      svg.append(creerSvg('circle', { class: 'point', cx, cy: coordY(p.v1).toFixed(1), r: '4' }));
      if (p.v2 !== null) {
        svg.append(creerSvg('circle', { class: 'point-sec', cx, cy: coordY(p.v2).toFixed(1), r: '3.5' }));
      }
    }

    svg.append(
      creerSvg('text', { class: 'legende', x: g, y: H_SVG - 6, 'text-anchor': 'start' },
        document.createTextNode(L.formaterDateCourte(points[0].c.date))),
      creerSvg('text', { class: 'legende', x: L_SVG - d, y: H_SVG - 6, 'text-anchor': 'end' },
        document.createTextNode(L.formaterDateCourte(points[points.length - 1].c.date)))
    );

    return creerEl('figure', { class: 'figure-graphique' },
      creerEl('figcaption', { text: (TYPES_CONSTANTES[type] || type) + ' (' + points.length + ' mesures)' }),
      svg);
  }

  function renderConstantes() {
    optionsProfils($('#filtre-constantes'), etat.filtreConstantes, true);
    const el = $('#liste-constantes');
    let liste = etat.constantes.slice();
    if (etat.filtreConstantes) liste = liste.filter((c) => c.profileId === etat.filtreConstantes);
    liste.sort((a, b) => (b.date + (b.heure || '')).localeCompare(a.date + (a.heure || '')));
    if (!liste.length) {
      remplacerEnfants(el, creerEl('div', { class: 'encart' }, creerEl('p', { text: 'Aucune mesure enregistrée.' })));
      return;
    }

    const blocs = [];
    const profilCible = etat.filtreConstantes || (etat.profiles.length === 1 ? etat.profiles[0].id : '');
    if (profilCible) {
      const parType = new Map();
      for (const c of liste.filter((x) => x.profileId === profilCible)) {
        if (!parType.has(c.type)) parType.set(c.type, []);
        parType.get(c.type).push(c);
      }
      const figures = [];
      for (const [type, mesures] of parType.entries()) {
        const fig = creerGraphiqueConstante(type, mesures);
        if (fig) figures.push(fig);
      }
      if (figures.length) blocs.push(creerEl('div', { class: 'graphiques-constantes' }, figures));
    }

    const tbody = creerEl('tbody', null, liste.map((c) => creerEl('tr', null,
      creerEl('td', { text: L.formaterDateCourte(c.date) + (c.heure ? ' ' + c.heure : '') }),
      creerEl('td', { text: nomProfil(c.profileId) }),
      creerEl('td', { text: TYPES_CONSTANTES[c.type] || c.type }),
      creerEl('td', null, creerEl('strong', { class: 'mono', text: c.valeur })),
      creerEl('td', { text: c.note || '' }),
      creerEl('td', null,
        creerEl('button', { type: 'button', class: 'petit-bouton', dataset: { action: 'edit-constante', id: c.id }, text: 'Modifier' }),
        ' ',
        creerEl('button', { type: 'button', class: 'petit-bouton danger', dataset: { action: 'del-constante', id: c.id }, text: 'Supprimer' }))
    )));

    const table = creerEl('table', { class: 'table' },
      creerEl('thead', null, creerEl('tr', null,
        creerEl('th', { text: 'Date' }),
        creerEl('th', { text: 'Personne' }),
        creerEl('th', { text: 'Mesure' }),
        creerEl('th', { text: 'Valeur' }),
        creerEl('th', { text: 'Note' }),
        creerEl('th')
      )),
      tbody
    );
    blocs.push(table);
    remplacerEnfants(el, blocs);
  }

  function formConstanteHTML(c) {
    let options = '<option value="">— choisir —</option>';
    for (const p of etat.profiles) options += '<option value="' + esc(p.id) + '"' + (c.profileId === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    const types = Object.entries(TYPES_CONSTANTES).map(([k, v]) => '<option value="' + k + '"' + (c.type === k ? ' selected' : '') + '>' + esc(v) + '</option>').join('');
    return '<div class="champ" data-cle="profileId"><span>Personne</span><select name="profileId" required>' + options + '</select><span class="erreur" data-erreur="profileId"></span></div>' +
      '<div class="champ" data-cle="type"><span>Mesure</span><select name="type" required>' + types + '</select><span class="erreur" data-erreur="type"></span></div>' +
      '<div class="champ" data-cle="valeur"><span>Valeur</span><input type="text" name="valeur" required maxlength="40" placeholder="ex. 12/8, 72, 37,2, 0,95" value="' + esc(c.valeur || '') + '"><span class="erreur" data-erreur="valeur"></span></div>' +
      '<div class="champ" data-cle="date"><span>Date</span><input type="date" name="date" required value="' + esc(c.date || L.aujourdhui()) + '"><span class="erreur" data-erreur="date"></span></div>' +
      champ('Heure (facultative)', '<input type="time" name="heure" value="' + esc(c.heure || '') + '">') +
      champ('Note', '<textarea name="note">' + esc(c.note || '') + '</textarea>');
  }

  async function enregistrerConstante() {
    const f = modalForm;
    const c = {
      id: f.dataset.id || L.uuid(),
      profileId: lireValeur(f, 'profileId'),
      type: lireValeur(f, 'type'),
      valeur: lireValeur(f, 'valeur').trim(),
      date: lireValeur(f, 'date'),
      heure: lireValeur(f, 'heure') || '',
      note: lireValeur(f, 'note').trim()
    };
    const erreurs = {};
    if (!c.profileId) erreurs.profileId = 'Choisis une personne.';
    if (!c.type) erreurs.type = 'Choisis une mesure.';
    if (!c.valeur) erreurs.valeur = 'La valeur est obligatoire.';
    if (!c.date || !L.estDateValide(c.date)) erreurs.date = 'Date invalide.';
    if (Object.keys(erreurs).length) { afficherErreurs(erreurs); return; }
    await DB.put('constantes', c);
    await chargerDonnees();
    renderTout();
    fermerModal();
    toast('Mesure enregistrée.');
  }

  function renderUrgences() {
    remplacerEnfants($('#liste-urgences'), URGENCES.map((u) =>
      creerEl('article', { class: 'urgence-carte' },
        creerEl('span', { class: 'etiquette', text: u.nom }),
        creerEl('span', { class: 'num', text: u.num }),
        creerEl('p', { text: u.desc }),
        creerEl('div', { class: 'ligne ligne-serree' },
          u.liens.map((l) => creerEl('a', { class: 'petit-bouton urgence', href: l.href, text: l.label }))))
    ));

    const el = $('#contacts-urgence');
    if (!etat.profiles.length) {
      remplacerEnfants(el, creerEl('p', { class: 'vide', text: 'Aucun profil — à créer dans l’onglet Profils.' }));
      return;
    }
    remplacerEnfants(el, etat.profiles.map((p) => {
      const ec = p.emergencyContact || {};
      const alerte = (p.allergies || p.criseAllergique)
        ? creerEl('div', { class: 'alerte-sante' },
            p.allergies ? creerEl('p', null, creerEl('strong', { text: '⚠ Allergies :' }), ' ', p.allergies) : null,
            p.criseAllergique ? creerEl('p', null, creerEl('strong', { text: 'En cas de crise allergique :' }), ' ', p.criseAllergique) : null)
        : null;
      let blocContact;
      if (ec.phone) {
        const smsCorps = (ec.smsText || SMS_DEFAUT).replaceAll('{prenom}', p.name);
        const href = ec.mode === 'sms' ? L.lienSms(ec.phone, smsCorps) : L.lienTel(ec.phone);
        blocContact = creerEl('div', { class: 'med' },
          creerEl('div', null,
            creerEl('div', { class: 'nom', text: ec.name || 'Contact d’urgence' }),
            creerEl('div', { class: 'detail', text: ec.phone + ' · ' + (ec.mode === 'sms' ? 'SMS pré-rédigé : « ' + smsCorps + ' »' : 'appel direct') })),
          creerEl('a', { class: 'petit-bouton urgence', href, text: ec.mode === 'sms' ? 'Envoyer le SMS' : 'Appeler' }));
      } else {
        blocContact = creerEl('p', { class: 'vide', text: 'Aucun contact d’urgence configuré — à définir dans l’onglet Profils.' });
      }
      return creerEl('div', { class: 'ligne-carte' }, creerEl('h3', { text: p.name }), alerte, blocContact);
    }));
  }

  function renderReglages() {
    appliquerTheme(etat.theme);
    const total = etat.profiles.length + etat.treatments.length + etat.doses.length +
      etat.vaccines.length + etat.contacts.length + etat.constantes.length;
    $('#info-donnees').textContent = etat.profiles.length + ' profil(s), ' + etat.treatments.length +
      ' traitement(s), ' + etat.doses.length + ' prise(s), ' + etat.vaccines.length + ' vaccin(s), ' +
      etat.contacts.length + ' contact(s), ' + etat.constantes.length + ' constante(s) — ' + total + ' enregistrement(s) au total, stockés localement.';
    const verrouActif = !!(etat.lock && etat.lock.enabled);
    $('#info-verrou').textContent = verrouActif ? 'Verrouillage actif : un code est demandé à l’ouverture.' : 'Verrouillage inactif.';
    $('#btn-verrou').textContent = verrouActif ? 'Modifier le code' : 'Activer le verrouillage';
    $('#btn-desactiver-verrou').hidden = !verrouActif;
    $('#opt-rappels').checked = !!etat.rappels;
    let infoRappels = etat.rappels ? 'Rappels actifs.' : 'Rappels désactivés.';
    if (etat.rappels) {
      infoRappels += ('Notification' in window && Notification.permission === 'granted')
        ? ' Notifications autorisées par le navigateur.'
        : ' Notifications non autorisées : seuls des messages internes seront affichés.';
    }
    $('#info-rappels').textContent = infoRappels;
    $$('#choix-taille button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.taille === etat.tailleTexte)));
    $('#btn-suppr-demo').hidden = !etat.profiles.some((p) => p.demo);
    renderSnapshots();
  }

  async function renderSnapshots() {
    const el = $('#liste-snapshots');
    if (!el) return;
    const liste = await DB.listerSnapshots();
    if (!liste.length) {
      remplacerEnfants(el, creerEl('p', { class: 'vide', text: 'Aucun snapshot pour l’instant.' }));
      return;
    }
    remplacerEnfants(el, liste.map((s) =>
      creerEl('div', { class: 'med' },
        creerEl('div', null, creerEl('div', { class: 'nom', text: L.formaterDateHeure(s.date) })),
        creerEl('button', { type: 'button', class: 'petit-bouton', dataset: { action: 'restaurer-snapshot', id: s.id }, text: 'Restaurer' }))
    ));
  }

  function appliquerTaille(t) {
    etat.tailleTexte = t;
    document.documentElement.dataset.taille = t;
    try { localStorage.setItem('omni-medikit-taille', t); } catch (e) {}
    $$('#choix-taille button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.taille === t)));
  }

  function renderTout() {
    renderAccueil();
    renderProfils();
    renderTraitements();
    renderVaccins();
    renderContacts();
    renderConstantes();
    renderUrgences();
    renderReglages();
    planifierRappels();
  }

  const modal = $('#modal');
  const modalForm = $('#modal-form');
  const modalTitre = $('#modal-titre');
  const modalCorps = $('#modal-corps');
  const modalPied = $('.modal-pied', modal);
  let onValider = null;
  let histTraitementId = null;

  function ouvrirModal(titre, htmlCorps, valider) {
    modalTitre.textContent = titre;
    modalCorps.innerHTML = htmlCorps;
    if (modalPied) modalPied.hidden = false;
    $('#modal-valider').hidden = false;
    onValider = valider;
    modal.showModal();
    const premier = modalCorps.querySelector('input, select, textarea, button');
    if (premier) premier.focus();
  }

  function ouvrirModalDOM(titre, noeuds, valider) {
    modalTitre.textContent = titre;
    remplacerEnfants(modalCorps, noeuds);
    if (modalPied) modalPied.hidden = false;
    $('#modal-valider').hidden = false;
    onValider = valider;
    modal.showModal();
    const premier = modalCorps.querySelector('input, select, textarea, button');
    if (premier) premier.focus();
  }

  function fermerModal() {
    modal.close();
    onValider = null;
    histTraitementId = null;
    if (modalPied) modalPied.hidden = false;
  }

  function champ(label, inputHtml, aide) {
    return '<div class="champ"><span>' + label + '</span>' + inputHtml +
      (aide ? '<span class="aide">' + aide + '</span>' : '') +
      '<span class="erreur" data-erreur=""></span></div>';
  }

  function afficherErreurs(erreurs) {
    $$('#modal-corps [data-erreur]').forEach((el) => {
      el.textContent = el.dataset.erreur && erreurs[el.dataset.erreur] ? erreurs[el.dataset.erreur] : '';
    });
  }

  function lireValeur(form, nom) {
    const el = form.elements[nom];
    if (!el) return '';
    if (el.type === 'checkbox') return el.checked;
    return el.value;
  }

  function selectProfilsHtml(nom, valeur, requis) {
    if (!etat.profiles.length) {
      return '<p class="vide">Crée d’abord un profil dans l’onglet Profils.</p>';
    }
    let html = '<select name="' + nom + '"' + (requis ? ' required' : '') + '><option value="">— choisir —</option>';
    for (const p of etat.profiles) {
      html += '<option value="' + esc(p.id) + '"' + (p.id === valeur ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    }
    return html + '</select>';
  }

  function joursSemaineHtml() {
    return '<fieldset><legend>Jours de prise</legend><div class="checks">' +
      L.JOURS.map((j, i) => '<label><input type="checkbox" name="jour-' + (i + 1) + '" value="' + (i + 1) + '"> ' + j + '</label>').join('') +
      '</div><span class="erreur" data-erreur="frequence"></span></fieldset>';
  }

  function formProfilHTML(p) {
    const ec = p.emergencyContact || {};
    return '<div class="champ" data-cle="name"><span>Prénom ou nom</span><input type="text" name="name" required maxlength="80" value="' + esc(p.name || '') + '"><span class="aide">Obligatoire.</span><span class="erreur" data-erreur="name"></span></div>' +
      '<div class="champ" data-cle="birthdate"><span>Date de naissance (facultative)</span><input type="date" name="birthdate" value="' + esc(p.birthdate || '') + '"><span class="erreur" data-erreur="birthdate"></span></div>' +
      champ('Note libre', '<textarea name="note">' + esc(p.note || '') + '</textarea>', 'Groupe sanguin, remarques…') +
      champ('Allergies', '<textarea name="allergies" placeholder="ex. arachides, pénicilline…">' + esc(p.allergies || '') + '</textarea>', 'Champ dédié, affiché en évidence sur l’accueil, dans Urgences, à l’impression et en cas de verrouillage.') +
      champ('Traitement en cas de crise allergique', '<textarea name="criseAllergique" placeholder="ex. adrénaline (auto-injecteur), puis appeler le 15">' + esc(p.criseAllergique || '') + '</textarea>', 'Médicament d’urgence (adrénaline, antihistaminique) et conduite à tenir.') +
      '<fieldset><legend>Contact d’urgence (facultatif)</legend>' +
      champ('Nom du contact', '<input type="text" name="ecName" maxlength="80" value="' + esc(ec.name || '') + '">') +
      '<div class="champ" data-cle="ecPhone"><span>Téléphone</span><input type="tel" name="ecPhone" value="' + esc(ec.phone || '') + '"><span class="erreur" data-erreur="ecPhone"></span></div>' +
      '<div class="radios" role="radiogroup" aria-label="Action en cas d’urgence">' +
      '<label><input type="radio" name="ecMode" value="appel"' + (ec.mode !== 'sms' ? ' checked' : '') + '> Appel direct (tel:)</label>' +
      '<label><input type="radio" name="ecMode" value="sms"' + (ec.mode === 'sms' ? ' checked' : '') + '> SMS pré-rédigé (sms:)</label></div>' +
      '<div class="champ" id="champ-sms"><span>Texte du SMS (modifiable)</span><textarea name="ecSms" rows="3">' + esc(ec.smsText || SMS_DEFAUT) + '</textarea>' +
      '<span class="aide">« {prenom} » est remplacé par le prénom du profil.</span></div>' +
      '</fieldset>';
  }

  function apresFormProfil() {
    const champSms = $('#champ-sms');
    const maj = () => { champSms.hidden = modalForm.elements['ecMode'].value !== 'sms'; };
    $$('#modal-corps input[name="ecMode"]').forEach((r) => r.addEventListener('change', maj));
    maj();
  }

  async function enregistrerProfil() {
    const f = modalForm;
    const existant = f.dataset.id ? profil(f.dataset.id) : null;
    const p = {
      id: f.dataset.id || L.uuid(),
      name: lireValeur(f, 'name').trim(),
      birthdate: lireValeur(f, 'birthdate') || '',
      note: lireValeur(f, 'note').trim(),
      allergies: lireValeur(f, 'allergies').trim(),
      criseAllergique: lireValeur(f, 'criseAllergique').trim(),
      emergencyContact: {
        name: lireValeur(f, 'ecName').trim(),
        phone: lireValeur(f, 'ecPhone').trim(),
        mode: f.elements['ecMode'].value,
        smsText: lireValeur(f, 'ecSms').trim() || SMS_DEFAUT
      },
      createdAt: f.dataset.created || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    if (existant && existant.demo) p.demo = true;
    const v = L.validerProfil(p);
    if (!v.ok) { afficherErreurs(v.erreurs); return; }
    await DB.put('profiles', p);
    await chargerDonnees();
    renderTout();
    fermerModal();
    toast('Profil enregistré : ' + p.name);
  }

  function formTraitementHTML(t) {
    const f = t.frequency || { type: 'quotidien' };
    const jours = Array.isArray(f.jours) ? f.jours : [];
    const moments = L.normaliserMoments(f.moments);
    return '<div class="champ" data-cle="profileId"><span>Personne</span>' + selectProfilsHtml('profileId', t.profileId || etat.profilActif, true) + '<span class="erreur" data-erreur="profileId"></span></div>' +
      '<div class="champ" data-cle="name"><span>Nom du médicament</span><input type="text" name="name" required maxlength="120" value="' + esc(t.name || '') + '"><span class="erreur" data-erreur="name"></span></div>' +
      champ('Dosage (facultatif)', '<input type="text" name="dosage" maxlength="80" placeholder="ex. 1 comprimé, 5 ml…" value="' + esc(t.dosage || '') + '">') +
      '<div class="champ" data-cle="startDate"><span>Date de début</span><input type="date" name="startDate" required value="' + esc(t.startDate || L.aujourdhui()) + '"><span class="erreur" data-erreur="startDate"></span></div>' +
      '<div class="checks"><label><input type="checkbox" name="lifetime"' + (t.lifetime ? ' checked' : '') + '> Traitement à vie (pas de date de fin, rappel permanent)</label></div>' +
      '<div class="champ" data-cle="endDate" id="champ-fin"><span>Date de fin</span><input type="date" name="endDate" value="' + esc(t.endDate || '') + '"><span class="erreur" data-erreur="endDate"></span></div>' +
      '<div class="champ" id="champ-duree"><span>Durée en jours (facultatif, calcule la date de fin)</span><input type="number" name="dureeJours" min="1" max="36500" placeholder="ex. 10"><span class="aide">La date de fin = début + durée − 1. Tu peux aussi saisir la date de fin directement.</span><span class="erreur" data-erreur=""></span></div>' +
      champ('Heure de rappel (facultative)', '<input type="time" name="reminderTime" value="' + esc(t.reminderTime || '') + '">', 'Notification envoyée à cette heure, les jours de prise.') +
      '<div class="champ" data-cle="stockInitial"><span>Stock initial (facultatif)</span><input type="number" name="stockInitial" min="0" max="100000" placeholder="ex. 30" value="' + esc(t.stockInitial ?? '') + '"><span class="aide">Nombre d’unités au départ : décompté automatiquement à chaque prise.</span><span class="erreur" data-erreur="stockInitial"></span></div>' +
      champ('Unité du stock', '<input type="text" name="stockUnite" maxlength="30" placeholder="comprimés, ml…" value="' + esc(t.stockUnite || '') + '">') +
      '<fieldset><legend>Fréquence</legend>' +
      '<div class="radios" role="radiogroup" aria-label="Type de fréquence">' +
      '<label><input type="radio" name="freqType" value="quotidien"' + (f.type === 'quotidien' ? ' checked' : '') + '> Quotidienne (1 fois/jour)</label>' +
      '<label><input type="radio" name="freqType" value="fois"' + (f.type === 'fois' ? ' checked' : '') + '> <input type="number" name="foisParJour" min="2" max="24" value="' + esc(f.foisParJour || 2) + '" class="champ-fois"> fois par jour</label>' +
      '<label><input type="radio" name="freqType" value="jours"' + (f.type === 'jours' ? ' checked' : '') + '> Jours précis de la semaine</label>' +
      '</div>' +
      '<div id="bloc-jours"' + (f.type === 'jours' ? '' : ' hidden') + '><div class="checks">' +
      L.JOURS.map((j, i) => '<label><input type="checkbox" name="jour-' + (i + 1) + '" value="' + (i + 1) + '"' + (jours.includes(i + 1) ? ' checked' : '') + '> ' + j + '</label>').join('') +
      '</div></div>' +
      '<div id="bloc-moments"' + (f.type === 'fois' ? ' hidden' : '') + '>' +
      '<p class="aide">Moments de prise (facultatif) : coche Matin, Midi et/ou Soir pour un suivi séparé chaque jour.</p>' +
      '<div class="checks">' +
      L.MOMENTS.map((m) => '<label><input type="checkbox" name="moment-' + m + '" value="' + m + '"' + (moments.includes(m) ? ' checked' : '') + '> ' + L.LIBELLES_MOMENTS[m] + '</label>').join('') +
      '</div></div><span class="erreur" data-erreur="frequence"></span></fieldset>' +
      champ('Note', '<textarea name="note">' + esc(t.note || '') + '</textarea>');
  }

  function apresFormTraitement() {
    const f = modalForm;
    const majFin = () => {
      const aVie = f.elements['lifetime'].checked;
      $('#champ-fin').hidden = aVie;
      const champDuree = $('#champ-duree');
      if (champDuree) champDuree.hidden = aVie;
    };
    f.elements['lifetime'].addEventListener('change', majFin);
    majFin();
    const majFrequence = () => {
      const type = f.elements['freqType'].value;
      $('#bloc-jours').hidden = type !== 'jours';
      const blocMoments = $('#bloc-moments');
      if (blocMoments) blocMoments.hidden = type === 'fois';
    };
    $$('#modal-corps input[name="freqType"]').forEach((r) => r.addEventListener('change', majFrequence));
    majFrequence();
    const recalculerFin = () => {
      const debut = f.elements['startDate'].value;
      const duree = Number(f.elements['dureeJours'].value);
      if (L.estDateValide(debut) && Number.isInteger(duree) && duree >= 1) {
        f.elements['endDate'].value = L.ajouterJours(debut, duree - 1) || '';
      }
    };
    f.elements['dureeJours'].addEventListener('input', recalculerFin);
    f.elements['dureeJours'].addEventListener('change', recalculerFin);
    f.elements['startDate'].addEventListener('change', recalculerFin);
  }

  async function enregistrerTraitement() {
    const f = modalForm;
    const ancien = f.dataset.id ? etat.treatments.find((x) => x.id === f.dataset.id) : null;
    const freqType = f.elements['freqType'].value;
    const frequency = { type: freqType };
    if (freqType === 'fois') frequency.foisParJour = Number(f.elements['foisParJour'].value);
    if (freqType === 'jours') {
      frequency.jours = $$('#modal-corps input[name^="jour-"]:checked').map((c) => Number(c.value));
    }
    if (freqType === 'quotidien' || freqType === 'jours') {
      const moments = L.normaliserMoments(
        $$('#modal-corps input[name^="moment-"]:checked').map((c) => c.value)
      );
      if (moments.length) frequency.moments = moments;
    }
    const lifetime = f.elements['lifetime'].checked;
    const t = {
      id: f.dataset.id || L.uuid(),
      profileId: lireValeur(f, 'profileId'),
      name: lireValeur(f, 'name').trim(),
      dosage: lireValeur(f, 'dosage').trim(),
      startDate: lireValeur(f, 'startDate'),
      endDate: lifetime ? '' : lireValeur(f, 'endDate'),
      lifetime: lifetime,
      frequency: frequency,
      reminderTime: lireValeur(f, 'reminderTime') || '',
      stockInitial: lireValeur(f, 'stockInitial') === '' ? null : Number(lireValeur(f, 'stockInitial')),
      stockUnite: lireValeur(f, 'stockUnite').trim(),
      note: lireValeur(f, 'note').trim(),
      createdAt: f.dataset.created || new Date().toISOString()
    };
    const v = L.validerTraitement(t);
    if (!t.profileId) v.ok = false, v.erreurs.profileId = 'Choisis une personne.';
    if (!v.ok) { afficherErreurs(v.erreurs); return; }
    await DB.put('treatments', t);
    if (ancien && ancien.profileId !== t.profileId) {
      const dosesLiees = await DB.parIndex('doses', 'byTreatment', t.id);
      for (const d of dosesLiees) {
        if (d.profileId !== t.profileId) await DB.put('doses', { ...d, profileId: t.profileId });
      }
    }
    await chargerDonnees();
    renderTout();
    fermerModal();
    toast('Traitement enregistré : ' + t.name);
  }

  function formVaccinHTML(v) {
    return '<div class="champ" data-cle="profileId"><span>Personne</span>' + selectProfilsHtml('profileId', v.profileId || etat.profilActif, true) + '<span class="erreur" data-erreur="profileId"></span></div>' +
      '<div class="champ" data-cle="name"><span>Nom du vaccin</span><input type="text" name="name" required maxlength="120" value="' + esc(v.name || '') + '"><span class="erreur" data-erreur="name"></span></div>' +
      '<div class="champ" data-cle="lastDate"><span>Date de la dernière injection</span><input type="date" name="lastDate" value="' + esc(v.lastDate || '') + '"><span class="erreur" data-erreur="lastDate"></span></div>' +
      '<div class="champ" data-cle="reminderDate"><span>Date du prochain rappel (facultative)</span><input type="date" name="reminderDate" value="' + esc(v.reminderDate || '') + '"><span class="erreur" data-erreur="reminderDate"></span></div>' +
      champ('Note', '<textarea name="note">' + esc(v.note || '') + '</textarea>');
  }

  async function enregistrerVaccin() {
    const f = modalForm;
    const v = {
      id: f.dataset.id || L.uuid(),
      profileId: lireValeur(f, 'profileId'),
      name: lireValeur(f, 'name').trim(),
      lastDate: lireValeur(f, 'lastDate') || '',
      reminderDate: lireValeur(f, 'reminderDate') || '',
      note: lireValeur(f, 'note').trim()
    };
    const val = L.validerVaccin(v);
    if (!v.profileId) val.ok = false, val.erreurs.profileId = 'Choisis une personne.';
    if (!val.ok) { afficherErreurs(val.erreurs); return; }
    await DB.put('vaccines', v);
    await chargerDonnees();
    renderTout();
    fermerModal();
    toast('Vaccin enregistré : ' + v.name);
  }

  function formContactHTML(c) {
    let options = '<option value="">Global (toutes les personnes)</option>';
    for (const p of etat.profiles) {
      options += '<option value="' + esc(p.id) + '"' + (c.profileId === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    }
    return '<div class="champ" data-cle="profileId"><span>Portée</span><select name="profileId">' + options + '</select></div>' +
      '<div class="champ" data-cle="name"><span>Nom</span><input type="text" name="name" required maxlength="120" value="' + esc(c.name || '') + '"><span class="erreur" data-erreur="name"></span></div>' +
      champ('Spécialité', '<input type="text" name="specialty" maxlength="80" placeholder="ex. médecin traitant, cardiologue…" value="' + esc(c.specialty || '') + '">') +
      '<div class="champ" data-cle="phone"><span>Téléphone</span><input type="tel" name="phone" value="' + esc(c.phone || '') + '"><span class="erreur" data-erreur="phone"></span></div>' +
      champ('Adresse (facultative)', '<textarea name="address">' + esc(c.address || '') + '</textarea>') +
      champ('Note', '<textarea name="note">' + esc(c.note || '') + '</textarea>');
  }

  async function enregistrerContact() {
    const f = modalForm;
    const c = {
      id: f.dataset.id || L.uuid(),
      profileId: lireValeur(f, 'profileId') || '',
      name: lireValeur(f, 'name').trim(),
      specialty: lireValeur(f, 'specialty').trim(),
      phone: lireValeur(f, 'phone').trim(),
      address: lireValeur(f, 'address').trim(),
      note: lireValeur(f, 'note').trim()
    };
    const v = L.validerContact(c);
    if (!v.ok) { afficherErreurs(v.erreurs); return; }
    await DB.put('contacts', c);
    await chargerDonnees();
    renderTout();
    fermerModal();
    toast('Contact enregistré : ' + c.name);
  }

  function confirmerSuppression(titre, contenu, action, options) {
    const opt = options || {};
    const labelOk = opt.labelOk || 'Supprimer';
    const danger = opt.danger !== false;
    ouvrirModalDOM(titre, [
      creerEl('p', null, contenu),
      creerEl('div', { class: 'ligne ligne-droite' },
        creerEl('button', { type: 'button', class: 'bouton secondaire', id: 'conf-annuler', text: 'Annuler' }),
        creerEl('button', { type: 'button', class: 'bouton' + (danger ? ' danger' : ''), id: 'conf-ok', text: labelOk }))
    ], null);
    if (modalPied) modalPied.hidden = true;
    modal.addEventListener('close', () => { if (modalPied) modalPied.hidden = false; }, { once: true });
    $('#conf-annuler').addEventListener('click', fermerModal);
    $('#conf-ok').addEventListener('click', async () => {
      await action();
      fermerModal();
    });
  }

  function modalHistorique(t) {
    const doses = etat.doses
      .filter((d) => d.treatmentId === t.id)
      .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
    const corps = [
      creerEl('p', { class: 'meta', text: t.name + ' — ' + nomProfil(t.profileId) })
    ];
    if (!doses.length) {
      corps.push(creerEl('p', { class: 'vide', text: 'Aucune prise enregistrée pour ce traitement.' }));
    } else {
      corps.push(creerEl('div', { class: 'liste' }, doses.map((d) => {
        const libMoment = d.moment ? (L.LIBELLES_MOMENTS[d.moment] || d.moment) : '';
        return creerEl('div', { class: 'med' },
          creerEl('div', null,
            creerEl('div', { class: 'nom' },
              L.formaterDate(d.date) + ' à ' + (d.time || ''),
              libMoment ? ' ' : null,
              libMoment ? creerEl('span', { class: 'statut jour', text: libMoment }) : null),
            d.note ? creerEl('div', { class: 'detail', text: d.note }) : null),
          creerEl('button', { type: 'button', class: 'petit-bouton danger', dataset: { action: 'del-dose', id: d.id }, text: 'Supprimer' }));
      })));
    }
    ouvrirModalDOM('Historique — ' + t.name, corps, null);
    histTraitementId = t.id;
    $('#modal-valider').hidden = true;
    modal.addEventListener('close', () => { $('#modal-valider').hidden = false; histTraitementId = null; }, { once: true });
  }

  async function prendreDose(id) {
    const t = etat.treatments.find((x) => x.id === id);
    if (!t) return;
    const today = L.aujourdhui();
    const prevu = L.dosesPrévuesParJour(t.frequency, today);
    if (prevu <= 0) return;
    const prises = dosesAujourdhui(id, today).length;
    if (prises >= prevu && prevu > 0) { toast('Toutes les prises du jour sont déjà enregistrées.', true); return; }
    await DB.put('doses', {
      id: L.uuid(), treatmentId: id, profileId: t.profileId,
      date: today, time: heureActuelle(), takenAt: new Date().toISOString(), note: ''
    });
    await chargerDonnees();
    renderTout();
    toast('Prise enregistrée : ' + t.name + ' (' + (prises + 1) + '/' + prevu + ')');
  }

  async function basculerPriseMoment(id, moment) {
    const t = etat.treatments.find((x) => x.id === id);
    if (!t || !L.MOMENTS.includes(moment)) return;
    const today = L.aujourdhui();
    const existantes = dosesAujourdhui(id, today)
      .filter((d) => d.moment === moment)
      .sort((a, b) => (b.takenAt || '').localeCompare(a.takenAt || ''));
    const lib = L.LIBELLES_MOMENTS[moment];
    if (existantes.length) {
      await DB.supprimer('doses', existantes[0].id);
      await chargerDonnees();
      renderTout();
      toast('Prise annulée : ' + t.name + ' (' + lib + ').');
      return;
    }
    await DB.put('doses', {
      id: L.uuid(), treatmentId: id, profileId: t.profileId,
      date: today, time: heureActuelle(), takenAt: new Date().toISOString(),
      moment: moment, note: ''
    });
    await chargerDonnees();
    renderTout();
    const prevu = L.dosesPrévuesParJour(t.frequency, today);
    const moments = (t.frequency && t.frequency.type !== 'fois') ? L.normaliserMoments(t.frequency.moments) : [];
    const dosesJour = dosesAujourdhui(id, today);
    const prisCount = moments.length
      ? new Set(dosesJour.map((d) => d.moment).filter((m) => moments.includes(m))).size +
        dosesJour.filter((d) => !d.moment || !moments.includes(d.moment)).length
      : dosesJour.length;
    const total = Math.min(prevu, prisCount);
    toast('Prise enregistrée : ' + t.name + ' — ' + lib + ' (' + total + '/' + prevu + ')');
  }

  async function annulerDernierePrise(id) {
    const today = L.aujourdhui();
    const t = etat.treatments.find((x) => x.id === id);
    const moments = (t && t.frequency && t.frequency.type !== 'fois') ? L.normaliserMoments(t.frequency.moments) : [];
    let liste = dosesAujourdhui(id, today).sort((a, b) => (b.takenAt || '').localeCompare(a.takenAt || ''));
    if (moments.length) {
      const horsCreneaux = liste.filter((d) => !d.moment || !moments.includes(d.moment));
      if (horsCreneaux.length) liste = horsCreneaux;
    }
    if (!liste.length) return;
    await DB.supprimer('doses', liste[0].id);
    await chargerDonnees();
    renderTout();
    toast('Dernière prise annulée.');
  }

  function telechargerJsonTexte(texteJson) {
    const blob = new Blob([texteJson], { type: 'application/json' });
    const a = document.createElement('a');
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    a.href = URL.createObjectURL(blob);
    a.download = 'omni-medikit-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  async function chiffrerExport(dataObj, motDePasse) {
    if (!crypto.subtle) throw new Error('Chiffrement indisponible sur ce navigateur (contexte non sécurisé).');
    const enc = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cleBase = await crypto.subtle.importKey('raw', enc.encode(motDePasse), 'PBKDF2', false, ['deriveKey']);
    const cleAes = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
      cleBase,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );
    const clair = enc.encode(JSON.stringify(dataObj));
    const chiffre = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cleAes, clair);
    return {
      app: 'Omni-MediKit',
      encrypted: true,
      kdf: 'PBKDF2-SHA256',
      iterations: PBKDF2_ITERATIONS,
      cipher: 'AES-GCM',
      salt: octetsVersHex(salt),
      iv: octetsVersHex(iv),
      ciphertext: octetsVersBase64(new Uint8Array(chiffre))
    };
  }

  async function dechiffrerExport(enveloppe, motDePasse) {
    if (!crypto.subtle) throw new Error('Déchiffrement indisponible sur ce navigateur (contexte non sécurisé).');
    const enc = new TextEncoder();
    const salt = hexVersOctets(enveloppe.salt);
    const iv = hexVersOctets(enveloppe.iv);
    const iterations = Number.isInteger(enveloppe.iterations) && enveloppe.iterations >= 1000
      ? enveloppe.iterations : PBKDF2_ITERATIONS;
    const cleBase = await crypto.subtle.importKey('raw', enc.encode(motDePasse), 'PBKDF2', false, ['deriveKey']);
    const cleAes = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      cleBase,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
    const octetsChiffres = base64VersOctets(enveloppe.ciphertext);
    const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, cleAes, octetsChiffres);
    return new TextDecoder().decode(clair);
  }

  async function exporterDonnees() {
    const caseChiffre = $('#opt-export-chiffre');
    if (caseChiffre && caseChiffre.checked) {
      if (!crypto.subtle) {
        toast('Chiffrement indisponible sur ce navigateur (contexte non sécurisé).', true);
        return;
      }
      ouvrirModalDOM('Protéger l’export JSON', [
        creerEl('p', { text: 'Choisis un mot de passe pour chiffrer le fichier (AES-GCM). Conserve-le précieusement : sans lui, la sauvegarde est irrécupérable.' }),
        creerEl('div', { class: 'champ', dataset: { cle: 'mdp1' } },
          creerEl('span', { text: 'Mot de passe (6 caractères minimum)' }),
          creerEl('input', { type: 'password', name: 'mdp1', autocomplete: 'new-password' }),
          creerEl('span', { class: 'erreur', dataset: { erreur: 'mdp1' } })),
        creerEl('div', { class: 'champ', dataset: { cle: 'mdp2' } },
          creerEl('span', { text: 'Confirmer le mot de passe' }),
          creerEl('input', { type: 'password', name: 'mdp2', autocomplete: 'new-password' }),
          creerEl('span', { class: 'erreur', dataset: { erreur: 'mdp2' } }))
      ], async () => {
        const mdp1 = lireValeur(modalForm, 'mdp1');
        const mdp2 = lireValeur(modalForm, 'mdp2');
        const erreurs = {};
        if (mdp1.length < 6) erreurs.mdp1 = 'Choisis au moins 6 caractères.';
        else if (mdp1 !== mdp2) erreurs.mdp2 = 'Les deux mots de passe ne correspondent pas.';
        if (Object.keys(erreurs).length) { afficherErreurs(erreurs); return; }
        const data = await DB.exporterTout();
        const enveloppe = await chiffrerExport(data, mdp1);
        fermerModal();
        telechargerJsonTexte(JSON.stringify(enveloppe, null, 2));
        toast('Export JSON chiffré téléchargé.');
      });
      return;
    }
    const data = await DB.exporterTout();
    telechargerJsonTexte(JSON.stringify(data, null, 2));
    toast('Export JSON téléchargé.');
  }

  function validerImport(json) {
    const errs = [];
    const d = (json && json.data) || {};
    const dateOk = (v) => !v || L.estDateValide(v);
    for (const nom of DB.STORES) {
      if (!Array.isArray(d[nom])) errs.push('section « ' + nom + ' » invalide');
    }
    if (errs.length) return errs;
    for (const p of d.profiles) {
      if (!p || typeof p.id !== 'string' || !p.id.trim() || !p.name || !String(p.name).trim()) errs.push('profil sans nom valide');
      else if (p.birthdate && !dateOk(p.birthdate)) errs.push('date de naissance invalide (profil « ' + p.name + ' »)');
    }
    for (const t of d.treatments) {
      if (!t || typeof t.id !== 'string' || !t.id.trim()) { errs.push('traitement sans identifiant valide'); continue; }
      const v = L.validerTraitement(t);
      if (!v.ok) errs.push('traitement « ' + (t.name || '?') + ' » : ' + Object.values(v.erreurs).join(' '));
    }
    for (const v of d.vaccines) {
      if (!v || typeof v.id !== 'string' || !v.id.trim()) { errs.push('vaccin sans identifiant valide'); continue; }
      const r = L.validerVaccin(v);
      if (!r.ok) errs.push('vaccin « ' + (v.name || '?') + ' » : ' + Object.values(r.erreurs).join(' '));
    }
    for (const c of d.contacts) {
      if (!c || typeof c.id !== 'string' || !c.id.trim()) { errs.push('contact sans identifiant valide'); continue; }
      const r = L.validerContact(c);
      if (!r.ok) errs.push('contact « ' + (c.name || '?') + ' » invalide');
    }
    for (const dose of d.doses) {
      if (!dose || typeof dose.id !== 'string' || !dose.id.trim() || !dateOk(dose.date)) errs.push('prise invalide (' + (dose && dose.id) + ')');
      else if (dose.moment !== undefined && dose.moment !== null && dose.moment !== '' && !L.MOMENTS.includes(dose.moment)) {
        errs.push('moment invalide sur prise (' + dose.id + ')');
      }
    }
    for (const k of d.constantes) {
      if (!k || typeof k.id !== 'string' || !k.id.trim() || !L.estDateValide(k.date) ||
          typeof k.type !== 'string' || !k.type.trim() ||
          typeof k.valeur !== 'string' || !k.valeur.trim()) {
        errs.push('constante invalide (' + (k && k.id) + ')');
      }
    }
    for (const s of d.settings) {
      if (!s || typeof s.id !== 'string' || !s.id.trim()) errs.push('réglage invalide');
    }
    return errs;
  }

  async function importerDepuisTexte(texte, nomFichier) {
    let json;
    try {
      json = JSON.parse(texte);
    } catch (e) {
      toast('Import impossible : le fichier n’est pas un JSON valide.', true);
      return;
    }
    if (json && json.app === 'Omni-MediKit' && json.encrypted === true && typeof json.ciphertext === 'string') {
      if (!crypto.subtle) {
        toast('Déchiffrement indisponible sur ce navigateur (contexte non sécurisé).', true);
        return;
      }
      ouvrirModalDOM('Déchiffrer la sauvegarde', [
        creerEl('p', { text: 'Le fichier « ' + (nomFichier || 'sauvegarde.json') + ' » est chiffré. Saisis son mot de passe pour le restaurer.' }),
        creerEl('div', { class: 'champ', dataset: { cle: 'mdp' } },
          creerEl('span', { text: 'Mot de passe' }),
          creerEl('input', { type: 'password', name: 'mdp', autocomplete: 'current-password' }),
          creerEl('span', { class: 'erreur', dataset: { erreur: 'mdp' } }))
      ], async () => {
        const mdp = lireValeur(modalForm, 'mdp');
        if (!mdp) { afficherErreurs({ mdp: 'Saisis le mot de passe.' }); return; }
        let texteClair;
        try {
          texteClair = await dechiffrerExport(json, mdp);
        } catch (err) {
          afficherErreurs({ mdp: 'Mot de passe incorrect ou fichier endommagé.' });
          return;
        }
        fermerModal();
        await importerDepuisTexte(texteClair, nomFichier);
      });
      return;
    }
    if (!json || json.app !== 'Omni-MediKit' || !json.data) {
      toast('Import impossible : ce n’est pas une exportation Omni-MediKit.', true);
      return;
    }
    const errs = validerImport(json);
    if (errs.length) {
      toast('Import refusé (' + errs.length + ' erreur(s)) : ' + errs.slice(0, 3).join(' | '), true);
      return;
    }
    confirmerSuppression(
      'Importer une sauvegarde',
      [
        'L’import ',
        creerEl('strong', { text: 'remplace toutes les données actuelles' }),
        ' de l’application (' + etat.profiles.length + ' profil(s), ' +
        etat.treatments.length + ' traitement(s), ' + etat.doses.length + ' prise(s), ' + etat.vaccines.length + ' vaccin(s), ' +
        etat.contacts.length + ' contact(s), ' + etat.constantes.length + ' constante(s)) par le contenu de « ' + (nomFichier || 'sauvegarde.json') + ' ». Continuer ?'
      ],
      async () => {
        try {
          await DB.creerSnapshot();
          await DB.importerTout(json);
          await chargerDonnees();
          appliquerTaille(etat.tailleTexte);
          renderTout();
          toast('Import réussi : données restaurées.');
        } catch (e) {
          toast('Import impossible : ' + e.message, true);
        }
      },
      { labelOk: 'Importer', danger: true });
  }

  document.addEventListener('click', async (e) => {
    const cible = e.target.closest('[data-action]');
    if (!cible) return;
    const action = cible.dataset.action;
    const id = cible.dataset.id;
    try {
      if (action === 'imprimer') { window.print(); }
      else if (action === 'pris') await prendreDose(id);
      else if (action === 'basculer-moment') await basculerPriseMoment(id, cible.dataset.moment);
      else if (action === 'annuler-prise') await annulerDernierePrise(id);
      else if (action === 'del-dose') {
        const cibleId = histTraitementId;
        await DB.supprimer('doses', id);
        await chargerDonnees();
        renderTout();
        if (modal.open && cibleId) {
          const tr = etat.treatments.find((x) => x.id === cibleId);
          if (tr) modalHistorique(tr);
          else fermerModal();
        }
        toast('Prise supprimée.');
      }
      else if (action === 'creer-snapshot') {
        await DB.creerSnapshot();
        await renderSnapshots();
        toast('Snapshot créé.');
      }
      else if (action === 'restaurer-snapshot') {
        confirmerSuppression('Restaurer un snapshot',
          'Remplacer les données actuelles par celles de ce snapshot ? Un snapshot de sécurité des données actuelles est d’abord créé.',
          async () => {
            await DB.creerSnapshot();
            await DB.restaurerSnapshot(id);
            await chargerDonnees();
            appliquerTaille(etat.tailleTexte);
            renderTout();
            toast('Snapshot restauré.');
          },
          { labelOk: 'Restaurer', danger: true });
      }
      else if (action === 'del-constante') {
        confirmerSuppression('Supprimer la mesure', 'Supprimer cette mesure ?',
          async () => { await DB.supprimer('constantes', id); await chargerDonnees(); renderTout(); toast('Mesure supprimée.'); });
      }
      else if (action === 'edit-constante') {
        const c = etat.constantes.find((x) => x.id === id);
        if (!c) return;
        modalForm.dataset.id = c.id;
        modalForm.removeAttribute('data-created');
        ouvrirModal('Modifier la mesure', formConstanteHTML(c), enregistrerConstante);
      }
      else if (action === 'hist-traitement') {
        const t = etat.treatments.find((x) => x.id === id);
        if (t) modalHistorique(t);
      }
      else if (action === 'edit-profil') {
        const p = profil(id);
        if (!p) return;
        modalForm.dataset.id = p.id;
        modalForm.dataset.created = p.createdAt || '';
        ouvrirModal('Modifier le profil', formProfilHTML(p), enregistrerProfil);
        apresFormProfil();
      }
      else if (action === 'del-profil') {
        const p = profil(id);
        if (!p) return;
        confirmerSuppression('Supprimer le profil',
          [
            'Supprimer ',
            creerEl('strong', { text: p.name }),
            ' et ',
            creerEl('strong', { text: 'toutes ses données' }),
            ' (traitements, prises, vaccins, contacts) ? Cette action est irréversible — pense à exporter tes données en JSON avant.'
          ],
          async () => {
            await DB.creerSnapshot();
            await DB.supprimerProfilCascade(id);
            await chargerDonnees();
            renderTout();
            toast('Profil supprimé.');
          });
      }
      else if (action === 'edit-traitement') {
        const t = etat.treatments.find((x) => x.id === id);
        if (!t) return;
        modalForm.dataset.id = t.id;
        modalForm.dataset.created = t.createdAt || '';
        ouvrirModal('Modifier le traitement', formTraitementHTML(t), enregistrerTraitement);
        apresFormTraitement();
      }
      else if (action === 'del-traitement') {
        const t = etat.treatments.find((x) => x.id === id);
        if (!t) return;
        confirmerSuppression('Supprimer le traitement',
          ['Supprimer ', creerEl('strong', { text: t.name }), ' et tout son historique de prises ?'],
          async () => {
            await DB.creerSnapshot();
            await DB.supprimerTraitementCascade(id);
            await chargerDonnees();
            renderTout();
            toast('Traitement supprimé.');
          });
      }
      else if (action === 'edit-vaccin') {
        const v = etat.vaccines.find((x) => x.id === id);
        if (!v) return;
        modalForm.dataset.id = v.id;
        modalForm.removeAttribute('data-created');
        ouvrirModal('Modifier le vaccin', formVaccinHTML(v), enregistrerVaccin);
      }
      else if (action === 'del-vaccin') {
        const v = etat.vaccines.find((x) => x.id === id);
        if (!v) return;
        confirmerSuppression('Supprimer le vaccin', ['Supprimer ', creerEl('strong', { text: v.name }), ' ?'],
          async () => { await DB.supprimer('vaccines', id); await chargerDonnees(); renderTout(); toast('Vaccin supprimé.'); });
      }
      else if (action === 'edit-contact') {
        const c = etat.contacts.find((x) => x.id === id);
        if (!c) return;
        modalForm.dataset.id = c.id;
        modalForm.removeAttribute('data-created');
        ouvrirModal('Modifier le contact', formContactHTML(c), enregistrerContact);
      }
      else if (action === 'del-contact') {
        const c = etat.contacts.find((x) => x.id === id);
        if (!c) return;
        confirmerSuppression('Supprimer le contact', ['Supprimer ', creerEl('strong', { text: c.name }), ' ?'],
          async () => { await DB.supprimer('contacts', id); await chargerDonnees(); renderTout(); toast('Contact supprimé.'); });
      }
    } catch (err) {
      console.error(err);
      toast('Erreur : ' + err.message, true);
    }
  });

  modalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (onValider) onValider();
  });
  $('#modal-annuler').addEventListener('click', fermerModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) fermerModal(); });

  $$('.nav button').forEach((b) => b.addEventListener('click', () => showVue(b.dataset.vue)));
  $('#marque').addEventListener('click', (e) => { e.preventDefault(); showVue('accueil'); });

  $('#sel-profil').addEventListener('change', async (e) => {
    etat.profilActif = e.target.value || null;
    await sauvegarderCle('profilActif', etat.profilActif);
    renderAccueil();
  });

  function basculerMode(mode) {
    etat.duo.mode = mode;
    if (mode === 'solo') etat.duo.a = etat.profilActif;
    else {
      if (!etat.duo.a) etat.duo.a = etat.profilActif;
      if (!etat.duo.b) etat.duo.b = etat.profiles.find((p) => p.id !== etat.duo.a) ? etat.profiles.find((p) => p.id !== etat.duo.a).id : etat.duo.a;
    }
    sauvegarderCle('duo', etat.duo).then(renderAccueil);
  }
  $('#mode-solo').addEventListener('click', () => basculerMode('solo'));
  $('#mode-duo').addEventListener('click', () => basculerMode('duo'));

  $('#sel-duo-a').addEventListener('change', async (e) => { etat.duo.a = e.target.value; await sauvegarderCle('duo', etat.duo); renderAccueil(); });
  $('#sel-duo-b').addEventListener('change', async (e) => { etat.duo.b = e.target.value; await sauvegarderCle('duo', etat.duo); renderAccueil(); });

  $('#filtre-traitements').addEventListener('change', (e) => { etat.filtreTraitements = e.target.value; renderTraitements(); });
  $('#filtre-vaccins').addEventListener('change', (e) => { etat.filtreVaccins = e.target.value; renderVaccins(); });
  $('#filtre-contacts').addEventListener('change', (e) => { etat.filtreContacts = e.target.value; renderContacts(); });
  $('#filtre-constantes').addEventListener('change', (e) => { etat.filtreConstantes = e.target.value; renderConstantes(); });

  $('#btn-ajout-profil').addEventListener('click', () => {
    modalForm.removeAttribute('data-id');
    modalForm.removeAttribute('data-created');
    ouvrirModal('Nouveau profil', formProfilHTML({}), enregistrerProfil);
    apresFormProfil();
  });
  $('#btn-ajout-traitement').addEventListener('click', () => {
    if (!etat.profiles.length) { toast('Crée d’abord un profil.', true); showVue('profils'); return; }
    modalForm.removeAttribute('data-id');
    modalForm.removeAttribute('data-created');
    ouvrirModal('Nouveau traitement', formTraitementHTML({ frequency: { type: 'quotidien' } }), enregistrerTraitement);
    apresFormTraitement();
  });
  $('#btn-ajout-vaccin').addEventListener('click', () => {
    if (!etat.profiles.length) { toast('Crée d’abord un profil.', true); showVue('profils'); return; }
    modalForm.removeAttribute('data-id');
    ouvrirModal('Nouveau vaccin', formVaccinHTML({}), enregistrerVaccin);
  });
  $('#btn-ajout-contact').addEventListener('click', () => {
    modalForm.removeAttribute('data-id');
    ouvrirModal('Nouveau contact médical', formContactHTML({}), enregistrerContact);
  });
  $('#btn-ajout-constante').addEventListener('click', () => {
    if (!etat.profiles.length) { toast('Crée d’abord un profil.', true); showVue('profils'); return; }
    modalForm.removeAttribute('data-id');
    ouvrirModal('Nouvelle mesure', formConstanteHTML({}), enregistrerConstante);
  });

  $$('#choix-theme button').forEach((b) => b.addEventListener('click', async () => {
    appliquerTheme(b.dataset.theme);
    await sauvegarderCle('theme', b.dataset.theme);
    toast('Thème « ' + b.textContent.trim() + ' » appliqué.');
  }));

  $$('#choix-taille button').forEach((b) => b.addEventListener('click', async () => {
    appliquerTaille(b.dataset.taille);
    await sauvegarderCle('tailleTexte', b.dataset.taille);
    toast('Taille du texte : ' + b.textContent.trim());
  }));

  $('#btn-pdf').addEventListener('click', () => {
    remplirFicheImpression();
    document.body.classList.add('impression-fiche');
    window.print();
  });
  window.addEventListener('afterprint', () => document.body.classList.remove('impression-fiche'));

  $('#btn-demo').addEventListener('click', () => confirmerSuppression('Données de démonstration',
    'Ajouter un profil de démonstration (Léa : allergie, traitement de crise, traitements, vaccin, contact, constante) ? Un snapshot est d’abord créé.',
    ajouterDonneesDemo, { labelOk: 'Ajouter', danger: false }));
  $('#btn-suppr-demo').addEventListener('click', () => confirmerSuppression('Supprimer les données de démonstration',
    'Supprimer le(s) profil(s) de démonstration et toutes leurs données ? Un snapshot est d’abord créé.',
    supprimerDonneesDemo));

  $('#btn-qr-export').addEventListener('click', () => { ouvrirExportQR().catch((e) => toast('QR impossible : ' + e.message, true)); });
  $('#btn-qr-import').addEventListener('click', () => { ouvrirImportQR().catch((e) => toast('Scan impossible : ' + e.message, true)); });

  $('#verrou-urgence').addEventListener('click', () => { ouvrirUrgenceVerrou().catch(() => {}); });
  $('#urgence-verrou-fermer').addEventListener('click', () => { $('#urgence-verrou').hidden = true; });

  $('#btn-exporter').addEventListener('click', () => { exporterDonnees().catch((e) => toast('Export impossible : ' + e.message, true)); });
  $('#input-import').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) f.text().then((t) => importerDepuisTexte(t, f.name));
    e.target.value = '';
  });

  $('#recherche-traitements').addEventListener('input', (e) => {
    etat.rechercheTraitements = e.target.value.trim().toLowerCase();
    renderTraitements();
  });
  $('#recherche-contacts').addEventListener('input', (e) => {
    etat.rechercheContacts = e.target.value.trim().toLowerCase();
    renderContacts();
  });

  $('#opt-rappels').addEventListener('change', async (e) => {
    etat.rappels = e.target.checked;
    await sauvegarderCle('rappels', etat.rappels);
    if (etat.rappels && 'Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch (err) {}
    }
    renderReglages();
    planifierRappels();
  });

  $('#btn-verrou').addEventListener('click', () => ouvrirModalVerrou(false));
  $('#btn-desactiver-verrou').addEventListener('click', () => ouvrirModalVerrou(true));

  const VERSION_APP = '1.5.0';
  const PBKDF2_ITERATIONS = 210000;
  const DELAI_REVERROUILLAGE_MS = 5 * 60 * 1000;
  let inscriptionSw = null;
  let miseAJourDemandee = false;
  let minuteurRappel = null;
  let promesseVerrou = null;
  let dernierArrierePlan = 0;

  function octetsVersHex(buf) {
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function hexVersOctets(hex) {
    const clean = String(hex || '').trim();
    if (!clean || clean.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(clean)) {
      throw new Error('Donnée hexadécimale invalide.');
    }
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    return out;
  }

  function octetsVersBase64(octets) {
    let bin = '';
    const bloc = 0x8000;
    for (let i = 0; i < octets.length; i += bloc) {
      bin += String.fromCharCode.apply(null, octets.subarray(i, i + bloc));
    }
    return btoa(bin);
  }

  function base64VersOctets(b64) {
    const bin = atob(String(b64 || ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function comparaisonConstante(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  function montrerMiseAJour() {
    const prete = !!(inscriptionSw && inscriptionSw.waiting && navigator.serviceWorker.controller);
    const bandeau = $('#bandeau-mise-a-jour');
    if (bandeau) bandeau.hidden = !prete;
  }

  function surveillerMisesAJour(inscription) {
    inscriptionSw = inscription;
    montrerMiseAJour();
    inscription.addEventListener('updatefound', () => {
      const nouveau = inscription.installing;
      if (!nouveau) return;
      nouveau.addEventListener('statechange', () => {
        if (nouveau.state === 'installed') montrerMiseAJour();
      });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && inscriptionSw) {
        inscriptionSw.update().catch(() => {});
      }
    });
  }

  async function appliquerMiseAJour(bouton) {
    if (!inscriptionSw) { toast('Le mode hors ligne n’est pas disponible sur ce navigateur.', true); return; }
    if (inscriptionSw.waiting) {
      miseAJourDemandee = true;
      if (bouton) { bouton.disabled = true; bouton.textContent = 'Mise à jour…'; }
      inscriptionSw.waiting.postMessage({ type: 'activer' });
      return;
    }
    if (bouton) bouton.disabled = true;
    const info = $('#info-maj');
    if (info) info.textContent = 'Recherche de mises à jour…';
    try {
      await inscriptionSw.update();
      const enCours = inscriptionSw.installing;
      if (enCours) {
        await new Promise((resolve) => {
          let fini = false;
          const terminer = () => { if (!fini) { fini = true; resolve(); } };
          const delai = setTimeout(terminer, 8000);
          enCours.addEventListener('statechange', () => {
            if (enCours.state === 'installed' || enCours.state === 'redundant') {
              clearTimeout(delai);
              terminer();
            }
          });
        });
      } else {
        await new Promise((r) => setTimeout(r, 200));
      }
    } catch (e) {
      if (info) info.textContent = '';
      if (bouton) bouton.disabled = false;
      toast('Hors ligne : impossible de vérifier les mises à jour pour l’instant.', true);
      return;
    }
    if (inscriptionSw.waiting) {
      montrerMiseAJour();
      await appliquerMiseAJour(bouton);
      return;
    }
    if (info) info.textContent = 'Tu utilises déjà la dernière version (v' + VERSION_APP + ').';
    toast('Omni-MediKit est à jour (v' + VERSION_APP + ').');
    if (bouton) bouton.disabled = false;
  }

  $('#btn-mise-a-jour').addEventListener('click', (e) => appliquerMiseAJour(e.currentTarget));
  $('#btn-verifier-maj').addEventListener('click', (e) => appliquerMiseAJour(e.currentTarget));

  async function hashPinLegacy(pin) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('omni-medikit:' + pin));
    return octetsVersHex(buf);
  }

  async function hashPinPBKDF2(pin, saltHex, iterations) {
    const cleBase = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: hexVersOctets(saltHex), iterations, hash: 'SHA-256' },
      cleBase,
      256
    );
    return octetsVersHex(bits);
  }

  async function creerHashPin(pin) {
    const salt = octetsVersHex(crypto.getRandomValues(new Uint8Array(16)));
    const pinHash = await hashPinPBKDF2(pin, salt, PBKDF2_ITERATIONS);
    return { enabled: true, algo: 'PBKDF2-SHA256', salt, iterations: PBKDF2_ITERATIONS, pinHash };
  }

  async function verifierPin(pin, lockObj) {
    if (!lockObj || !lockObj.pinHash) return { ok: false, legacy: false };
    if (lockObj.algo === 'PBKDF2-SHA256' && lockObj.salt && Number.isInteger(lockObj.iterations)) {
      const h = await hashPinPBKDF2(pin, lockObj.salt, lockObj.iterations);
      return { ok: comparaisonConstante(h, lockObj.pinHash), legacy: false };
    }
    const h = await hashPinLegacy(pin);
    return { ok: comparaisonConstante(h, lockObj.pinHash), legacy: true };
  }

  async function gererVerrouillage() {
    if (promesseVerrou) return promesseVerrou;
    const lock = await DB.getSetting('lock', null);
    if (!lock || !lock.enabled) return;
    if (!crypto.subtle) { toast('Verrouillage indisponible sur ce navigateur (contexte non sécurisé).', true); return; }
    const el = $('#verrou');
    el.hidden = false;
    promesseVerrou = new Promise((resolve) => {
      const input = $('#verrou-code');
      const btn = $('#verrou-ok');
      const err = $('#verrou-erreur');
      input.value = '';
      err.textContent = '';
      let echecs = 0;
      let bloqueJusqua = 0;
      let verificationEnCours = false;
      const nettoyer = () => {
        btn.removeEventListener('click', verifier);
        input.removeEventListener('keydown', surTouche);
      };
      const verifier = async () => {
        if (verificationEnCours) return;
        const maintenant = Date.now();
        if (maintenant < bloqueJusqua) {
          const restant = Math.ceil((bloqueJusqua - maintenant) / 1000);
          err.textContent = 'Trop d’essais : attends ' + restant + ' s.';
          return;
        }
        const pin = input.value.trim();
        if (!/^\d{4,6}$/.test(pin)) { err.textContent = 'Code à 4 chiffres minimum.'; return; }
        verificationEnCours = true;
        btn.disabled = true;
        try {
          const res = await verifierPin(pin, lock);
          if (res.ok) {
            if (res.legacy) {
              const migre = await creerHashPin(pin);
              await DB.setSetting('lock', migre);
              etat.lock = migre;
            }
            el.hidden = true;
            input.value = '';
            err.textContent = '';
            nettoyer();
            promesseVerrou = null;
            resolve();
            return;
          }
          echecs += 1;
          if (echecs >= 3) {
            const secondes = Math.min(30, Math.pow(2, echecs - 2));
            bloqueJusqua = Date.now() + secondes * 1000;
            err.textContent = 'Code incorrect. Attends ' + secondes + ' s avant de réessayer.';
          } else {
            err.textContent = 'Code incorrect.';
          }
          input.value = '';
          input.focus();
        } finally {
          verificationEnCours = false;
          btn.disabled = false;
        }
      };
      const surTouche = (e) => { if (e.key === 'Enter') verifier(); };
      btn.addEventListener('click', verifier);
      input.addEventListener('keydown', surTouche);
      input.focus();
    });
    return promesseVerrou;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      dernierArrierePlan = Date.now();
    } else if (document.visibilityState === 'visible') {
      if (etat.lock && etat.lock.enabled && dernierArrierePlan &&
          Date.now() - dernierArrierePlan >= DELAI_REVERROUILLAGE_MS) {
        gererVerrouillage().catch(() => {});
      }
      dernierArrierePlan = 0;
    }
  });

  function ouvrirModalVerrou(desactiver) {
    if (!crypto.subtle) { toast('Verrouillage indisponible sur ce navigateur (contexte non sécurisé).', true); return; }
    const actif = !!(etat.lock && etat.lock.enabled);
    let html;
    if (desactiver && actif) {
      html = '<p>Entre le code actuel pour désactiver le verrouillage.</p>' +
        '<div class="champ" data-cle="pinActuel"><span>Code actuel</span><input type="password" name="pinActuel" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="off"><span class="erreur" data-erreur="pinActuel"></span></div>';
    } else if (actif) {
      html = '<p>Code actuel, puis nouveau code (laisser le nouveau vide pour conserver l’actuel).</p>' +
        '<div class="champ" data-cle="pinActuel"><span>Code actuel</span><input type="password" name="pinActuel" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="off"><span class="erreur" data-erreur="pinActuel"></span></div>' +
        '<div class="champ" data-cle="pin1"><span>Nouveau code (4 à 6 chiffres, facultatif)</span><input type="password" name="pin1" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="off"><span class="erreur" data-erreur="pin1"></span></div>';
    } else {
      html = '<p>Choisis un code à 4 chiffres (jusqu’à 6). Il sera demandé à chaque ouverture de l’application sur cet appareil.</p>' +
        '<div class="champ" data-cle="pin1"><span>Code</span><input type="password" name="pin1" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="off"><span class="erreur" data-erreur="pin1"></span></div>' +
        '<div class="champ" data-cle="pin2"><span>Confirmer le code</span><input type="password" name="pin2" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="off"><span class="erreur" data-erreur="pin2"></span></div>';
    }
    ouvrirModal(
      desactiver && actif ? 'Désactiver le verrouillage' : (actif ? 'Modifier le code de verrouillage' : 'Activer le verrouillage'),
      html,
      async () => {
        const f = modalForm;
        const pinActuel = lireValeur(f, 'pinActuel').trim();
        const pin1 = lireValeur(f, 'pin1').trim();
        const pin2 = lireValeur(f, 'pin2').trim();
        const erreurs = {};
        let verifActuel = { ok: false, legacy: false };
        if (actif) {
          if (!/^\d{4,6}$/.test(pinActuel)) {
            erreurs.pinActuel = 'Code actuel incorrect.';
          } else {
            verifActuel = await verifierPin(pinActuel, etat.lock);
            if (!verifActuel.ok) erreurs.pinActuel = 'Code actuel incorrect.';
          }
        }
        if (desactiver && actif) {
          if (Object.keys(erreurs).length) { afficherErreurs(erreurs); return; }
          etat.lock = { enabled: false };
          await DB.setSetting('lock', etat.lock);
          renderReglages();
          fermerModal();
          toast('Verrouillage désactivé.');
          return;
        }
        if (!actif) {
          if (!/^\d{4,6}$/.test(pin1)) erreurs.pin1 = 'Code à 4 chiffres minimum.';
          else if (pin1 !== pin2) erreurs.pin2 = 'Les deux codes ne correspondent pas.';
        } else if (pin1 && !/^\d{4,6}$/.test(pin1)) {
          erreurs.pin1 = 'Nouveau code à 4 chiffres minimum.';
        }
        if (Object.keys(erreurs).length) { afficherErreurs(erreurs); return; }
        if (pin1) etat.lock = await creerHashPin(pin1);
        else if (verifActuel.legacy) etat.lock = await creerHashPin(pinActuel);
        await DB.setSetting('lock', etat.lock);
        renderReglages();
        fermerModal();
        toast(actif ? 'Code modifié.' : 'Verrouillage activé : un code sera demandé à l’ouverture.');
      });
  }

  const rappelsVaccinsEnvoyes = new Set();
  const rappelsPrisesEnvoyes = new Set();

  function prochaineEcheanceRappel() {
    const today = L.aujourdhui();
    const now = new Date();
    let bestTime = Infinity;
    let bestItems = [];
    for (const t of etat.treatments) {
      if (!t.reminderTime) continue;
      if (!['en-cours', 'bientot-termine', 'a-vie'].includes(L.statutTraitement(t, today))) continue;
      if (!L.estProgrammeLe(t.frequency, today)) continue;
      const prevu = L.dosesPrévuesParJour(t.frequency, today);
      if (prevu <= 0 || dosesAujourdhui(t.id, today).length >= prevu) continue;
      if (rappelsPrisesEnvoyes.has(today + '|' + t.id + '|' + t.reminderTime)) continue;
      const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t.reminderTime);
      if (!m) continue;
      const d = new Date();
      d.setHours(Number(m[1]), Number(m[2]), 0, 0);
      const ts = d.getTime();
      if (d > now) {
        if (ts < bestTime) { bestTime = ts; bestItems = [{ kind: 'prise', t: t, time: t.reminderTime }]; }
        else if (ts === bestTime) { bestItems.push({ kind: 'prise', t: t, time: t.reminderTime }); }
      }
    }
    for (const v of etat.vaccines) {
      if (!v.reminderDate || !L.estDateValide(v.reminderDate)) continue;
      if (rappelsVaccinsEnvoyes.has(v.id)) continue;
      const d = new Date();
      const [y, mo, da] = v.reminderDate.split('-').map(Number);
      d.setFullYear(y, mo - 1, da);
      d.setHours(9, 0, 0, 0);
      let ts = d.getTime();
      if (d <= now) {
        if (v.reminderDate > today) continue;
        ts = now.getTime() + 5000;
      }
      if (ts < bestTime) { bestTime = ts; bestItems = [{ kind: 'vaccin', v: v }]; }
      else if (ts === bestTime) { bestItems.push({ kind: 'vaccin', v: v }); }
    }
    if (!bestItems.length) return null;
    return { date: new Date(bestTime), items: bestItems };
  }

  function planifierRappels() {
    clearTimeout(minuteurRappel);
    minuteurRappel = null;
    if (!etat.rappels) return;
    const next = prochaineEcheanceRappel();
    if (!next) return;
    minuteurRappel = setTimeout(() => {
      const today = L.aujourdhui();
      for (const item of next.items) {
        if (item.kind === 'vaccin') {
          rappelsVaccinsEnvoyes.add(item.v.id);
          const corps = 'Rappel de vaccin : ' + item.v.name + ' — ' + nomProfil(item.v.profileId);
          if ('Notification' in window && Notification.permission === 'granted') {
            try { new Notification('Rappel de vaccin — Omni-MediKit', { body: corps, tag: 'vaccin-' + item.v.id }); } catch (e) {}
          }
          toast(corps);
        } else {
          rappelsPrisesEnvoyes.add(today + '|' + item.t.id + '|' + item.time);
          const prises = dosesAujourdhui(item.t.id, today).length;
          const prevu = L.dosesPrévuesParJour(item.t.frequency, today);
          if (prises < prevu) {
            const corps = item.t.name + (item.t.dosage ? ' (' + item.t.dosage + ')' : '') + ' — ' + nomProfil(item.t.profileId);
            if ('Notification' in window && Notification.permission === 'granted') {
              try { new Notification('Rappel de prise — Omni-MediKit', { body: corps, tag: item.t.id }); } catch (e) {}
            }
            toast('Rappel de prise : ' + corps);
          }
        }
      }
      planifierRappels();
    }, Math.max(1000, next.date.getTime() - Date.now()));
  }

  function remplirFicheImpression() {
    const today = L.aujourdhui();
    const libStatuts = {
      'en-cours': 'En cours',
      'bientot-termine': 'Bientôt terminé',
      'a-vie': 'À vie',
      'a-venir': 'À venir',
      'termine': 'Terminé'
    };
    let html = '<h1>Omni-MediKit — fiche médicale</h1><p>Imprimée le ' + esc(L.formaterDate(today)) + '. Données locales de l’appareil.</p>';
    for (const p of etat.profiles) {
      const age = p.birthdate ? L.ageEnAnnees(p.birthdate, today) : null;
      html += '<h2>' + esc(p.name) + (age !== null ? ' (' + age + ' ans)' : '') + '</h2>';
      if (p.allergies || p.criseAllergique) {
        html += '<div class="alerte-sante">' +
          (p.allergies ? '<p><strong>Allergies :</strong> ' + esc(p.allergies) + '</p>' : '') +
          (p.criseAllergique ? '<p><strong>En cas de crise allergique :</strong> ' + esc(p.criseAllergique) + '</p>' : '') +
          '</div>';
      }
      const ec = p.emergencyContact || {};
      if (ec.phone) html += '<p><strong>Contact d’urgence :</strong> ' + esc(ec.name || '—') + ' — ' + esc(ec.phone) + ' (' + (ec.mode === 'sms' ? 'SMS pré-rédigé' : 'appel direct') + ')</p>';
      const trs = etat.treatments.filter((t) => t.profileId === p.id);
      if (trs.length) {
        html += '<h3>Traitements</h3><table><thead><tr><th>Médicament</th><th>Dosage</th><th>Fréquence</th><th>Début</th><th>Fin</th><th>Statut</th><th>Stock</th></tr></thead><tbody>';
        for (const t of trs) {
          const s = stockRestant(t);
          const codeStatut = L.statutTraitement(t, today);
          html += '<tr><td>' + esc(t.name) + '</td><td>' + esc(t.dosage || '') + '</td><td>' + esc(L.decrireFrequence(t.frequency)) + (t.reminderTime ? ' (rappel ' + esc(t.reminderTime) + ')' : '') + '</td><td>' + esc(L.formaterDateCourte(t.startDate)) + '</td><td>' + (t.lifetime ? 'à vie' : esc(L.formaterDateCourte(t.endDate))) + '</td><td>' + esc(libStatuts[codeStatut] || codeStatut) + '</td><td>' + (s === null ? '—' : s + (t.stockUnite ? ' ' + esc(t.stockUnite) : '')) + '</td></tr>';
        }
        html += '</tbody></table>';
      }
      const vacs = etat.vaccines.filter((v) => v.profileId === p.id);
      if (vacs.length) {
        html += '<h3>Vaccins</h3><table><thead><tr><th>Vaccin</th><th>Dernière injection</th><th>Prochain rappel</th></tr></thead><tbody>' +
          vacs.map((v) => '<tr><td>' + esc(v.name) + '</td><td>' + (v.lastDate ? esc(L.formaterDateCourte(v.lastDate)) : '—') + '</td><td>' + (v.reminderDate ? esc(L.formaterDateCourte(v.reminderDate)) : '—') + '</td></tr>').join('') + '</tbody></table>';
      }
      const consts = etat.constantes
        .filter((c) => c.profileId === p.id)
        .slice()
        .sort((a, b) => (b.date + (b.heure || '')).localeCompare(a.date + (a.heure || '')))
        .slice(0, 10);
      if (consts.length) {
        html += '<h3>Dernières constantes</h3><table><thead><tr><th>Date</th><th>Mesure</th><th>Valeur</th></tr></thead><tbody>' +
          consts.map((c) => '<tr><td>' + esc(L.formaterDateCourte(c.date)) + (c.heure ? ' ' + esc(c.heure) : '') + '</td><td>' + esc(TYPES_CONSTANTES[c.type] || c.type) + '</td><td>' + esc(c.valeur) + '</td></tr>').join('') + '</tbody></table>';
      }
      const contactsPerso = etat.contacts.filter((c) => c.profileId === p.id);
      if (contactsPerso.length) {
        html += '<h3>Contacts médicaux</h3><table><thead><tr><th>Nom</th><th>Spécialité</th><th>Téléphone</th><th>Adresse</th></tr></thead><tbody>' +
          contactsPerso.map((c) => '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.specialty || '') + '</td><td>' + esc(c.phone || '') + '</td><td>' + esc(c.address || '') + '</td></tr>').join('') + '</tbody></table>';
      }
    }
    const globaux = etat.contacts.filter((c) => !c.profileId);
    if (globaux.length) {
      html += '<h2>Contacts médicaux (globaux)</h2><table><thead><tr><th>Nom</th><th>Spécialité</th><th>Téléphone</th><th>Adresse</th></tr></thead><tbody>' +
        globaux.map((c) => '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.specialty || '') + '</td><td>' + esc(c.phone || '') + '</td><td>' + esc(c.address || '') + '</td></tr>').join('') + '</tbody></table>';
    }
    html += '<p class="note-impression">En cas d’urgence vitale : 15 (SAMU), 18 (pompiers), 112 (Europe), 114 (sourds et malentendants). Omni-MediKit est un outil de suivi personnel, pas un dispositif médical.</p>';
    $('#fiche-impression').innerHTML = html;
  }

  async function ajouterDonneesDemo() {
    await DB.creerSnapshot();
    const today = L.aujourdhui();
    await DB.put('profiles', {
      id: 'demo-lea', demo: true, name: 'Léa (démo)', birthdate: '2015-04-02', note: 'Profil de démonstration.',
      allergies: 'Arachides', criseAllergique: 'Adrénaline (auto-injecteur), puis appeler le 15.',
      emergencyContact: { name: 'Maman', phone: '0600000000', mode: 'sms', smsText: 'Urgence : {prenom} fait une crise allergique, adrénaline injectée. Merci d’appeler le 15.' },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    });
    await DB.put('treatments', { id: 'demo-t1', profileId: 'demo-lea', name: 'Doliprane', dosage: '1 comprimé', startDate: today, endDate: L.ajouterJours(today, 5), lifetime: false, frequency: { type: 'fois', foisParJour: 2 }, reminderTime: '08:00', stockInitial: 20, stockUnite: 'comprimés', note: '', createdAt: today });
    await DB.put('treatments', { id: 'demo-t2', profileId: 'demo-lea', name: 'Levothyrox', dosage: '50 µg', startDate: '2025-01-01', endDate: '', lifetime: true, frequency: { type: 'quotidien' }, reminderTime: '08:00', stockInitial: null, stockUnite: '', note: '', createdAt: '2025-01-01' });
    await DB.put('vaccines', { id: 'demo-v1', profileId: 'demo-lea', name: 'ROR', lastDate: '2025-06-01', reminderDate: L.ajouterJours(today, 10), note: '' });
    await DB.put('contacts', { id: 'demo-c1', demo: true, profileId: '', name: 'Dr Martin (démo)', specialty: 'Médecin traitant', phone: '01 23 45 67 89', address: '12 rue de la Santé', note: '' });
    await DB.put('constantes', { id: 'demo-k1', profileId: 'demo-lea', type: 'tension', valeur: '11/7', date: today, heure: '08:30', note: '' });
    await chargerDonnees();
    renderTout();
    toast('Données de démonstration ajoutées (profil « Léa (démo) »).');
  }

  async function supprimerDonneesDemo() {
    await DB.creerSnapshot();
    for (const p of etat.profiles.filter((x) => x.demo)) await DB.supprimerProfilCascade(p.id);
    for (const c of etat.contacts.filter((x) => x.demo || x.id === 'demo-c1')) await DB.supprimer('contacts', c.id);
    await chargerDonnees();
    renderTout();
    toast('Données de démonstration supprimées.');
  }

  async function compresserTexteQR(texte) {
    if (typeof CompressionStream === 'undefined') return texte;
    try {
      const flux = new Blob([texte]).stream().pipeThrough(new CompressionStream('gzip'));
      const buf = await new Response(flux).arrayBuffer();
      const compresse = 'GZ1:' + octetsVersBase64(new Uint8Array(buf));
      return compresse.length < texte.length ? compresse : texte;
    } catch (e) {
      return texte;
    }
  }

  async function decompresserTexteQR(texte) {
    if (!texte.startsWith('GZ1:')) return texte;
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Décompression gzip indisponible sur ce navigateur.');
    }
    const octets = base64VersOctets(texte.slice(4));
    const flux = new Blob([octets]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(flux).text();
  }

  async function ouvrirExportQR() {
    if (typeof QRCode === 'undefined') { toast('Génération de QR indisponible.', true); return; }
    const data = await DB.exporterTout();
    const jsonAscii = JSON.stringify(data).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
    const texte = await compresserTexteQR(jsonAscii);
    const CHUNK = 500;
    const frames = [];
    for (let i = 0; i < texte.length; i += CHUNK) frames.push(texte.slice(i, i + CHUNK));
    const payloads = frames.map((f, i) => JSON.stringify({ app: 'OMK-QR', i: i, n: frames.length, data: f }));
    ouvrirModalDOM('Transfert QR — ' + payloads.length + ' image(s)', [
      creerEl('p', { text: 'Sur l’autre appareil : Omni-MediKit → Réglages → « Recevoir un transfert », puis scanne chaque image.' }),
      creerEl('div', { class: 'qr-zone' },
        creerEl('div', { id: 'qr-cadre' }),
        creerEl('p', { class: 'aide', id: 'qr-compteur' }),
        creerEl('div', { class: 'ligne' },
          creerEl('button', { type: 'button', class: 'petit-bouton', id: 'qr-prec', text: '◀ Précédent' }),
          creerEl('button', { type: 'button', class: 'petit-bouton', id: 'qr-suiv', text: 'Suivant ▶' })))
    ], null);
    $('#modal-valider').hidden = true;
    modal.addEventListener('close', () => { $('#modal-valider').hidden = false; }, { once: true });
    let idx = 0;
    const montrer = () => {
      const cadre = $('#qr-cadre');
      cadre.textContent = '';
      new QRCode(cadre, { text: payloads[idx], width: 280, height: 280, correctLevel: QRCode.CorrectLevel.M });
      $('#qr-compteur').textContent = 'Image ' + (idx + 1) + ' / ' + payloads.length;
    };
    $('#qr-prec').addEventListener('click', () => { idx = (idx - 1 + payloads.length) % payloads.length; montrer(); });
    $('#qr-suiv').addEventListener('click', () => { idx = (idx + 1) % payloads.length; montrer(); });
    montrer();
  }

  async function ouvrirImportQR() {
    if (!('BarcodeDetector' in window)) {
      toast('Scan QR indisponible sur ce navigateur : utilise « Importer un JSON » ou ouvre le fichier .json depuis le gestionnaire de fichiers.', true);
      return;
    }
    ouvrirModalDOM('Recevoir un transfert QR', [
      creerEl('p', { text: 'Autorise la caméra, puis présente chaque image du transfert (dans n’importe quel ordre).' }),
      creerEl('video', { id: 'qr-video', autoplay: true, playsinline: true, muted: true }),
      creerEl('p', { class: 'aide', id: 'qr-etat', text: 'En attente de caméra…' })
    ], null);
    $('#modal-valider').hidden = true;
    let stream = null;
    let timer = null;
    let actif = true;
    const fermer = () => {
      actif = false;
      clearInterval(timer);
      timer = null;
      $('#modal-valider').hidden = false;
      if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    };
    modal.addEventListener('close', fermer, { once: true });
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    } catch (e) {
      const etatEl = $('#qr-etat');
      if (etatEl) etatEl.textContent = 'Caméra indisponible (' + e.message + '). Utilise « Importer un JSON ».';
      return;
    }
    if (!actif) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
      return;
    }
    const video = $('#qr-video');
    video.srcObject = stream;
    const detector = new BarcodeDetector({ formats: ['qr_code'] });
    const morceaux = new Map();
    let total = 0;
    timer = setInterval(async () => {
      if (!actif) return;
      try {
        const codes = await detector.detect(video);
        for (const code of codes) {
          try {
            const p = JSON.parse(code.rawValue);
            if (p && p.app === 'OMK-QR' && Number.isInteger(p.n) && p.n >= 1 &&
                Number.isInteger(p.i) && p.i >= 0 && p.i < p.n && typeof p.data === 'string') {
              if (total && total !== p.n) morceaux.clear();
              morceaux.set(p.i, p.data);
              total = p.n;
              const etatEl = $('#qr-etat');
              if (etatEl) etatEl.textContent = 'Reçu ' + morceaux.size + ' / ' + total + ' image(s)…';
              if (morceaux.size === total) {
                fermer();
                const brut = Array.from({ length: total }, (_, i) => morceaux.get(i) || '').join('');
                fermerModal();
                try {
                  const texte = await decompresserTexteQR(brut);
                  importerDepuisTexte(texte, 'transfert-qr.json');
                } catch (err) {
                  toast('Transfert QR illisible : ' + err.message, true);
                }
                break;
              }
            }
          } catch (e) {}
        }
      } catch (e) {}
    }, 400);
  }

  async function ouvrirUrgenceVerrou() {
    const profiles = (await DB.tout('profiles')).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const treatments = await DB.tout('treatments');
    const articles = profiles.map((p) => {
      const aVie = treatments.filter((t) => t.profileId === p.id && t.lifetime).map((t) => t.name);
      const ec = p.emergencyContact || {};
      let contactP = null;
      if (ec.phone) {
        const smsCorps = (ec.smsText || SMS_DEFAUT).replaceAll('{prenom}', p.name);
        const href = ec.mode === 'sms' ? L.lienSms(ec.phone, smsCorps) : L.lienTel(ec.phone);
        contactP = creerEl('p', null,
          'Contact d’urgence : ',
          creerEl('strong', { text: ec.name || '—' }),
          ' ' + ec.phone + ' ',
          creerEl('a', { class: 'petit-bouton urgence', href, text: ec.mode === 'sms' ? 'Envoyer le SMS' : 'Appeler' }));
      }
      return creerEl('article', { class: 'ligne-carte' },
        creerEl('h3', { text: p.name }),
        p.allergies ? creerEl('p', null, creerEl('span', { class: 'statut danger', text: '⚠ Allergies : ' + p.allergies })) : null,
        p.criseAllergique ? creerEl('p', null, creerEl('strong', { text: 'Crise allergique :' }), ' ', p.criseAllergique) : null,
        aVie.length ? creerEl('p', { text: 'Traitements à vie : ' + aVie.join(', ') }) : null,
        contactP);
    });
    remplacerEnfants(
      $('#urgence-verrou-corps'),
      articles.length ? articles : creerEl('p', { class: 'vide', text: 'Aucun profil.' })
    );
    $('#urgence-verrou').hidden = false;
  }

  async function init() {
    await gererVerrouillage();
    await chargerDonnees();
    appliquerTheme(etat.theme);
    appliquerTaille(etat.tailleTexte);
    const dernierSnapshot = await DB.getSetting('dernierSnapshot', '');
    if (dernierSnapshot !== L.aujourdhui()) {
      await DB.creerSnapshot().catch(() => {});
      await DB.setSetting('dernierSnapshot', L.aujourdhui());
    }
    renderTout();
    const h = (location.hash || '').replace('#', '');
    showVue(VUES.includes(h) ? h : 'accueil');
    window.addEventListener('hashchange', () => {
      const x = (location.hash || '').replace('#', '');
      if (VUES.includes(x)) showVue(x);
    });
    const v = $('#version-app');
    if (v) v.textContent = 'v' + VERSION_APP;
    try {
      const params = new URLSearchParams(location.search);
      const textePartage = (params.get('text') || params.get('title') || params.get('url') || '').trim();
      if (textePartage) {
        history.replaceState(null, '', location.pathname + location.hash);
        if (etat.profiles.length) {
          modalForm.removeAttribute('data-id');
          modalForm.removeAttribute('data-created');
          ouvrirModal('Nouveau traitement', formTraitementHTML({ name: textePartage.slice(0, 120), frequency: { type: 'quotidien' } }), enregistrerTraitement);
          apresFormTraitement();
          toast('Texte reçu : complète le traitement.');
        } else {
          toast('Texte reçu — crée d’abord un profil pour l’utiliser.', true);
        }
      }
    } catch (e) {}
    if ('launchQueue' in window && window.launchQueue && typeof window.launchQueue.setConsumer === 'function') {
      window.launchQueue.setConsumer(async (params) => {
        if (!params || !params.files || !params.files.length) return;
        try {
          const handle = params.files[0];
          const file = await handle.getFile();
          const texte = await file.text();
          importerDepuisTexte(texte, file.name || handle.name || 'import.json');
        } catch (e) {
          toast('Ouverture du fichier impossible : ' + e.message, true);
        }
      });
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (miseAJourDemandee) location.reload();
      });
      navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'fichier-json' && typeof e.data.texte === 'string') {
          importerDepuisTexte(e.data.texte, e.data.name || 'partage.json');
        }
      });
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
        .then((inscription) => {
          surveillerMisesAJour(inscription);
          return navigator.serviceWorker.ready;
        })
        .then((inscription) => {
          if (inscription && inscription.active) inscription.active.postMessage({ type: 'demander-fichier' });
        })
        .catch((err) => console.warn('Service worker non enregistré :', err));
    }
  }

  init().catch((err) => {
    console.error(err);
    toast('Erreur au démarrage : ' + err.message, true);
  });
})();
