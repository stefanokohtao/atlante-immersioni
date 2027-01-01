/* «Per la scuola»: pezzo comune a tutti gli atlanti (Metodo Atlanti, 30/12/2026; idee del controllo totale dell'Archeologico, provate prima lì).
   Tre cose piccole per chi studia, insegna o vuole riprendere i dati. Nessuna richiesta in rete, nessun dato salvato.
   - PerScuola.cita(contenitore, o, tr): «❝ Cita questa scheda». Copia la citazione con il link fisso e il giorno, e la fa anche vedere, per chi non può copiare.
       o = { nome, atlante, indirizzo: 'https://…/#luogo=Q85', lingua }     nella scheda ci vuole  PerScuola.bottoneCita(tr)
   - PerScuola.riuso(tipo, tr): il segnale «si può riusare» accanto a ogni riga di «Fonti e licenze». tipo: libero | file | condizioni | collegamento
   - PerScuola.foglio(o, tr): il testo del «Foglio per la scuola e le famiglie», una facciata da stampare (PerScuola.stampa()). Link …/#famiglie.
       o = { atlante, indirizzo, dice: ['posizione', 'ricerca', 'traduttore', 'ia'], altre: ['frasi proprie già in lingue.js'],
             nomi: { fonti: 'Fonti e metodo', vicino: 'Nati vicino a me' } }   nomi: solo dove la pagina delle fonti o «Vicino a me» si chiamano in un altro modo, già tradotti
       Le frasi di base valgono per ogni atlante della serie. Quelle di «dice» si accendono SOLO dove sono vere: 'posizione' se la posizione non esce mai
       dal dispositivo, 'ricerca' se la casella cerca anche nel mondo (Nominatim), 'traduttore' se le schede si traducono al volo con MinT, 'ia' se ci sono testi scritti con l'IA e non riletti.
   Le funzioni si provano con prove/prova_per_scuola.mjs. */
