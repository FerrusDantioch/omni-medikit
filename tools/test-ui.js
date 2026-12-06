#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function Req(result) { this.result = result; }
Object.defineProperty(Req.prototype, 'onsuccess', {
  set(f) { queueMicrotask(() => f({ target: this })); },
  get() { return null; }
});
Object.defineProperty(Req.prototype, 'onerror', {
  set(f) { queueMicrotask(() => f({ target: this, error: new Error('idb') })); },
  get() { return null; }
});

const memoire = {};
function storeData(nom) { return memoire[nom] || (memoire[nom] = new Map()); }
function makeStore(nom) {
  const data = storeData(nom);
  const os = {
    indexNames: { contains: () => false },
    createIndex() {},
    getAll: () => new Req(Array.from(data.values())),
    get: (id) => new Req(data.get(id)),
    put: (o) => { data.set(o.id, o); return new Req(o.id); },
    delete: (id) => { data.delete(id); return new Req(undefined); },
    clear: () => { data.clear(); return new Req(undefined); },
    index: () => ({ getAll: () => new Req([]) })
  };
  return os;
}
const dbStub = {
  objectStoreNames: { contains: () => false },
  createObjectStore: (nom) => { storeData(nom); return makeStore(nom); },
  transaction(noms) {
    const tx = {
      objectStore: (nom) => makeStore(nom),
      set oncomplete(fn) { queueMicrotask(() => fn && fn()); },
      set onerror(_) {},
      set onabort(_) {}
    };
    return tx;
  }
};
globalThis.indexedDB = {
  open: () => {
    const r = new Req(dbStub);
    r.transaction = { objectStore: (nom) => makeStore(nom) };
    queueMicrotask(() => { if (r.onupgradeneeded) r.onupgradeneeded({ target: r }); });
    return r;
  }
};

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
const sections = [...html.matchAll(/<section class="vue" id="(vue-[a-z]+)"/g)].map((m) => m[1]);
const navVues = [...html.matchAll(/<button type="button" data-vue="([a-z]+)"/g)].map((m) => m[1]);

function serialiserNoeud(n) {
  if (n === null || n === undefined) return '';
  if (typeof n === 'string') return n;
  if (typeof n._text === 'string') return n._text;
  const tag = n._tag || 'div';
  if (n._rawHtml) return n._rawHtml;
  const attrs = [];
  if (n.className) attrs.push('class="' + n.className + '"');
  for (const [k, v] of Object.entries(n.attrs || {})) attrs.push(k + '="' + v + '"');
  for (const [k, v] of Object.entries(n.dataset || {})) {
    const attr = 'data-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
    attrs.push(attr + '="' + String(v) + '"');
  }
  const contenu = n.children && n.children.length ? n.children.map(serialiserNoeud).join('') : (n._textContent || '');
  return '<' + tag + (attrs.length ? ' ' + attrs.join(' ') : '') + '>' + contenu + '</' + tag + '>';
}

