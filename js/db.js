/* Omni-MediKit — © 2026 Ferrus Dantioch
   Licence : Creative Commons BY-NC-ND 4.0 (texte complet dans le fichier LICENSE)
   https://creativecommons.org/licenses/by-nc-nd/4.0/ */

(function (root) {
  'use strict';

  const DB_NOM = 'omni-medikit';
  const DB_VERSION = 3;
  const STORES = ['profiles', 'treatments', 'doses', 'vaccines', 'contacts', 'constantes', 'settings'];
  const SNAPSHOT_STORE = 'snapshots';
  const SNAPSHOT_MAX = 5;
  const INDEXES = {
    treatments: [['byProfile', 'profileId']],
    doses: [['byProfile', 'profileId'], ['byTreatment', 'treatmentId'], ['byDate', 'date']],
    vaccines: [['byProfile', 'profileId']],
    contacts: [['byProfile', 'profileId']],
    constantes: [['byProfile', 'profileId'], ['byDate', 'date']]
  };

  let dbPromise = null;

  function ouvrir() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NOM, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        const tx = req.transaction;
        for (const nom of [...STORES, SNAPSHOT_STORE]) {
          const s = db.objectStoreNames.contains(nom) ? tx.objectStore(nom) : db.createObjectStore(nom, { keyPath: 'id' });
          for (const [indexNom, cle] of (INDEXES[nom] || [])) {
            if (!s.indexNames.contains(indexNom)) s.createIndex(indexNom, cle, { unique: false });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { dbPromise = null; reject(req.error); };
      req.onblocked = () => { dbPromise = null; reject(new Error('Base de données bloquée par un autre onglet.')); };
    });
    return dbPromise;
  }

  function store(nom, mode) {
    return ouvrir().then((db) => db.transaction(nom, mode).objectStore(nom));
  }

  function reqVersPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function tout(nom) {
    const s = await store(nom, 'readonly');
    return reqVersPromise(s.getAll());
  }

  async function obtenir(nom, id) {
    const s = await store(nom, 'readonly');
    return reqVersPromise(s.get(id));
  }

  async function put(nom, objet) {
    const s = await store(nom, 'readwrite');
    return reqVersPromise(s.put(objet));
  }

  async function supprimer(nom, id) {
    const s = await store(nom, 'readwrite');
    return reqVersPromise(s.delete(id));
  }

  async function supprimerTout(nom) {
    const s = await store(nom, 'readwrite');
    return reqVersPromise(s.clear());
  }

  async function parIndex(nom, indexNom, valeur) {
    const s = await store(nom, 'readonly');
    if (!s.indexNames.contains(indexNom)) {
      const def = (INDEXES[nom] || []).find(([n]) => n === indexNom);
      if (!def) return [];
      const cle = def[1];
      return (await tout(nom)).filter((x) => x && x[cle] === valeur);
    }
    return reqVersPromise(s.index(indexNom).getAll(valeur));
  }

    async function getSetting(cle, defaut) {
    const s = await store('settings', 'readonly');
    const r = await reqVersPromise(s.get(cle));
    return r ? r.value : defaut;
  }

  async function setSetting(cle, value) {
    const s = await store('settings', 'readwrite');
    return reqVersPromise(s.put({ id: cle, value }));
  }

    async function supprimerProfilCascade(id) {
    await supprimer('profiles', id);
    for (const nom of ['treatments', 'vaccines', 'contacts', 'doses', 'constantes']) {
      for (const o of await parIndex(nom, 'byProfile', id)) await supprimer(nom, o.id);
    }
  }

    async function supprimerTraitementCascade(id) {
    await supprimer('treatments', id);
    for (const d of await parIndex('doses', 'byTreatment', id)) await supprimer('doses', d.id);
  }

  async function exporterTout() {
    const data = {};
    for (const nom of STORES) data[nom] = await tout(nom);
    return {
      app: 'Omni-MediKit',
      format: 1,
      exporteLe: new Date().toISOString(),
      data
    };
  }

  async function creerSnapshot() {
    const data = {};
    for (const nom of STORES) data[nom] = await tout(nom);
    const snap = { id: 'snap-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), date: new Date().toISOString(), data: data };
    await put(SNAPSHOT_STORE, snap);
    const liste = await listerSnapshots();
    for (const s of liste.slice(SNAPSHOT_MAX)) await supprimer(SNAPSHOT_STORE, s.id);
    return snap;
  }

  async function listerSnapshots() {
    const liste = await tout(SNAPSHOT_STORE);
    return liste.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }

  async function remplacerTousLesStores(data, libelle) {
    for (const nom of STORES) {
      if (!Array.isArray(data[nom])) throw new Error(libelle + ' invalide : section « ' + nom + ' » absente.');
      for (const objet of data[nom]) {
        if (!objet || typeof objet !== 'object' || typeof objet.id !== 'string' || !objet.id.trim()) {
          throw new Error(libelle + ' invalide : enregistrement sans identifiant dans « ' + nom + ' ».');
        }
      }
    }
    const db = await ouvrir();
    const tx = db.transaction(STORES, 'readwrite');
    await new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Transaction échouée.'));
      tx.onabort = () => reject(tx.error || new Error('Transaction annulée.'));
      for (const nom of STORES) {
        const s = tx.objectStore(nom);
        s.clear();
        for (const objet of data[nom]) s.put(objet);
      }
    });
  }

  async function restaurerSnapshot(id) {
    const snap = await obtenir(SNAPSHOT_STORE, id);
    if (!snap || !snap.data) throw new Error('Snapshot introuvable.');
    await remplacerTousLesStores(snap.data, 'Snapshot');
  }

  async function importerTout(json) {
    if (!json || json.app !== 'Omni-MediKit' || !json.data) {
      throw new Error('Fichier invalide : ce n\'est pas une exportation Omni-MediKit.');
    }
    await remplacerTousLesStores(json.data, 'Fichier');
  }

  const DB = {
    STORES, ouvrir, tout, obtenir, put, supprimer, supprimerTout, parIndex,
    getSetting, setSetting, supprimerProfilCascade, supprimerTraitementCascade,
    exporterTout, importerTout,
    creerSnapshot, listerSnapshots, restaurerSnapshot
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DB;
  root.DB = DB;
})(typeof window !== 'undefined' ? window : globalThis);
