/* «Portami lì»: pezzo comune a tutti gli atlanti (Metodo Atlanti, seconda fase, 23/12/2026; dotazione punto 18).
   Riunisce il meglio di Archeologico, Vino e Immersioni:
   - un bottone grande che apre le indicazioni stradali nell'app delle mappe del telefono:
     Mappe Apple su iPhone, iPad e Mac, Google Maps sugli altri (su Android si apre l'app);
   - accanto, «Con i mezzi pubblici» (treno, bus, metro) nella stessa app (24/12/2026, punto 38);
   - sotto, «Apri questo posto in»: Google Maps, Mappe Apple, Waze, OpenStreetMap (semplici link, nessuna affiliazione);
   - se il punto è approssimato (un'area, un luogo storico incerto) lo dice, così nessuno parte alla cieca;
   - niente bottone se le coordinate mancano o non hanno senso, o se il punto è solo il centro di un paese o di una regione (soloZona).
   Come si usa: Portami.blocco({ lat, lon, nome, approssimato, soloZona }, tr) restituisce l'HTML da mettere nella scheda.
   Le funzioni pure si provano con prove/prova_portami.mjs. */
var Portami = (function () {
  'use strict';
  function sicuro(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  /* coordinate vere: numeri, dentro il mondo, e non il punto 0,0 (di solito è un dato mancante) */
  function valido(p) {
    var lat = Number(p && p.lat), lon = Number(p && p.lon);
    return p != null && p.lat !== '' && p.lon !== '' && p.lat != null && p.lon != null && isFinite(lat) && isFinite(lon) &&
      Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
  }
  /* «apple» su iPhone, iPad (anche quelli che si presentano come Mac) e Mac; «altro» altrove */
  function sistema(nav) {
    nav = nav || (typeof navigator !== 'undefined' ? navigator : {});
    var ua = String(nav.userAgent || '') + ' ' + String(nav.platform || '');
    if (/Android|Windows|CrOS|Linux/.test(String(nav.userAgent || ''))) return 'altro';   // se il telefono dice Android, vince su tutto il resto
    return /iPhone|iPad|iPod|Macintosh|MacIntel|Mac OS X/.test(ua) ? 'apple' : 'altro';
  }
  /* tutti gli indirizzi per un punto; 5 decimali = circa un metro */
  function indirizzi(p) {
    if (!valido(p)) return null;
    var lat = Number(p.lat).toFixed(5), lon = Number(p.lon).toFixed(5), ll = lat + ',' + lon, q = encodeURIComponent(p.nome || '');
    return {
      apple: 'https://maps.apple.com/?daddr=' + ll + (q ? '&q=' + q : '') + '&dirflg=d',
      google: 'https://www.google.com/maps/dir/?api=1&destination=' + ll,
      waze: 'https://waze.com/ul?ll=' + ll + '&navigate=yes',
      /* trasporti pubblici (dotazione punto 38): Google con travelmode=transit, Apple con dirflg=r */
      mezzi: { google: 'https://www.google.com/maps/dir/?api=1&destination=' + ll + '&travelmode=transit',
        apple: 'https://maps.apple.com/?daddr=' + ll + (q ? '&q=' + q : '') + '&dirflg=r' },
      osm: 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lon + '#map=15/' + lat + '/' + lon,
      vedi: { 'Google Maps': 'https://www.google.com/maps/search/?api=1&query=' + ll, 'Mappe Apple': 'https://maps.apple.com/?ll=' + ll + (q ? '&q=' + q : '') }
    };
  }
  /* l'indirizzo del bottone grande, secondo l'apparecchio */
  function strada(p, nav) {
    var i = indirizzi(p);
    return i ? (sistema(nav) === 'apple' ? i.apple : i.google) : '';
  }
  /* il blocco da mettere nella scheda; tr traduce i testi (sono in lingue.js) */
  /* in francese prima dei due punti va uno spazio (Archeologico, 26/12/2026) */
  function duePunti() { return typeof document !== 'undefined' && /^fr/i.test((document.documentElement || {}).lang || '') ? '\u00a0: ' : ': '; }
  function blocco(p, tr, nav) {
    tr = tr || function (s) { return s; };
    var i = p && p.soloZona ? null : indirizzi(p);   // il centro di un paese porterebbe in mezzo al nulla
    if (!i) return '';
    var principale = sistema(nav) === 'apple' ? i.apple : i.google;
    var app = sistema(nav) === 'apple' ? tr('Mappe Apple') : 'Google Maps';   // i nomi propri restano, «Mappe Apple» si traduce
    var altri = [['Google Maps', i.vedi['Google Maps']], [tr('Mappe Apple'), i.vedi['Mappe Apple']], ['Waze', i.waze], ['OpenStreetMap', i.osm]];
    return '<div class="portami">' +
      '<a class="bottone portami-va" href="' + sicuro(principale) + '" target="_blank" rel="noopener noreferrer" title="' +
        sicuro(tr('Apre le indicazioni stradali in {app}').replace('{app}', app)) + '"><span aria-hidden="true">🧭</span> ' + sicuro(tr('Portami lì')) + '</a>' +
      ' <a class="bottone portami-mezzi" href="' + sicuro(sistema(nav) === 'apple' ? i.mezzi.apple : i.mezzi.google) + '" target="_blank" rel="noopener noreferrer" title="' +
        sicuro(tr('Indicazioni con i mezzi pubblici in {app}').replace('{app}', app)) + '"><span aria-hidden="true">🚆</span> ' + sicuro(tr('Con i mezzi pubblici')) + '</a>' +
      (p.approssimato ? '<p class="nota portami-nota">' + sicuro(tr('Il punto sulla mappa è approssimativo: controlla prima di partire.')) + '</p>' : '') +
      '<p class="nota portami-altre">' + sicuro(tr('Apri questo posto in')) + duePunti() + altri.map(function (x) {
        return '<a href="' + sicuro(x[1]) + '" target="_blank" rel="noopener noreferrer">' + sicuro(x[0]) + '</a>';
      }).join(' · ') + '</p></div>';
  }
  return { valido: valido, sistema: sistema, indirizzi: indirizzi, strada: strada, blocco: blocco };
})();
if (typeof module !== 'undefined') module.exports = Portami;