function makeEl(id, tag) {
  const el = {
    id: id || '',
    _tag: tag || 'div',
    _rawHtml: '',
    _textContent: '',
    _listeners: {},
    value: '', hidden: false, className: '',
    dataset: {}, style: {}, attrs: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    children: [],
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k]; },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(ev, fn) { (this._listeners[ev] || (this._listeners[ev] = [])).push(fn); },
    removeEventListener(ev, fn) {
      if (this._listeners[ev]) this._listeners[ev] = this._listeners[ev].filter((f) => f !== fn);
    },
    _trigger(ev, e) {
      for (const fn of (this._listeners[ev] || [])) fn(e || { target: this, currentTarget: this });
    },
    append(...nodes) {
      for (const n of nodes) {
        if (n !== null && n !== undefined && n !== false) {
          this.children.push(typeof n === 'string' ? { _text: n } : n);
        }
      }
    },
    appendChild(c) { this.children.push(c); return c; },
    remove() {}, focus() {}, click() { this._trigger('click'); },
    closest() { return null; },
    querySelector() { return makeEl(); },
    querySelectorAll() { return []; },
    showModal() {}, close() {},
    elements: {}
  };
  Object.defineProperty(el, 'textContent', {
    get() {
      if (this.children.length) return this.children.map((c) => (typeof c._text === 'string' ? c._text : c.textContent || '')).join('');
      return this._textContent;
    },
    set(v) { this.children = []; this._rawHtml = ''; this._textContent = String(v ?? ''); },
    enumerable: true
  });
  Object.defineProperty(el, 'innerHTML', {
    get() {
      if (this._rawHtml) return this._rawHtml;
      if (this.children.length) return this.children.map(serialiserNoeud).join('');
      return this._textContent;
    },
    set(v) { this.children = []; this._textContent = ''; this._rawHtml = String(v ?? ''); },
    enumerable: true
  });
  return el;
}
const elMap = {};
for (const id of ids) elMap[id] = makeEl(id);
for (const m of html.matchAll(/<\w+[^>]*\bhidden\b[^>]*>/g)) {
  const idm = /id="([^"]+)"/.exec(m[0]);
  if (idm && elMap[idm[1]]) elMap[idm[1]].hidden = true;
}
const themeBtns = ['charte', 'sombre', 'clair'].map((t) => { const b = makeEl(); b.dataset.theme = t; b.textContent = t; return b; });
const navBtns = navVues.map((v) => { const b = makeEl(); b.dataset.vue = v; return b; });
const sectionEls = sections.map((id) => elMap[id] || (elMap[id] = makeEl(id)));

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.print = () => {};
Object.defineProperty(globalThis, 'location', {
  value: { hash: '', search: '', pathname: '/', reload() {} },
  configurable: true
});
globalThis.history = { replaceState() {} };
globalThis.document = {
  documentElement: { dataset: {}, setAttribute() {} },
  body: makeEl('body'),
  addEventListener() {},
  createElement: (tag) => makeEl('', tag || 'div'),
  createElementNS: (_ns, tag) => makeEl('', tag || 'svg'),
  createTextNode: (t) => ({ _text: String(t ?? '') }),
  querySelector(sel) {
    if (sel.startsWith('#')) return elMap[sel.slice(1)] || (elMap[sel.slice(1)] = makeEl(sel.slice(1)));
    return makeEl();
  },
  querySelectorAll(sel) {
    if (sel === '.vue') return sectionEls;
    if (sel === '.nav button') return navBtns;
    if (sel === '#choix-theme button') return themeBtns;
    return [];
  }
};
globalThis.localStorage = { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); } };
const swWorkerStub = { postMessage() {} };
const swRegStub = {
  active: swWorkerStub,
  addEventListener() {}, update: () => Promise.resolve(), waiting: null, installing: null
};
Object.defineProperty(globalThis, 'navigator', {
  value: {
    serviceWorker: {
      controller: null,
      addEventListener() {},
      ready: Promise.resolve(swRegStub),
      register: () => Promise.resolve(swRegStub)
    }
  },
  configurable: true
});
globalThis.scrollTo = () => {};
window.scrollTo = () => {};

require(path.join(ROOT, 'js/logique.js'));
const DB = require(path.join(ROOT, 'js/db.js'));