var PerScuola = (function () {
  'use strict';
  var RIUSO = { libero: '✓ si può riusare, rispettando la licenza', file: '✓ si può riusare secondo la licenza di ogni file',
    condizioni: 'riuso secondo le condizioni di chi la offre', collegamento: 'solo collegamenti: qui non c\'è niente da riusare' };
  var BASE = ['Gratuito, senza pubblicità e senza iscrizione: nessun account, né per chi studia né per chi insegna.',
    'Preferiti, note, punti e viaggi restano solo su questo dispositivo: non c\'è un server dell\'atlante che li raccoglie.',
    'Nell\'atlante non c\'è alcun programma che conta o segue le visite.',
    'Mappa, foto e testi il dispositivo li chiede direttamente a chi li offre, come fa qualsiasi sito: l\'elenco è in «Fonti e licenze».',
    'Il sito è ospitato da GitHub Pages: come scrive GitHub, l\'indirizzo internet di chi visita viene registrato per motivi di sicurezza.'];
  var DICE = { posizione: 'La posizione si chiede solo quando premi un bottone che ne ha bisogno (come «Vicino a me»): l\'atlante non la salva e non la manda a nessuno.',
    ricerca: 'Quando cerchi una città o un paese del mondo, le parole scritte vanno a OpenStreetMap, e solo se premi Invio o scegli la riga che cerca nel mondo: non scriverci dati personali.',
    traduttore: 'Quando una scheda si traduce al volo, il suo testo va al traduttore MinT di Wikimedia: è il testo della scheda, non dati di chi legge.',
    ia: 'Una parte dei testi è scritta con l\'intelligenza artificiale e non è ancora stata riletta da un insegnante.' };
  var FINE = ['«Segnala un errore», in ogni scheda, apre la tua app di posta: la mail parte solo se la mandi tu.',
    'Per cancellare tutto ciò che è salvato: nelle impostazioni del browser, cancella i dati del sito {sito} (si cancellano anche quelli degli altri atlanti della serie, che stanno allo stesso indirizzo).'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function stesso(s) { return s; }
  /* i segnaposto si riempiono tutti insieme: un nome con dentro «{data}» o «$&» resta com'è */
  function riempi(s, o) { return s.replace(/\{(\w+)\}/g, function (tutto, k) { return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : tutto; }); }
  function data(lingua, giorno) {
    var t; try { t = giorno.toLocaleDateString(lingua || 'it', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { t = giorno.toLocaleDateString('it', { day: 'numeric', month: 'long', year: 'numeric' }); }
    return lingua === 'fr' ? t.replace(/^1 /, '1er ') : t;
  }
  function citazione(o, tr, giorno) {
    return riempi((tr || stesso)('«{nome}», in «{atlante}», {indirizzo} (consultazione: {data}).'), { nome: o.nome, atlante: o.atlante, indirizzo: o.indirizzo, data: data(o.lingua, giorno || new Date()) });
  }
  function bottoneCita(tr) { return '<button type="button" class="cita">❝ ' + esc((tr || stesso)('Cita questa scheda')) + '</button><span class="cita-testo" role="status" hidden></span>'; }   // <span>, non <p>: così sta anche dentro un paragrafo
  function cita(contenitore, o, tr, w) {
    tr = tr || stesso; w = w || (typeof window !== 'undefined' ? window : {});
    var b = contenitore && contenitore.querySelector('button.cita'), riga = contenitore && contenitore.querySelector('.cita-testo'); if (!b || !riga) return;
    function detto(t) { b.textContent = '❝ ' + tr(t); w.setTimeout(function () { b.textContent = '❝ ' + tr('Cita questa scheda'); }, 2500); }
    b.onclick = function () {
      var t = citazione(o, tr); riga.textContent = t; riga.hidden = false;
      var c = w.navigator && w.navigator.clipboard;
      if (c && c.writeText) c.writeText(t).then(function () { detto('Citazione copiata'); }, function () { detto('Copiala da qui sotto'); }); else detto('Copiala da qui sotto');
    };
  }
  function riuso(tipo, tr) { return Object.prototype.hasOwnProperty.call(RIUSO, tipo) ? ' <span class="riuso riuso-' + tipo + '">' + esc((tr || stesso)(RIUSO[tipo])) + '</span>' : ''; }
  /* il foglio nomina i bottoni come sono scritti in quell'atlante (Personaggi: «Fonti e metodo»): cambia solo il nome fra le virgolette, in ogni lingua (anche „tedesche“ e 「giapponesi」) */
  function colNome(t, nome) { return nome ? t.replace(/([«“„「]\s?)[^»”“」]+?(\s?[»”“」])/, function (tutto, a, b) { return a + nome + b; }) : t; }
  function frasi(o, tr) {
    var sito = '', n = o.nomi || {}; try { sito = new URL(o.indirizzo).host; } catch (e) {}
    return BASE.concat((o.dice || []).map(function (k) { return DICE[k]; }).filter(Boolean), o.altre || [], FINE).map(function (f) { return riempi(colNome((tr || stesso)(f), f === BASE[3] ? n.fonti : f === DICE.posizione ? n.vicino : ''), { sito: sito }); });
  }
  function foglio(o, tr) {
    tr = tr || stesso;
    return '<h2>' + esc(tr('Foglio per la scuola e le famiglie')) + '</h2><p class="nota">' + esc(riempi(tr('«{atlante}» in breve, da stampare o da allegare a una circolare.'), { atlante: o.atlante })) + ' ' + esc(o.indirizzo) + '</p>' +
      '<ul class="foglio-lista">' + frasi(o, tr).map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' +
      '<p class="foglio-comandi"><button type="button" class="foglio-stampa">' + esc(tr('Stampa')) + '</button></p>';
  }
  /* su carta solo la scheda aperta: stile.css, html.stampa-scheda */
  function stampa(w) {
    w = w || window; var h = w.document.documentElement; h.classList.add('stampa-scheda');
    w.addEventListener('afterprint', function via() { h.classList.remove('stampa-scheda'); w.removeEventListener('afterprint', via); }); w.print();
  }
  var TESTI = ['Cita questa scheda', 'Citazione copiata', 'Copiala da qui sotto', '«{nome}», in «{atlante}», {indirizzo} (consultazione: {data}).',
    '✓ si può riusare, rispettando la licenza', '✓ si può riusare secondo la licenza di ogni file', 'riuso secondo le condizioni di chi la offre', 'solo collegamenti: qui non c\'è niente da riusare',
    'Foglio per la scuola e le famiglie', '«{atlante}» in breve, da stampare o da allegare a una circolare.', 'Stampa',
    'Gratuito, senza pubblicità e senza iscrizione: nessun account, né per chi studia né per chi insegna.',
    'Preferiti, note, punti e viaggi restano solo su questo dispositivo: non c\'è un server dell\'atlante che li raccoglie.',
    'Nell\'atlante non c\'è alcun programma che conta o segue le visite.',
    'Mappa, foto e testi il dispositivo li chiede direttamente a chi li offre, come fa qualsiasi sito: l\'elenco è in «Fonti e licenze».',
    'Il sito è ospitato da GitHub Pages: come scrive GitHub, l\'indirizzo internet di chi visita viene registrato per motivi di sicurezza.',
    'La posizione si chiede solo quando premi un bottone che ne ha bisogno (come «Vicino a me»): l\'atlante non la salva e non la manda a nessuno.',
    'Quando cerchi una città o un paese del mondo, le parole scritte vanno a OpenStreetMap, e solo se premi Invio o scegli la riga che cerca nel mondo: non scriverci dati personali.',
    'Quando una scheda si traduce al volo, il suo testo va al traduttore MinT di Wikimedia: è il testo della scheda, non dati di chi legge.',
    'Una parte dei testi è scritta con l\'intelligenza artificiale e non è ancora stata riletta da un insegnante.',
    '«Segnala un errore», in ogni scheda, apre la tua app di posta: la mail parte solo se la mandi tu.',
    'Per cancellare tutto ciò che è salvato: nelle impostazioni del browser, cancella i dati del sito {sito} (si cancellano anche quelli degli altri atlanti della serie, che stanno allo stesso indirizzo).'];
  return { citazione: citazione, bottoneCita: bottoneCita, cita: cita, riuso: riuso, RIUSO: RIUSO, frasi: frasi, foglio: foglio, stampa: stampa, DICE: DICE, BASE: BASE, FINE: FINE, TESTI: TESTI };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = PerScuola;
