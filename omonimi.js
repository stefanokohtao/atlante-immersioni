/* «Anelli sugli omonimi»: pezzo comune a tutti gli atlanti (Metodo Atlanti, quarta fase, 24/12/2026; dotazione punto 12, dall'Archeologico).
   Quando dalla ricerca si sceglie un luogo, gli ALTRI luoghi dell'atlante con lo stesso nome (in qualunque lingua, senza badare
   a maiuscole, accenti e articoli tipo «San/Santa» lasciati uguali) ricevono un anello dorato sulla mappa, così non ci si confonde
   (le tre «Santa Maria», i due «Castello»). Il luogo scelto ha già il suo segno (puntina o cerchio «scelto»).
   Come si usa: Omonimi.mostra(mappa, Omonimi.trova(voci, scelto, nomi, idDi)) dopo la scelta; Omonimi.togli(mappa) quando si chiude.
   nomi(voce) → elenco dei nomi della voce (tutte le lingue); idDi(voce) → id (di base voce.id). Al massimo 200 anelli.
   Le funzioni pure si provano con prove/prova_omonimi.mjs. */
var Omonimi = (function () {
  'use strict';
  var MASSIMO = 200;
  function pulito(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[’'`´"«»“”()\[\],.;:!?¿¡\-–—_/]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function valido(v) {
    var lat = Number(v && v.lat), lon = Number(v && v.lon);
    return v && v.lat != null && v.lon != null && isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
  }
  function trova(voci, scelto, nomi, idDi) {
    if (!Array.isArray(voci) || !scelto || typeof nomi !== 'function') return [];
    idDi = idDi || function (v) { return v.id; };
    var cerca = {}, quanti = 0, mio = idDi(scelto);
    (nomi(scelto) || []).forEach(function (n) { var p = pulito(n); if (p.length >= 3) { cerca[p] = 1; quanti++; } });
    if (!quanti) return [];
    var r = [];
    for (var i = 0; i < voci.length && r.length < MASSIMO; i++) {
      var v = voci[i];
      if (!v || idDi(v) === mio || !valido(v)) continue;
      var ns = nomi(v) || [];
      for (var k = 0; k < ns.length; k++) if (cerca[pulito(ns[k])]) { r.push(v); break; }
    }
    return r;
  }
  function geojson(lista) {
    return { type: 'FeatureCollection', features: (lista || []).filter(valido).slice(0, MASSIMO).map(function (v) {
      return { type: 'Feature', geometry: { type: 'Point', coordinates: [Number(v.lon), Number(v.lat)] }, properties: {} };
    }) };
  }
  /* crea fonte e strati una volta sola (sotto il segno «scelto» se c'è), poi aggiorna i dati */
  function mostra(mappa, lista, colore) {
    if (!mappa || !mappa.getStyle) return false;
    try {
      if (!mappa.getSource('omonimi')) mappa.addSource('omonimi', { type: 'geojson', data: geojson([]) });
      var sotto = mappa.getLayer('scelto') ? 'scelto' : undefined;
      if (!mappa.getLayer('omonimi-alone')) mappa.addLayer({ id: 'omonimi-alone', type: 'circle', source: 'omonimi',
        paint: { 'circle-radius': 15, 'circle-color': 'rgba(255, 209, 102, .3)', 'circle-stroke-color': colore || '#ffd166', 'circle-stroke-width': 2.5 } }, sotto);
      if (!mappa.getLayer('omonimi')) mappa.addLayer({ id: 'omonimi', type: 'circle', source: 'omonimi',
        paint: { 'circle-radius': 8.5, 'circle-color': 'rgba(0, 0, 0, 0)', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } }, sotto);
      mappa.getSource('omonimi').setData(geojson(lista));
      return true;
    } catch (e) { return false; }
  }
  function togli(mappa) { try { if (mappa && mappa.getSource && mappa.getSource('omonimi')) mappa.getSource('omonimi').setData(geojson([])); } catch (e) {} }
  var Omonimi = { pulito: pulito, trova: trova, geojson: geojson, mostra: mostra, togli: togli, MASSIMO: MASSIMO };
  if (typeof module !== 'undefined' && module.exports) module.exports = Omonimi;
  return Omonimi;
})();