(async () => {
  await DB.put('profiles', { id: 'p1', name: 'Léa', birthdate: '2015-04-02', note: '', allergies: 'Arachides', criseAllergique: 'Adrénaline auto-injecteur, puis appeler le 15.', emergencyContact: { name: 'Maman', phone: '06 12 34 56 78', mode: 'sms', smsText: 'Urgence {prenom} !' }, createdAt: '2026-01-01T00:00:00.000Z' });
  await DB.put('profiles', { id: 'p2', name: 'Marc', birthdate: '', note: '', emergencyContact: { name: 'Épouse', phone: '0698765432', mode: 'appel', smsText: '' }, createdAt: '2026-01-01T00:00:00.000Z' });
  const today = globalThis.Logique.aujourdhui();
  await DB.put('treatments', { id: 't1', profileId: 'p1', name: 'Doliprane', dosage: '1 comprimé', startDate: today, endDate: globalThis.Logique.ajouterJours(today, 5), lifetime: false, frequency: { type: 'fois', foisParJour: 2 }, reminderTime: '08:00', stockInitial: 20, stockUnite: 'comprimés', note: '', createdAt: today });
  await DB.put('treatments', { id: 't2', profileId: 'p1', name: 'Levothyrox', dosage: '50 µg', startDate: '2025-01-01', endDate: '', lifetime: true, frequency: { type: 'quotidien' }, note: '', createdAt: '2025-01-01' });
  await DB.put('treatments', { id: 't3', profileId: 'p2', name: 'Ventoline', dosage: '', startDate: today, endDate: globalThis.Logique.ajouterJours(today, 20), lifetime: false, frequency: { type: 'jours', jours: [((globalThis.Logique.jourSemaine(today)) % 7) + 1] }, note: '', createdAt: today });
  await DB.put('treatments', { id: 't4', profileId: 'p1', name: 'Amoxicilline', dosage: '500 mg', startDate: today, endDate: globalThis.Logique.ajouterJours(today, 6), lifetime: false, frequency: { type: 'quotidien', moments: ['matin', 'midi', 'soir'] }, stockInitial: 10, stockUnite: 'gélules', note: '', createdAt: today });
  await DB.put('treatments', { id: 't5', profileId: 'p2', name: 'Vitamine D', dosage: '1 goutte', startDate: today, endDate: globalThis.Logique.ajouterJours(today, 10), lifetime: false, frequency: { type: 'quotidien', moments: ['matin', 'soir'] }, note: '', createdAt: today });
  await DB.put('doses', { id: 'd1', treatmentId: 't1', profileId: 'p1', date: today, time: '08:00', takenAt: new Date().toISOString(), note: '' });
  await DB.put('doses', { id: 'd2', treatmentId: 't4', profileId: 'p1', date: today, time: '08:15', takenAt: new Date().toISOString(), moment: 'matin', note: '' });
  await DB.put('doses', { id: 'd3', treatmentId: 't5', profileId: 'p2', date: today, time: '07:00', takenAt: new Date().toISOString(), note: '' });
  await DB.put('doses', { id: 'd4', treatmentId: 't5', profileId: 'p2', date: today, time: '07:30', takenAt: new Date().toISOString(), note: '' });
  await DB.put('doses', { id: 'd5', treatmentId: 't5', profileId: 'p2', date: today, time: '07:45', takenAt: new Date().toISOString(), note: '' });
  await DB.put('vaccines', { id: 'v1', profileId: 'p1', name: 'ROR', lastDate: '2025-06-01', reminderDate: globalThis.Logique.ajouterJours(today, 10), note: '' });
  await DB.put('contacts', { id: 'c1', profileId: '', name: 'Dr Martin', specialty: 'Médecin traitant', phone: '01 23 45 67 89', address: '12 rue de la Santé', note: '' });
  await DB.put('contacts', { id: 'c2', profileId: 'p1', name: 'Dr Petit', specialty: 'Pédiatre', phone: '0611223344', address: '', note: '' });
  await DB.put('constantes', { id: 'k1', profileId: 'p1', type: 'tension', valeur: '11/7', date: globalThis.Logique.ajouterJours(today, -1), heure: '08:30', note: '' });
  await DB.put('constantes', { id: 'k3', profileId: 'p1', type: 'tension', valeur: '12/8', date: today, heure: '08:30', note: '' });
  await DB.put('constantes', { id: 'k2', profileId: 'p1', type: 'poids', valeur: '42', date: today, heure: '09:00', note: '' });
  await DB.setSetting('theme', 'charte');
  await DB.setSetting('profilActif', 'p1');
  await DB.setSetting('duo', { mode: 'duo', a: 'p1', b: 'p2' });

  require(path.join(ROOT, 'js/app.js'));
  await new Promise((r) => setTimeout(r, 300));

  const $ = (id) => elMap[id];
  let echecs = 0;
  const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { echecs++; console.error('  ✗ ' + m); } };

  ok(document.documentElement.dataset.theme === 'charte', 'thème appliqué: ' + document.documentElement.dataset.theme);
  ok($('date-du-jour').textContent.length > 5, 'date du jour affichée: "' + $('date-du-jour').textContent + '"');
  const duo = $('panels-duo').innerHTML;
  ok(duo.includes('Léa') && duo.includes('Marc'), 'mode duo: deux panneaux rendus');
  ok(duo.includes('Doliprane') && duo.includes('Levothyrox'), 'traitements de Léa rendus');
  ok(duo.includes('Ventoline') && !duo.includes('0/0'), 'traitement non programmé ce jour sans bouton 0/0');
  ok(duo.includes('Pris ✓'), 'bouton Pris présent');
  ok(duo.includes('1/2'), 'compteur de prises 1/2 affiché');
  ok(duo.includes('Amoxicilline') && duo.includes('Tous les jours — Matin, Midi, Soir'), 'traitement avec moments rendu avec description complète');
  ok(duo.includes('data-action="basculer-moment"') && duo.includes('data-moment="matin" aria-pressed="true"') && duo.includes('✓ Matin'), 'bouton créneau Matin pris avec aria-pressed="true"');
  ok(duo.includes('data-moment="midi" aria-pressed="false"') && duo.includes('data-moment="soir" aria-pressed="false"'), 'boutons créneaux Midi et Soir non pris avec aria-pressed="false"');
  ok(duo.includes('1/3'), 'compteur de prises par créneaux 1/3 affiché');
  ok(duo.includes('stock : <strong>9 gélules'), 'stock décompté avec prise par moment (10 - 1 = 9)');
  ok(duo.includes('Vitamine D') && duo.includes('✓ 2/2 pris') && !duo.includes('3/2'), 'migration doses sans moment bornée à 2/2 (jamais 3/2)');
  ok(duo.includes('ROR'), 'rappel vaccin affiché dans le panneau');
  ok(duo.includes('sms:0612345678'), 'lien SMS du contact d’urgence (Léa)');
  ok($('liste-profils').innerHTML.includes('Allergies') && $('liste-profils').innerHTML.includes('Arachides') && $('liste-profils').innerHTML.includes('Crise allergique'), 'page profils: allergies + crise affichées');
  ok($('liste-traitements').innerHTML.includes('Historique des prises'), 'page traitements: bouton historique');
  ok($('liste-traitements').innerHTML.includes('À vie'), 'statut À vie rendu');
  ok($('liste-vaccins').innerHTML.includes('ROR'), 'page vaccins: ROR listé');
  ok($('liste-contacts').innerHTML.includes('Dr Martin') && $('liste-contacts').innerHTML.includes('tel:0123456789'), 'contacts: globaux listés avec tel:');
  const urg = $('liste-urgences').innerHTML;
  for (const n of ['tel:15', 'tel:17', 'tel:18', 'tel:112', 'tel:114', 'sms:114']) ok(urg.includes(n), 'urgence ' + n + ' présente');
  ok($('contacts-urgence').innerHTML.includes('Appeler') || $('contacts-urgence').innerHTML.includes('SMS'), 'contacts d’urgence par personne rendus');
  ok($('info-donnees').textContent.includes('2 profil(s)') && $('info-donnees').textContent.includes('constante(s)'), 'compteurs réglages (dont constantes): ' + $('info-donnees').textContent);
  ok($('panels').hidden === true && $('panels-duo').hidden === false, 'bascule solo/duo cohérente');
  ok(sectionEls.find((s) => s.id === 'vue-accueil').hidden === false, 'vue accueil visible');
  ok($('toast') !== undefined, 'toast présent');
  ok($('bandeau-mise-a-jour').hidden === true, 'bandeau mise à jour caché sans nouvelle version');
  ok($('version-app').textContent === 'v1.5.0', 'version affichée: ' + $('version-app').textContent);
  ok(duo.includes('Allergies') && duo.includes('Arachides') && duo.includes('crise allergique'), 'alerte allergies + crise affichée dans le panneau');
  ok(duo.includes('stock : <strong>19'), 'stock décompté (20 - 1 prise = 19): ' + (duo.match(/stock : <strong>\d+/) || ['?'])[0]);
  ok(duo.includes('Observance sur 7 jours'), 'observance 7 j affichée');
  ok($('liste-constantes').innerHTML.includes('Tension') && $('liste-constantes').innerHTML.includes('11/7'), 'onglet Constantes rendu (tension 11/7)');
  $('filtre-constantes').value = 'p1';
  $('filtre-constantes')._trigger('change');
  ok($('liste-constantes').innerHTML.includes('<svg class="graphique"') && $('liste-constantes').innerHTML.includes('polyline'), 'graphique SVG des constantes rendu pour un profil avec >= 2 mesures');
  ok($('liste-snapshots').innerHTML.includes('Restaurer'), 'snapshot auto créé au démarrage et listé');
  ok(html.includes('data-vue="constantes"') && html.includes('id="fiche-impression"'), 'onglet Constantes + fiche d’impression présents');
  ok(html.includes('verrou-urgence') && html.includes('urgence-verrou-corps'), 'accès urgence sans code sur l’écran de verrouillage');
  ok(html.includes('btn-qr-export') && html.includes('btn-qr-import') && html.includes('btn-demo') && html.includes('btn-pdf') && html.includes('choix-taille'), 'boutons QR, démo, PDF, taille de texte présents');
  ok(fs.readFileSync(path.join(ROOT, 'js/vendor/qrcode.min.js'), 'utf8').length > 10000, 'librairie QR embarquée');
  ok($('verrou').hidden === true, 'écran de verrouillage masqué (verrouillage inactif)');
  ok(html.includes('id="recherche-traitements"') && html.includes('id="recherche-contacts"'), 'champs de recherche présents');
  ok(html.includes('id="opt-rappels"') && html.includes('id="btn-verrou"'), 'blocs Rappels et Verrouillage présents');
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  ok(man.version === '1.5.0' && man.id === '/omni-medikit/' && Array.isArray(man.shortcuts) && man.shortcuts.length === 2, 'manifest v1.5.0 + id + 2 raccourcis');
  ok(Array.isArray(man.file_handlers) && man.share_target, 'file_handlers + share_target présents');
  ok(man.icons.some((i) => i.sizes === '384x384'), 'icône 384 présente');
  ok(man.icons.some((i) => i.src === 'icons/icon-maskable-192.png' && i.sizes === '192x192' && i.purpose === 'maskable'), 'icône maskable 192 présente dans manifest');
  ok(fs.existsSync(path.join(ROOT, 'icons/icon-maskable-192.png')) && fs.existsSync(path.join(ROOT, 'icons/apple-touch-icon.png')), 'fichiers icônes maskable-192 et apple-touch-icon présents');
  ok(html.includes('href="icons/apple-touch-icon.png"'), 'apple-touch-icon.png référencée dans index.html');
  const sw = fs.readFileSync(path.join(ROOT, 'js/../sw.js'), 'utf8');
  ok(sw.includes('notificationclick') && sw.includes('launchQueue') && sw.includes('demander-fichier'), 'sw.js : notifications + import fichier (launchQueue)');
  ok(!html.includes('fonts.googleapis.com') && !html.includes('fonts.gstatic.com'), 'zéro Google Fonts dans index.html');
  ok(!sw.includes('fonts.googleapis.com') && !sw.includes('fonts.gstatic.com'), 'zéro Google Fonts dans sw.js');
  ok(html.includes('http-equiv="Content-Security-Policy"') && html.includes("img-src 'self' data:"), 'CSP stricte présente avec img-src self data:');
  ok(html.includes('src="js/theme-init.js"') && fs.existsSync(path.join(ROOT, 'js/theme-init.js')), 'js/theme-init.js externalisé et présent');
  ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'zéro script inline dans index.html');
  ok(!/\sstyle\s*=/i.test(html), 'zéro attribut style= dans index.html');
  const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  ok(!/\sstyle\s*=/i.test(appJs), 'zéro attribut style= dans js/app.js');
  ok(appJs.includes('id="bloc-moments"') && appJs.includes('name="moment-') && appJs.includes('basculer-moment'), 'formulaire et suivi par créneaux présents dans js/app.js');
  ok(appJs.includes('PBKDF2-SHA256') && appJs.includes('AES-GCM') && appJs.includes('GZ1:') && appJs.includes('creerGraphiqueConstante'), 'js/app.js v1.5.0 : PBKDF2, AES-GCM, QR gzip, graphiques SVG');
  ok(html.includes('id="opt-export-chiffre"'), 'case export JSON chiffré présente dans index.html');
  for (const f of ['fonts/oxanium.woff2', 'fonts/literata.woff2', 'fonts/jetbrains-mono.woff2', 'fonts/POLICES-OFL.txt']) {
    ok(fs.existsSync(path.join(ROOT, f)), 'police locale présente : ' + f);
  }
  const css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  for (const f of ['index.html', 'css/style.css', 'sw.js', 'js/theme-init.js', 'js/logique.js', 'js/db.js', 'js/app.js']) {
    const contenu = fs.readFileSync(path.join(ROOT, f), 'utf8');
    ok(contenu.includes('BY-NC-ND 4.0') && contenu.includes('Ferrus Dantioch'), 'en-tête CC BY-NC-ND 4.0 présent dans ' + f);
  }
  ok(css.includes('@font-face') && css.includes('../fonts/oxanium.woff2'), 'polices locales @font-face déclarées dans css/style.css');
  const exportTest = await DB.exporterTout();
  const t4Exp = exportTest.data.treatments.find((x) => x.id === 't4');
  const d2Exp = exportTest.data.doses.find((x) => x.id === 'd2');
  ok(Array.isArray(t4Exp.frequency.moments) && t4Exp.frequency.moments.join(',') === 'matin,midi,soir' && d2Exp.moment === 'matin', 'export JSON préserve frequency.moments et dose.moment');
  await DB.importerTout(JSON.parse(JSON.stringify(exportTest)));
  const t4Reimp = await DB.obtenir('treatments', 't4');
  const d2Reimp = await DB.obtenir('doses', 'd2');
  ok(t4Reimp.frequency.moments.join(',') === 'matin,midi,soir' && d2Reimp.moment === 'matin', 'import JSON préserve frequency.moments et dose.moment');
  ok(/<h1\b[^>]*>/.test(html), 'balise <h1> structurante présente');
  const texteVisible = html.replace(/<[^>]+>/g, ' ');
  ok(!/\b(?<!rendez-)vous\b|\bvotre\b|\bvos\b|\b(ouvrez|entrez|gérez|configurez|choisissez|exportez|réimportez|activez|protégez|touchez|appelez)\b/i.test(texteVisible), 'tutoiement respecté dans index.html');
  ok(html.includes('CC BY-NC-ND 4.0') && html.includes('Ferrus Dantioch') && html.includes('omni-systeme.choking513@passmail.net'), 'mentions licence CC BY-NC-ND 4.0, Ferrus Dantioch et contact présentes');
  ok(sw.includes("VERSION = '1.5.0'") && sw.includes('caches.open(CACHE)') && sw.includes('503') && sw.includes('self.registration.scope') && sw.includes('fonts/oxanium.woff2') && sw.includes('js/theme-init.js') && sw.includes('icons/icon-maskable-192.png') && sw.includes('icons/apple-touch-icon.png'), 'sw.js v1.5.0 durci (caches.open, scope, polices, 503, assets complets)');
  const mauvaisImport = JSON.parse(JSON.stringify(exportTest));
  mauvaisImport.data.profiles.push({ id: '', name: 'Invalide' });
  let importRejete = false;
  try { await DB.importerTout(mauvaisImport); } catch (e) { importRejete = true; }
  const profilsApresEchec = await DB.tout('profiles');
  ok(importRejete && profilsApresEchec.length === 2, 'DB.importerTout invalide rejette sans vider les données existantes');
  const db = fs.readFileSync(path.join(ROOT, 'js/db.js'), 'utf8');
  ok(db.includes('DB_VERSION = 3') && db.includes('byTreatment') && db.includes('SNAPSHOT_STORE'), 'db.js v3 : index + snapshots');
  ok(html.includes('btn-mise-a-jour') && html.includes('btn-verifier-maj'), 'boutons « Mettre à jour » présents (bandeau + réglages)');
  const posAccueil = html.indexOf('id="vue-accueil"');
  const posBandeau = html.indexOf('id="bandeau-mise-a-jour"');
  const posFinAccueil = html.indexOf('id="vue-traitements"');
  ok(posAccueil !== -1 && posBandeau > posAccueil && posBandeau < posFinAccueil, 'bandeau « Mettre à jour » placé dans la vue Accueil uniquement');

  if (echecs) { console.error('\n' + echecs + ' échec(s)'); process.exit(1); }
  console.log('\nTest UI (rendu complet avec données) : tous les contrôles passent.');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
