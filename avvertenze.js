/* «Prima di andare»: pezzo comune a tutti gli atlanti (Metodo Atlanti, 26/12/2026; dotazione punti 45 e 46).
   Avvertenze di sicurezza brevi, uguali in tutti gli atlanti, vicino a «Portami lì»; e la frase per i luoghi protetti, dei quali
   si mostra solo la zona (strumenti/luoghi_fragili.py sfuma la posizione prima di pubblicare).
   Come si usa: Avvertenze.blocco(['luogo', 'scavo'], tr)   → HTML per la scheda (temi: luogo, scavo, animali, immersione, vino)
                Avvertenze.zona(voce, tr)                   → HTML, vuoto se voce.zonaKm non c'è
   Le frasi non danno istruzioni mediche o tecniche: dicono a chi chiedere. Prova: prove/prova_avvertenze.mjs */
var Avvertenze = (function () {
  'use strict';
  var FRASI = {
    luogo: 'Orari, accessi e condizioni possono cambiare: controlla prima di partire e rispetta i divieti del posto.',
    scavo: 'Non scavare e non portare via niente. Se trovi un reperto, lascialo dov\'è e avvisa le autorità.',
    animali: 'Guarda gli animali da lontano: non toccarli, non dare loro da mangiare e non avvicinarti a nidi e tane.',
    immersione: 'L\'atlante non sostituisce un corso, un brevetto o una guida del posto. Prima di entrare in acqua chiedi le condizioni a un centro immersioni.',
    vino: 'L\'alcol fa male alla salute. Solo per chi ha l\'età legale per bere; mai prima di guidare o in gravidanza.'
  };
  var ZONA = 'Posizione volutamente imprecisa: per proteggere questo luogo si mostra solo la zona, entro circa {km} km.';
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function blocco(temi, tr) {
    tr = tr || function (s) { return s; };
    var l = (temi || []).filter(function (t, i, a) { return Object.prototype.hasOwnProperty.call(FRASI, t) && a.indexOf(t) === i; });
    return l.length ? '<div class="avvertenze" role="note"><strong>' + esc(tr('Prima di andare')) + '</strong>' + l.map(function (t) { return '<p>' + esc(tr(FRASI[t])) + '</p>'; }).join('') + '</div>' : '';
  }
  function zona(v, tr) {
    var km = v && Number(v.zonaKm); if (!(km > 0)) return '';
    return '<p class="avvertenze-zona" role="note">' + esc((tr || String)(ZONA).replace('{km}', Math.ceil(km))) + '</p>';
  }
  var TESTI = ['Prima di andare', 'Orari, accessi e condizioni possono cambiare: controlla prima di partire e rispetta i divieti del posto.',
    'Non scavare e non portare via niente. Se trovi un reperto, lascialo dov\'è e avvisa le autorità.',
    'Guarda gli animali da lontano: non toccarli, non dare loro da mangiare e non avvicinarti a nidi e tane.',
    'L\'atlante non sostituisce un corso, un brevetto o una guida del posto. Prima di entrare in acqua chiedi le condizioni a un centro immersioni.',
    'L\'alcol fa male alla salute. Solo per chi ha l\'età legale per bere; mai prima di guidare o in gravidanza.',
    'Posizione volutamente imprecisa: per proteggere questo luogo si mostra solo la zona, entro circa {km} km.'];
  return { blocco: blocco, zona: zona, FRASI: FRASI, ZONA: ZONA, TESTI: TESTI };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Avvertenze;
