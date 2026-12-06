/* Omni-MediKit — © 2026 Ferrus Dantioch
   Licence : Creative Commons BY-NC-ND 4.0 (texte complet dans le fichier LICENSE)
   https://creativecommons.org/licenses/by-nc-nd/4.0/ */

(function () {
  'use strict';
  try {
    var t = localStorage.getItem('omni-medikit-theme');
    if (t) document.documentElement.dataset.theme = t;
    var z = localStorage.getItem('omni-medikit-taille');
    if (z) document.documentElement.dataset.taille = z;
  } catch (e) {}
})();
