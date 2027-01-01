/* «Aa», grandezza del testo: pezzo comune a tutti gli atlanti (Metodo Atlanti, 26/12/2026; dotazione punto 47).
   Un tocco: normale → grande → molto grande → normale. La scelta vale in tutti gli atlanti (stesso indirizzo, stessa memoria).
   Funziona solo se le grandezze in stile.css sono in rem: strumenti/testo_scalabile.py le converte e la prova ferma i px nuovi.
   In stile.css:  html { font-size: calc(93.75% * var(--aa, 1)); }   (93.75% = 15 px di base; con 16 px è 100%)
   La percentuale rispetta anche il testo grande scelto nel browser. Le scritte dentro la mappa non cambiano.
   «Spaziatura ampia» (30/12/2026): più spazio fra lettere, parole e righe, con le misure della regola WCAG 1.4.12. Per chi ha la dislessia conta la
   spaziatura, non un carattere speciale. Un bottone a parte (spazi); in stile.css  html[data-spazio="ampio"] …  Vale anche lei in tutti gli atlanti.
   Come si usa: Testo.collega({ bottone, spazi: …facoltativo, tr, cambiato: () => …facoltativo, per rifare le misure della mappa }) → { disegna }   disegna(): dopo un cambio di lingua */
var Testo = (function () {
  'use strict';
  var CHIAVE = 'atlanti-testo', SPAZIO = 'atlanti-spazio', PASSI = [[1, 'normale'], [1.25, 'grande'], [1.5, 'molto grande']];
  function leggi(d) { var n = null; try { n = d.getItem(CHIAVE); } catch (e) {} return n === '1' || n === '2' ? Number(n) : 0; }
  function applica(doc, i) { doc.documentElement.style.setProperty('--aa', PASSI[i][0]); }
  function ampio(d) { try { return d.getItem(SPAZIO) === '1'; } catch (e) { return false; } }
  function allarga(doc, si) { var h = doc.documentElement; if (si) h.setAttribute('data-spazio', 'ampio'); else h.removeAttribute('data-spazio'); }
  function collega(o, w) {
    w = w || window; var b = o.bottone, tr = o.tr || function (s) { return s; }, d = null, i = 0;
    try { d = w.localStorage; } catch (e) {}
    if (d) i = leggi(d);
    applica(w.document, i);
    var s = o.spazi, largo = !!d && ampio(d); if (largo) allarga(w.document, true);
    if (s) {
      s.setAttribute('aria-pressed', String(largo));
      s.addEventListener('click', function () {
        largo = !largo; allarga(w.document, largo); s.setAttribute('aria-pressed', String(largo));
        try { if (largo) d.setItem(SPAZIO, '1'); else d.removeItem(SPAZIO); } catch (e) {}
        if (o.cambiato) o.cambiato();
      });
    }
    if (!b) return null;
    b.classList.add('aa-bottone'); b.textContent = 'Aa';
    /* il nome comincia con le lettere che si vedono: chi comanda il telefono a voce dice «tocca Aa» */
    function disegna() { var t = 'Aa. ' + tr('Grandezza del testo: {quale}').replace('{quale}', tr(PASSI[i][1])); b.setAttribute('aria-label', t); b.title = t; b.setAttribute('data-passo', i); }
    b.addEventListener('click', function () {
      i = (i + 1) % PASSI.length; applica(w.document, i); try { d.setItem(CHIAVE, String(i)); } catch (e) {}
      disegna(); if (o.cambiato) o.cambiato();
    });
    disegna(); return { disegna: disegna };
  }
  /* i comandi di MapLibre nascono in inglese: il nome per la voce va nella lingua scelta. Da chiamare a mappa pronta e a ogni cambio di lingua */
  var COMANDI = { 'zoom-in': 'Avvicina', 'zoom-out': 'Allontana', 'compass': 'Rimetti il nord in alto', 'attrib-button': 'Mostra o nascondi i crediti' };
  function comandiMappa(contenitore, tr) {
    if (!contenitore) return;
    Object.keys(COMANDI).forEach(function (k) {
      [].forEach.call(contenitore.querySelectorAll('.maplibregl-ctrl-' + k), function (b) { var t = tr(COMANDI[k]); b.setAttribute('aria-label', t); b.title = t; });
    });
    var c = contenitore.querySelector('.maplibregl-canvas'); if (c) c.setAttribute('aria-label', tr('Mappa del mondo'));
  }
  var TESTI = ['Avvicina', 'Allontana', 'Rimetti il nord in alto', 'Mostra o nascondi i crediti', 'Mappa del mondo', 'Grandezza del testo: {quale}', 'normale', 'grande', 'molto grande', 'Spaziatura ampia'];
  return { SPAZIO: SPAZIO, collega: collega, comandiMappa: comandiMappa, COMANDI: COMANDI, leggi: leggi, PASSI: PASSI, CHIAVE: CHIAVE, TESTI: TESTI };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Testo;
