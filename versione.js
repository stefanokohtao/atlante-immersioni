/* Una scheda lasciata aperta per giorni si aggiorna da sola: pezzo comune a tutti gli atlanti (Metodo Atlanti, 26/12/2026).
   Il guasto: Elisabet, prima persona madrelingua a provare la Fauna, ha segnalato un errore («Barcellona» in italiano) già corretto da ore:
   sul suo telefono c'era ancora aperta la versione di due giorni prima, che non capiva neanche il link in catalano.
   Quando si torna su una pagina rimasta nascosta almeno mezz'ora si chiede alla rete se c'è una versione nuova; se c'è, la pagina si ricarica.
   Mai mentre la persona sta facendo qualcosa: se ha già toccato la pagina, sta scrivendo o l'atlante dice «occupato», si aspetta la volta dopo.
   La scheda aperta torna, perché sta nell'indirizzo (#…); ciò che è salvato sul dispositivo non si tocca. Senza rete non succede niente.
   La versione è il numero «app.js?v=» della pagina: va alzato a ogni pubblicazione, come già dicono le regole.
   Come si usa, una volta sola all'avvio:  Versione.collega({ occupato: () => true se c'è un gioco in corso })   (occupato è facoltativo) */
var Versione = (function () {
  'use strict';
  var ASSENZA = 30 * 60000;
  function numero(html) { var m = /\bapp\.js\?v=([\w.-]+)/.exec(String(html || '')); return m ? m[1] : null; }
  function collega(o, w) {
    o = o || {}; w = w || window; var d = w.document, via = null, toccata = false, chiede = false;
    var ora = o.ora || Date.now, mia = numero([].map.call(d.querySelectorAll('script[src]'), function (s) { return s.getAttribute('src'); }).join(' '));
    if (!mia) return;
    function scrive() {
      var a = d.activeElement;
      return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) || [].some.call(d.querySelectorAll('textarea'), function (t) { return t.value && t.offsetParent; }) ||
        [].some.call(d.querySelectorAll('.giochi'), function (g) { return !g.hidden && g.getClientRects && g.getClientRects().length; });   // una nota aperta, o una partita in corso
    }
    function guarda() {
      if (chiede) return; chiede = true; toccata = false;
      w.fetch('index.html?fresca=1', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
        chiede = false; var nuova = numero(html);
        if (nuova && nuova !== mia && !toccata && !d.hidden && !scrive() && !(o.occupato && o.occupato())) w.location.reload();
      }).catch(function () { chiede = false; });
    }
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (e) { d.addEventListener(e, function () { toccata = true; }, { passive: true, capture: true }); });
    d.addEventListener('visibilitychange', function () {
      if (d.hidden) { via = ora(); return; }
      if (via !== null && ora() - via >= ASSENZA) guarda();
      via = null;
    });
  }
  return { collega: collega, numero: numero, ASSENZA: ASSENZA };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Versione;
