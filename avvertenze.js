/* «Prima di andare»: pezzo comune a tutti gli atlanti (Metodo Atlanti, 26/12/2026; dotazione punti 45 e 46).
   Avvertenze di sicurezza brevi, uguali in tutti gli atlanti, vicino a «Portami lì»; e la frase per i luoghi protetti, dei quali
   si mostra solo la zona (strumenti/luoghi_fragili.py sfuma la posizione prima di pubblicare).
   Come si usa: Avvertenze.blocco(['luogo', 'scavo'], tr)   → HTML per la scheda (temi: luogo, scavo, animali, immersione, vino)
                Avvertenze.zona(voce, tr)                   → HTML, vuoto se voce.zonaKm non c'è
                Avvertenze.accesso(voce.accesso, tr)        → HTML «Accesso e permessi» (dotazione punto 52, 30/12/2026), vuoto senza dati:
                  { cosa: 'licenza'|'centro'|'biglietto'|'prenotazione'|'limiti'|'vietato', perche: 'storico'|'tutela'|'natura'|'fragile'|'sicurezza'|'sacro'|'privato',
                    ente: 'nome dell\'ente', url: 'https://… pagina ufficiale per chiedere', costo: { importo: 83, valuta: 'EUR', per: 'anno'|'giorno'|'volta' } o 'gratis',
                    giorni: 21 (anticipo con cui chiederlo), letto: 'AAAA-MM-GG' (quando le regole sono state lette sul sito dell'ente) }
                  Che cosa serve, perché (sempre: informare fa parte dell'atlante), chi lo rilascia e il link per chiederlo. Solo link https.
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
  var COSA = {
    licenza: 'Per visitarlo serve un permesso dell\'ente che lo tutela.',
    centro: 'Si visita solo con una guida o un centro autorizzato dall\'ente.',
    biglietto: 'Si entra con un biglietto o una tassa d\'ingresso.',
    prenotazione: 'Si visita solo su prenotazione.',
    limiti: 'L\'accesso ha dei limiti: orari, numero di visitatori o zone chiuse.',
    vietato: 'L\'accesso è vietato a tutti.'
  };
  var PERCHE = {
    storico: 'È un bene storico protetto dalla legge: il permesso serve a evitare danni e saccheggi e a sapere chi lo visita.',
    natura: 'È un\'area naturale protetta: i limiti proteggono animali e piante, e l\'ingresso aiuta a mantenere il parco.',
    fragile: 'È fragile: troppe visite insieme lo rovinerebbero.',
    tutela: 'La legge del posto regola le immersioni in tutta la zona, per proteggere i relitti e i beni sommersi.',
    sicurezza: 'È pericoloso: i limiti servono alla sicurezza di chi visita.',
    sacro: 'È un luogo sacro o una tomba: si rispetta chi vi è sepolto o chi lo venera.',
    privato: 'È una proprietà privata: serve il permesso di chi la possiede.'
  };
  var PER = { anno: '{c} all\'anno', giorno: '{c} al giorno', volta: '{c} a visita' };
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
  function accesso(a, tr) {
    tr = tr || function (s) { return s; };
    if (!a || !Object.prototype.hasOwnProperty.call(COSA, a.cosa)) return '';
    var righe = ['<p>' + esc(tr(COSA[a.cosa])) + '</p>'];
    if (Object.prototype.hasOwnProperty.call(PERCHE, a.perche)) righe.push('<p><b>' + esc(tr('Perché')) + ':</b> ' + esc(tr(PERCHE[a.perche])) + '</p>');
    if (a.ente) righe.push('<p><b>' + esc(tr('Chi lo rilascia')) + ':</b> <span translate="no">' + esc(a.ente) + '</span></p>');
    var c = a.costo;
    if (c === 'gratis') righe.push('<p><b>' + esc(tr('Costo')) + ':</b> ' + esc(tr('gratuito')) + '</p>');
    else if (c && Number(c.importo) > 0 && /^[A-Z]{3}$/.test(c.valuta || '') && Object.prototype.hasOwnProperty.call(PER, c.per)) {
      var cifra = Number(c.importo).toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' ' + c.valuta;
      righe.push('<p><b>' + esc(tr('Costo')) + ':</b> ' + esc(tr(PER[c.per]).replace('{c}', cifra)) + '</p>');
    }
    if (Number(a.giorni) > 0) righe.push('<p>' + esc(tr('Chiedilo almeno {n} giorni prima.').replace('{n}', Math.round(Number(a.giorni)))) + '</p>');
    if (/^https:\/\//.test(a.url || '')) righe.push('<p><a href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(tr(a.cosa === 'biglietto' || a.cosa === 'prenotazione' ? 'Biglietti e prenotazioni sul sito ufficiale' : 'Come chiedere il permesso, sul sito ufficiale')) + '</a></p>');
    var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(a.letto || '');
    righe.push('<p class="nota">' + esc(d ? tr('Regole lette sul sito dell\'ente il {d}: possono cambiare, controlla prima di partire.').replace('{d}', d[3] + '/' + d[2] + '/' + d[1]) : tr('Le regole possono cambiare: controlla sul sito dell\'ente prima di partire.')) + '</p>');
    return '<div class="avvertenze accesso" role="note"><strong>' + esc(tr('Accesso e permessi')) + '</strong>' + righe.join('') + '</div>';
  }
  var TESTI = ['Prima di andare', 'Orari, accessi e condizioni possono cambiare: controlla prima di partire e rispetta i divieti del posto.',
    'Non scavare e non portare via niente. Se trovi un reperto, lascialo dov\'è e avvisa le autorità.',
    'Guarda gli animali da lontano: non toccarli, non dare loro da mangiare e non avvicinarti a nidi e tane.',
    'L\'atlante non sostituisce un corso, un brevetto o una guida del posto. Prima di entrare in acqua chiedi le condizioni a un centro immersioni.',
    'L\'alcol fa male alla salute. Solo per chi ha l\'età legale per bere; mai prima di guidare o in gravidanza.',
    'Posizione volutamente imprecisa: per proteggere questo luogo si mostra solo la zona, entro circa {km} km.'].concat(
    Object.keys(COSA).map(function (k) { return COSA[k]; }), Object.keys(PERCHE).map(function (k) { return PERCHE[k]; }),
    Object.keys(PER).map(function (k) { return PER[k]; }),
    ['Accesso e permessi', 'Perché', 'Chi lo rilascia', 'Costo', 'gratuito', 'Chiedilo almeno {n} giorni prima.', 'Biglietti e prenotazioni sul sito ufficiale',
      'Come chiedere il permesso, sul sito ufficiale', 'Regole lette sul sito dell\'ente il {d}: possono cambiare, controlla prima di partire.',
      'Le regole possono cambiare: controlla sul sito dell\'ente prima di partire.']);
  return { blocco: blocco, zona: zona, accesso: accesso, FRASI: FRASI, ZONA: ZONA, COSA: COSA, PERCHE: PERCHE, TESTI: TESTI };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Avvertenze;
